import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import { env } from './env.ts';
import { logger } from '../utils/logger.ts';
import { PermissionKeys, RoleNames, type PermissionKey, type RoleName } from '../../types/auth.types.ts';

let dbInstance: Database.Database | null = null;

export function getDb(): Database.Database {
  if (!dbInstance) {
    const dir = path.dirname(env.dbPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    dbInstance = new Database(env.dbPath);
    dbInstance.pragma('journal_mode = WAL');
    dbInstance.pragma('foreign_keys = ON');
    dbInstance.pragma('busy_timeout = 5000');
  }
  return dbInstance;
}

export function initializeDatabase(): void {
  const db = getDb();

  db.exec(`
    -- 1. Roles
    CREATE TABLE IF NOT EXISTS roles (
      id TEXT PRIMARY KEY,
      name TEXT UNIQUE NOT NULL,
      display_name TEXT NOT NULL,
      description TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- 2. Permissions
    CREATE TABLE IF NOT EXISTS permissions (
      id TEXT PRIMARY KEY,
      key TEXT UNIQUE NOT NULL,
      module TEXT NOT NULL,
      description TEXT NOT NULL
    );

    -- 3. Role Permissions (Normalized M:N)
    CREATE TABLE IF NOT EXISTS role_permissions (
      role_id TEXT NOT NULL,
      permission_id TEXT NOT NULL,
      PRIMARY KEY (role_id, permission_id),
      FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE CASCADE,
      FOREIGN KEY (permission_id) REFERENCES permissions(id) ON DELETE CASCADE
    );

    -- 4. Users
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE NOT NULL COLLATE NOCASE,
      password_hash TEXT NOT NULL,
      full_name TEXT NOT NULL,
      department TEXT NOT NULL DEFAULT 'Fleet Operations',
      role_id TEXT NOT NULL,
      is_email_verified INTEGER NOT NULL DEFAULT 0,
      mfa_enabled INTEGER NOT NULL DEFAULT 0,
      mfa_secret TEXT,
      is_locked INTEGER NOT NULL DEFAULT 0,
      locked_until TEXT,
      failed_login_attempts INTEGER NOT NULL DEFAULT 0,
      last_login_at TEXT,
      avatar_url TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (role_id) REFERENCES roles(id)
    );
    CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
    CREATE INDEX IF NOT EXISTS idx_users_role ON users(role_id);

    -- 5. Sessions (JWT Refresh & Revocation Governance)
    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      refresh_token_hash TEXT NOT NULL,
      user_agent TEXT NOT NULL DEFAULT 'Unknown',
      ip_address TEXT NOT NULL DEFAULT '127.0.0.1',
      remember_me INTEGER NOT NULL DEFAULT 0,
      is_revoked INTEGER NOT NULL DEFAULT 0,
      expires_at TEXT NOT NULL,
      last_active_at TEXT NOT NULL DEFAULT (datetime('now')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
    CREATE INDEX IF NOT EXISTS idx_sessions_token_hash ON sessions(refresh_token_hash);

    -- 6. Email Verifications
    CREATE TABLE IF NOT EXISTS email_verifications (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      token_hash TEXT NOT NULL,
      code_display TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      used_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_email_verifications_user ON email_verifications(user_id);

    -- 7. Password Resets
    CREATE TABLE IF NOT EXISTS password_resets (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      token_hash TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      used_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_password_resets_user ON password_resets(user_id);

    -- 8. Robots
    CREATE TABLE IF NOT EXISTS robots (
      id TEXT PRIMARY KEY,
      serial_code TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      model TEXT NOT NULL,
      manufacturer TEXT NOT NULL,
      department TEXT NOT NULL,
      zone TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('HEALTHY','WARNING','FAULTY','CRITICAL','OFFLINE','MAINTENANCE')),
      health_score REAL NOT NULL,
      battery_level REAL NOT NULL,
      runtime_hours REAL NOT NULL,
      firmware_version TEXT NOT NULL,
      installed_at TEXT NOT NULL,
      last_heartbeat_at TEXT NOT NULL DEFAULT (datetime('now')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_robots_department ON robots(department);
    CREATE INDEX IF NOT EXISTS idx_robots_status ON robots(status);

    -- 9. Sensors (Time-Series Telemetry)
    CREATE TABLE IF NOT EXISTS sensors (
      id TEXT PRIMARY KEY,
      robot_id TEXT NOT NULL,
      battery_pct REAL NOT NULL,
      motor_temp_c REAL NOT NULL,
      cpu_usage_pct REAL NOT NULL,
      ram_usage_pct REAL NOT NULL,
      vibration_mm_s REAL NOT NULL,
      motor_load_pct REAL NOT NULL,
      voltage_v REAL NOT NULL,
      current_a REAL NOT NULL,
      humidity_pct REAL NOT NULL,
      network_latency_ms REAL NOT NULL,
      signal_strength_dbm REAL NOT NULL,
      runtime_hours REAL NOT NULL,
      sensor_health_pct REAL NOT NULL,
      recorded_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (robot_id) REFERENCES robots(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_sensors_robot_time ON sensors(robot_id, recorded_at DESC);

    -- 10. AI Predictions
    CREATE TABLE IF NOT EXISTS predictions (
      id TEXT PRIMARY KEY,
      robot_id TEXT NOT NULL,
      health_score REAL NOT NULL,
      remaining_useful_life_days INTEGER NOT NULL,
      battery_degradation_pct REAL NOT NULL,
      failure_probability_pct REAL NOT NULL,
      confidence_pct REAL NOT NULL,
      risk_level TEXT NOT NULL DEFAULT 'LOW',
      anomaly_detected INTEGER NOT NULL DEFAULT 0,
      root_cause TEXT NOT NULL DEFAULT '',
      summary TEXT NOT NULL,
      recommended_action TEXT NOT NULL,
      maintenance_suggestions TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (robot_id) REFERENCES robots(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_predictions_robot ON predictions(robot_id, created_at DESC);

    -- 11. Faults
    CREATE TABLE IF NOT EXISTS faults (
      id TEXT PRIMARY KEY,
      robot_id TEXT NOT NULL,
      severity TEXT NOT NULL CHECK(severity IN ('LOW','MEDIUM','HIGH','CRITICAL')),
      code TEXT NOT NULL,
      subsystem TEXT NOT NULL,
      description TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('OPEN','ACKNOWLEDGED','RESOLVED')),
      detected_at TEXT NOT NULL DEFAULT (datetime('now')),
      resolved_at TEXT,
      FOREIGN KEY (robot_id) REFERENCES robots(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_faults_robot_status ON faults(robot_id, status);

    -- 12. Notifications
    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      robot_id TEXT,
      channel TEXT NOT NULL CHECK(channel IN ('IN_APP','EMAIL','PUSH')),
      severity TEXT NOT NULL CHECK(severity IN ('INFO','WARNING','CRITICAL')),
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (robot_id) REFERENCES robots(id) ON DELETE SET NULL
    );

    -- 13. Maintenance
    CREATE TABLE IF NOT EXISTS maintenance (
      id TEXT PRIMARY KEY,
      robot_id TEXT NOT NULL,
      assigned_user_id TEXT,
      title TEXT NOT NULL,
      maintenance_type TEXT NOT NULL CHECK(maintenance_type IN ('PREVENTIVE','PREDICTIVE','CORRECTIVE','CALIBRATION')),
      priority TEXT NOT NULL CHECK(priority IN ('LOW','MEDIUM','HIGH','URGENT')),
      status TEXT NOT NULL CHECK(status IN ('SCHEDULED','IN_PROGRESS','COMPLETED','OVERDUE')),
      scheduled_date TEXT NOT NULL,
      completed_at TEXT,
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (robot_id) REFERENCES robots(id) ON DELETE CASCADE,
      FOREIGN KEY (assigned_user_id) REFERENCES users(id) ON DELETE SET NULL
    );
    CREATE INDEX IF NOT EXISTS idx_maintenance_robot_status ON maintenance(robot_id, status);

    -- 14. Reports
    CREATE TABLE IF NOT EXISTS reports (
      id TEXT PRIMARY KEY,
      generated_by_user_id TEXT NOT NULL,
      report_type TEXT NOT NULL CHECK(report_type IN ('ROBOT','MAINTENANCE','FAULT','ANALYTICS')),
      format TEXT NOT NULL CHECK(format IN ('PDF','EXCEL','CSV')),
      title TEXT NOT NULL,
      row_count INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (generated_by_user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    -- 15. Audit Logs
    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      actor_user_id TEXT,
      actor_email TEXT NOT NULL,
      action TEXT NOT NULL,
      resource_type TEXT NOT NULL,
      resource_id TEXT,
      ip_address TEXT NOT NULL DEFAULT '127.0.0.1',
      status TEXT NOT NULL CHECK(status IN ('SUCCESS','FAILURE','DENIED')),
      details TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (actor_user_id) REFERENCES users(id) ON DELETE SET NULL
    );
    CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON audit_logs(created_at DESC);

    -- 16. Organization Settings
    CREATE TABLE IF NOT EXISTS organization_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  ensurePredictionColumns(db);
  seedRbacCatalog(db);
  seedOrganizationDefaults(db);
  seedFleetTelemetryIfEmpty(db);
  logger.info('Normalized RoboTrust database initialized', { dbPath: env.dbPath });
}

function ensurePredictionColumns(db: Database.Database): void {
  const cols = db.prepare(`PRAGMA table_info(predictions)`).all() as Array<{ name: string }>;
  const existing = new Set(cols.map((c) => c.name));
  if (!existing.has('risk_level')) {
    db.exec(`ALTER TABLE predictions ADD COLUMN risk_level TEXT NOT NULL DEFAULT 'LOW'`);
  }
  if (!existing.has('root_cause')) {
    db.exec(`ALTER TABLE predictions ADD COLUMN root_cause TEXT NOT NULL DEFAULT ''`);
  }
  if (!existing.has('maintenance_suggestions')) {
    db.exec(`ALTER TABLE predictions ADD COLUMN maintenance_suggestions TEXT NOT NULL DEFAULT '[]'`);
  }
}

function seedRbacCatalog(db: Database.Database): void {
  const roles: Array<{ id: string; name: RoleName; displayName: string; description: string }> = [
    {
      id: 'role_super_admin',
      name: RoleNames.SUPER_ADMIN,
      displayName: 'Super Admin',
      description: 'Full platform ownership, security governance, role assignment, and organization control.',
    },
    {
      id: 'role_admin',
      name: RoleNames.ADMIN,
      displayName: 'Admin',
      description: 'Fleet operations administration, user onboarding, settings, and report governance.',
    },
    {
      id: 'role_maintenance_engineer',
      name: RoleNames.MAINTENANCE_ENGINEER,
      displayName: 'Maintenance Engineer',
      description: 'Diagnostic telemetry inspection, fault remediation, AI predictions, and maintenance scheduling.',
    },
    {
      id: 'role_operator',
      name: RoleNames.OPERATOR,
      displayName: 'Operator',
      description: 'Real-time fleet monitoring, robot telemetry operations, and alert acknowledgement.',
    },
    {
      id: 'role_manager',
      name: RoleNames.MANAGER,
      displayName: 'Manager',
      description: 'Department analytics, KPI tracking, maintenance oversight, and executive report exports.',
    },
    {
      id: 'role_guest',
      name: RoleNames.GUEST,
      displayName: 'Guest (Read Only)',
      description: 'Read-only visibility into fleet status, health summaries, and telemetry dashboards.',
    },
  ];

  const permissions: Array<{ id: string; key: PermissionKey; module: string; description: string }> = [
    { id: 'perm_fleet_read', key: PermissionKeys.FLEET_READ, module: 'Fleet', description: 'View robotic fleet inventory and status' },
    { id: 'perm_fleet_write', key: PermissionKeys.FLEET_WRITE, module: 'Fleet', description: 'Add, edit, and import robots' },
    { id: 'perm_fleet_delete', key: PermissionKeys.FLEET_DELETE, module: 'Fleet', description: 'Delete or decommission robots' },
    { id: 'perm_sensors_read', key: PermissionKeys.SENSORS_READ, module: 'Sensors', description: 'Inspect multi-channel sensor telemetry' },
    { id: 'perm_predictions_run', key: PermissionKeys.PREDICTIONS_RUN, module: 'AI Analytics', description: 'Execute predictive maintenance models' },
    { id: 'perm_maintenance_write', key: PermissionKeys.MAINTENANCE_WRITE, module: 'Maintenance', description: 'Schedule and update maintenance tasks' },
    { id: 'perm_alerts_manage', key: PermissionKeys.ALERTS_MANAGE, module: 'Alerts', description: 'Acknowledge and resolve fleet faults & alerts' },
    { id: 'perm_reports_export', key: PermissionKeys.REPORTS_EXPORT, module: 'Reports', description: 'Generate and export CSV, Excel, and PDF reports' },
    { id: 'perm_users_read', key: PermissionKeys.USERS_READ, module: 'Users', description: 'View team members and role assignments' },
    { id: 'perm_users_manage', key: PermissionKeys.USERS_MANAGE, module: 'Users', description: 'Create, lock/unlock, and update users' },
    { id: 'perm_roles_manage', key: PermissionKeys.ROLES_MANAGE, module: 'RBAC', description: 'Assign high-privilege roles and access policies' },
    { id: 'perm_settings_manage', key: PermissionKeys.SETTINGS_MANAGE, module: 'Settings', description: 'Modify organization and security settings' },
    { id: 'perm_audit_read', key: PermissionKeys.AUDIT_READ, module: 'Security', description: 'Inspect immutable security audit logs' },
  ];

  const roleMatrix: Record<RoleName, PermissionKey[]> = {
    SUPER_ADMIN: Object.values(PermissionKeys),
    ADMIN: [
      PermissionKeys.FLEET_READ,
      PermissionKeys.FLEET_WRITE,
      PermissionKeys.FLEET_DELETE,
      PermissionKeys.SENSORS_READ,
      PermissionKeys.PREDICTIONS_RUN,
      PermissionKeys.MAINTENANCE_WRITE,
      PermissionKeys.ALERTS_MANAGE,
      PermissionKeys.REPORTS_EXPORT,
      PermissionKeys.USERS_READ,
      PermissionKeys.USERS_MANAGE,
      PermissionKeys.SETTINGS_MANAGE,
      PermissionKeys.AUDIT_READ,
    ],
    MAINTENANCE_ENGINEER: [
      PermissionKeys.FLEET_READ,
      PermissionKeys.FLEET_WRITE,
      PermissionKeys.SENSORS_READ,
      PermissionKeys.PREDICTIONS_RUN,
      PermissionKeys.MAINTENANCE_WRITE,
      PermissionKeys.ALERTS_MANAGE,
      PermissionKeys.REPORTS_EXPORT,
    ],
    OPERATOR: [
      PermissionKeys.FLEET_READ,
      PermissionKeys.SENSORS_READ,
      PermissionKeys.ALERTS_MANAGE,
      PermissionKeys.MAINTENANCE_WRITE,
    ],
    MANAGER: [
      PermissionKeys.FLEET_READ,
      PermissionKeys.SENSORS_READ,
      PermissionKeys.PREDICTIONS_RUN,
      PermissionKeys.REPORTS_EXPORT,
      PermissionKeys.USERS_READ,
      PermissionKeys.AUDIT_READ,
    ],
    GUEST: [
      PermissionKeys.FLEET_READ,
      PermissionKeys.SENSORS_READ,
    ],
  };

  const insertRole = db.prepare(
    `INSERT OR IGNORE INTO roles (id, name, display_name, description) VALUES (?, ?, ?, ?)`
  );
  const insertPerm = db.prepare(
    `INSERT OR IGNORE INTO permissions (id, key, module, description) VALUES (?, ?, ?, ?)`
  );
  const insertRolePerm = db.prepare(
    `INSERT OR IGNORE INTO role_permissions (role_id, permission_id)
     SELECT r.id, p.id FROM roles r, permissions p WHERE r.name = ? AND p.key = ?`
  );

  const tx = db.transaction(() => {
    for (const r of roles) {
      insertRole.run(r.id, r.name, r.displayName, r.description);
    }
    for (const p of permissions) {
      insertPerm.run(p.id, p.key, p.module, p.description);
    }
    for (const [roleName, keys] of Object.entries(roleMatrix) as Array<[RoleName, PermissionKey[]]>) {
      for (const key of keys) {
        insertRolePerm.run(roleName, key);
      }
    }
  });
  tx();
}

function seedOrganizationDefaults(db: Database.Database): void {
  const defaults: Array<[string, string]> = [
    ['organization_name', 'RoboTrust Autonomous Operations'],
    ['default_timezone', 'UTC'],
    ['language', 'en-US'],
    ['mfa_enforcement', 'optional'],
    ['session_timeout_minutes', '15'],
    ['password_min_length', '10'],
    ['alert_email_enabled', 'true'],
    ['alert_push_enabled', 'true'],
  ];
  const stmt = db.prepare(`INSERT OR IGNORE INTO organization_settings (key, value) VALUES (?, ?)`);
  const tx = db.transaction(() => {
    for (const [k, v] of defaults) {
      stmt.run(k, v);
    }
  });
  tx();
}

function seedFleetTelemetryIfEmpty(db: Database.Database): void {
  const countRow = db.prepare(`SELECT COUNT(*) AS cnt FROM robots`).get() as { cnt: number };
  if (countRow.cnt > 0) return;

  const now = Date.now();
  const hoursAgo = (h: number) => new Date(now - h * 3600 * 1000).toISOString();
  const daysFromNow = (d: number) => new Date(now + d * 86400 * 1000).toISOString().slice(0, 10);

  const robots = [
    ['rob_01', 'RT-IRB-4401', 'Atlas Arm 01', 'IRB 6700-200', 'ABB Robotics', 'Powertrain Assembly', 'Bay A-01', 'HEALTHY', 96.4, 91.2, 4120, 'v4.8.2', '2024-03-14'],
    ['rob_02', 'RT-KUKA-4402', 'Titan Welder 02', 'KR QUANTEC PA', 'KUKA', 'Powertrain Assembly', 'Bay A-04', 'HEALTHY', 93.8, 87.5, 5380, 'v4.8.2', '2023-11-02'],
    ['rob_03', 'RT-FAN-2103', 'Vanguard Pick 03', 'R-2000iC/210F', 'FANUC', 'Battery Cell Line', 'Cell B-02', 'WARNING', 78.2, 64.0, 6890, 'v4.7.9', '2023-06-18'],
    ['rob_04', 'RT-AMR-8801', 'Carrier AMR 04', 'MiR1350', 'Mobile Industrial', 'Logistics & AGV', 'Corridor C-1', 'HEALTHY', 94.1, 82.4, 2940, 'v3.2.1', '2025-01-10'],
    ['rob_05', 'RT-AMR-8802', 'Carrier AMR 05', 'MiR1350', 'Mobile Industrial', 'Logistics & AGV', 'Corridor C-3', 'CRITICAL', 44.5, 29.8, 7920, 'v3.1.8', '2022-09-22'],
    ['rob_06', 'RT-FAN-2104', 'Torque Cell 06', 'M-900iB/700', 'FANUC', 'Battery Cell Line', 'Cell B-05', 'FAULTY', 61.7, 54.3, 6210, 'v4.7.5', '2023-08-05'],
    ['rob_07', 'RT-ABB-5501', 'CoatPro 07', 'IRB 5500-25', 'ABB Robotics', 'Paint & Surface', 'Booth D-01', 'HEALTHY', 95.0, 88.9, 3410, 'v5.0.1', '2024-07-19'],
    ['rob_08', 'RT-ABB-5502', 'CoatPro 08', 'IRB 5500-25', 'ABB Robotics', 'Paint & Surface', 'Booth D-02', 'OFFLINE', 71.0, 12.0, 4880, 'v5.0.0', '2024-02-11'],
    ['rob_09', 'RT-UR-1009', 'Metrology Cobot 09', 'UR20', 'Universal Robots', 'Cleanroom Metrology', 'Lab E-01', 'HEALTHY', 98.1, 95.6, 1720, 'v6.1.0', '2025-04-03'],
    ['rob_10', 'RT-UR-1010', 'Metrology Cobot 10', 'UR20', 'Universal Robots', 'Cleanroom Metrology', 'Lab E-02', 'HEALTHY', 95.7, 90.4, 2150, 'v6.1.0', '2025-03-17'],
    ['rob_11', 'RT-BD-9001', 'Spot Inspector 11', 'Spot Enterprise', 'Boston Dynamics', 'Logistics & AGV', 'Yard F-01', 'MAINTENANCE', 81.4, 68.0, 3890, 'v4.1.2', '2024-05-29'],
    ['rob_12', 'RT-KUKA-4409', 'Press Tender 12', 'KR 210 R2700', 'KUKA', 'Powertrain Assembly', 'Bay A-09', 'HEALTHY', 92.3, 84.7, 4630, 'v4.8.2', '2024-01-21'],
  ] as const;

  const insertRobot = db.prepare(`
    INSERT INTO robots (
      id, serial_code, name, model, manufacturer, department, zone,
      status, health_score, battery_level, runtime_hours, firmware_version, installed_at, last_heartbeat_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertSensor = db.prepare(`
    INSERT INTO sensors (
      id, robot_id, battery_pct, motor_temp_c, cpu_usage_pct, ram_usage_pct,
      vibration_mm_s, motor_load_pct, voltage_v, current_a, humidity_pct,
      network_latency_ms, signal_strength_dbm, runtime_hours, sensor_health_pct, recorded_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertPrediction = db.prepare(`
    INSERT INTO predictions (
      id, robot_id, health_score, remaining_useful_life_days, battery_degradation_pct,
      failure_probability_pct, confidence_pct, risk_level, anomaly_detected,
      root_cause, summary, recommended_action, maintenance_suggestions, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertFault = db.prepare(`
    INSERT INTO faults (
      id, robot_id, severity, code, subsystem, description, status, detected_at, resolved_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertMaintenance = db.prepare(`
    INSERT INTO maintenance (
      id, robot_id, assigned_user_id, title, maintenance_type, priority, status, scheduled_date, completed_at, notes
    ) VALUES (?, ?, NULL, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertNotification = db.prepare(`
    INSERT INTO notifications (
      id, robot_id, channel, severity, title, message, is_read, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const tx = db.transaction(() => {
    for (const r of robots) {
      const [id, serial, name, model, mfg, dept, zone, status, health, batt, hrs, fw, installed] = r;
      const hb = status === 'OFFLINE' ? hoursAgo(14) : hoursAgo(0.1);
      insertRobot.run(id, serial, name, model, mfg, dept, zone, status, health, batt, hrs, fw, installed, hb);

      // 8 time-series sensor snapshots per robot over last 24h
      for (let step = 7; step >= 0; step--) {
        const drift = step * 0.4;
        const isCritical = status === 'CRITICAL';
        const isFaulty = status === 'FAULTY' || status === 'WARNING';
        const motorTemp = isCritical ? 86 - step * 0.6 : isFaulty ? 72 - step * 0.4 : 52 + (step % 3);
        const vibration = isCritical ? 6.4 - step * 0.15 : isFaulty ? 4.1 - step * 0.1 : 1.3 + (step % 2) * 0.2;
        const cpu = isCritical ? 88 - step : 42 + (step % 4) * 4;
        const ram = isCritical ? 84 - step : 51 + (step % 3) * 3;
        const motorLoad = isCritical ? 91 : isFaulty ? 76 : 58 + (step % 5);
        const latency = status === 'OFFLINE' ? 420 : isCritical ? 48 : 11 + (step % 4);
        const signal = status === 'OFFLINE' ? -92 : -54 - (step % 3);

        insertSensor.run(
          `sen_${id}_${step}`,
          id,
          Math.min(100, Math.max(5, Number((batt + drift).toFixed(1)))),
          Number(motorTemp.toFixed(1)),
          Number(cpu.toFixed(1)),
          Number(ram.toFixed(1)),
          Number(vibration.toFixed(2)),
          Number(motorLoad.toFixed(1)),
          Number((48.2 - (isCritical ? 3.8 : 0.4)).toFixed(2)),
          Number((18.5 + (isCritical ? 14.2 : 2.1)).toFixed(2)),
          Number((41 + (step % 4)).toFixed(1)),
          Number(latency.toFixed(1)),
          Number(signal.toFixed(1)),
          Number((hrs - step * 3).toFixed(1)),
          Number((status === 'OFFLINE' ? 62 : health - 1.2).toFixed(1)),
          hoursAgo(step * 3)
        );
      }
    }

    // Seed AI Predictions
    insertPrediction.run(
      'pred_01',
      'rob_05',
      44.5,
      9,
      31.4,
      84.6,
      96.2,
      'CRITICAL',
      1,
      'Li-Ion Pack Cell Imbalance & Drive Bearing Thermal Runaway (86.0°C)',
      'Severe harmonic vibration (6.4 mm/s) and elevated actuator current indicate imminent J2/drive train bearing failure within 9 days.',
      'Immediately dock Carrier AMR 05, isolate drive bus, and replace J2 bearing assembly + cell module B.',
      JSON.stringify([
        'Schedule urgent bearing replacement within 48 hours',
        'Run 4-point Li-Ion cell balancing calibration',
        'Inspect motor cooling shroud airflow obstructions',
      ]),
      hoursAgo(1)
    );
    insertPrediction.run(
      'pred_02',
      'rob_06',
      61.7,
      24,
      19.8,
      62.4,
      94.8,
      'HIGH',
      1,
      'Axis 4 Servo Harmonic Drive Wear & Torque Ripple',
      'Motor load spikes above 76% during repetitive cell pick cycles indicate gear backlash growth.',
      'Perform Axis 4 harmonic reducer lubrication flush and encoder zero-offset recalibration.',
      JSON.stringify([
        'Inspect Axis 4 harmonic drive backlash',
        'Verify 48V DC bus ripple under peak torque',
        'Update servo dampening filter to v4.8.2',
      ]),
      hoursAgo(3)
    );
    insertPrediction.run(
      'pred_03',
      'rob_03',
      78.2,
      58,
      14.2,
      31.5,
      97.1,
      'MEDIUM',
      1,
      'Elevated Motor Winding Temperature Trend (+9°C over 7d baseline)',
      'Gradual thermal drift detected in Battery Cell Line pick-and-place cycles; within operational envelope but trending toward warning threshold.',
      'Clean heat-sink fins and schedule preventive thermal paste renewal during weekend shift.',
      JSON.stringify([
        'Clean cooling fan intake filters',
        'Verify ambient cell ventilation setpoint',
      ]),
      hoursAgo(6)
    );
    insertPrediction.run(
      'pred_04',
      'rob_01',
      96.4,
      312,
      4.1,
      3.8,
      98.7,
      'LOW',
      0,
      'Nominal Kinematic & Thermal Profile',
      'All 13 telemetry channels remain well inside nominal ABB IRB 6700 operating envelopes.',
      'Continue standard 1,000-hour preventive inspection cadence.',
      JSON.stringify(['Routine grease inspection at 5,000 runtime hours']),
      hoursAgo(8)
    );

    // Seed Faults
    insertFault.run('flt_01', 'rob_05', 'CRITICAL', 'ERR-DRV-502', 'Drive Motor & Thermal', 'Motor temperature exceeded 85°C threshold with 6.4 mm/s RMS vibration.', 'OPEN', hoursAgo(2), null);
    insertFault.run('flt_02', 'rob_06', 'HIGH', 'ERR-AX4-318', 'Axis 4 Actuator', 'Torque ripple anomaly detected during high-load lift sequence.', 'ACKNOWLEDGED', hoursAgo(5), null);
    insertFault.run('flt_03', 'rob_08', 'HIGH', 'ERR-NET-404', 'Telemetry Link', 'Heartbeat lost for >12 hours; battery critically low at 12%.', 'OPEN', hoursAgo(12), null);
    insertFault.run('flt_04', 'rob_03', 'MEDIUM', 'WRN-THM-210', 'Thermal Loop', 'Stator winding temperature trending +9°C above 30-day baseline.', 'OPEN', hoursAgo(9), null);
    insertFault.run('flt_05', 'rob_01', 'LOW', 'INF-CAL-102', 'Vision Encoder', 'Minor optical drift auto-compensated during calibration pass.', 'RESOLVED', hoursAgo(48), hoursAgo(42));

    // Seed Maintenance Tasks
    insertMaintenance.run('mnt_01', 'rob_05', 'Emergency Drive Bearing & Battery Cell Replacement', 'CORRECTIVE', 'URGENT', 'OVERDUE', daysFromNow(-1), null, 'Triggered by AI Prediction pred_01');
    insertMaintenance.run('mnt_02', 'rob_06', 'Axis 4 Harmonic Reducer Inspection & Firmware Upgrade', 'PREDICTIVE', 'HIGH', 'IN_PROGRESS', daysFromNow(0), null, 'Technician assigned in Cell B-05');
    insertMaintenance.run('mnt_03', 'rob_11', 'LiDAR Calibration & Articulated Leg Joint Seal Service', 'PREVENTIVE', 'MEDIUM', 'IN_PROGRESS', daysFromNow(1), null, 'Scheduled 4,000-hr service');
    insertMaintenance.run('mnt_04', 'rob_03', 'Thermal Loop Filter Cleaning & Coolant Check', 'PREDICTIVE', 'MEDIUM', 'SCHEDULED', daysFromNow(3), null, 'Weekend shift window');
    insertMaintenance.run('mnt_05', 'rob_09', 'Cleanroom Force-Torque Sensor Calibration', 'CALIBRATION', 'LOW', 'COMPLETED', daysFromNow(-4), hoursAgo(90), 'Passed ISO 9283 repeatability verification');

    // Seed Notifications
    insertNotification.run('not_01', 'rob_05', 'PUSH', 'CRITICAL', 'Critical Failure Risk: Carrier AMR 05', 'Failure probability reached 84.6% (RUL 9 days). Immediate isolation recommended.', 0, hoursAgo(1));
    insertNotification.run('not_02', 'rob_08', 'EMAIL', 'CRITICAL', 'Unit Offline: CoatPro 08', 'No telemetry heartbeat received from Paint Booth D-02 for 14 hours.', 0, hoursAgo(4));
    insertNotification.run('not_03', 'rob_06', 'IN_APP', 'WARNING', 'Axis 4 Torque Ripple Detected', 'Torque Cell 06 flagged ERR-AX4-318 during peak cell handling.', 0, hoursAgo(5));
    insertNotification.run('not_04', 'rob_03', 'IN_APP', 'WARNING', 'Thermal Drift Warning: Vanguard Pick 03', 'Motor winding temperature elevated +9°C above rolling baseline.', 1, hoursAgo(9));
    insertNotification.run('not_05', 'rob_09', 'IN_APP', 'INFO', 'Calibration Completed: Metrology Cobot 09', 'ISO 9283 repeatability certification verified and logged.', 1, hoursAgo(26));
  });

  tx();
}

