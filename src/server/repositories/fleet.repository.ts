import { randomUUID } from 'node:crypto';
import { getDb } from '../config/database.ts';
import type {
  FaultRecord,
  MaintenanceTask,
  NotificationItem,
  OrganizationSettings,
  PredictionRecord,
  ReportRecord,
  RiskLevel,
  Robot,
  RobotStatus,
  SensorTelemetry,
} from '../../types/fleet.types.ts';

interface RobotRow {
  id: string;
  serial_code: string;
  name: string;
  model: string;
  manufacturer: string;
  department: string;
  zone: string;
  status: RobotStatus;
  health_score: number;
  battery_level: number;
  runtime_hours: number;
  firmware_version: string;
  installed_at: string;
  last_heartbeat_at: string;
  created_at: string;
  updated_at: string;
}

interface SensorRow {
  id: string;
  robot_id: string;
  battery_pct: number;
  motor_temp_c: number;
  cpu_usage_pct: number;
  ram_usage_pct: number;
  vibration_mm_s: number;
  motor_load_pct: number;
  voltage_v: number;
  current_a: number;
  humidity_pct: number;
  network_latency_ms: number;
  signal_strength_dbm: number;
  runtime_hours: number;
  sensor_health_pct: number;
  recorded_at: string;
}

interface PredictionRow {
  id: string;
  robot_id: string;
  robot_name?: string;
  serial_code?: string;
  health_score: number;
  remaining_useful_life_days: number;
  battery_degradation_pct: number;
  failure_probability_pct: number;
  confidence_pct: number;
  risk_level: RiskLevel;
  anomaly_detected: number;
  root_cause: string;
  summary: string;
  recommended_action: string;
  maintenance_suggestions: string;
  created_at: string;
}

interface FaultRow {
  id: string;
  robot_id: string;
  robot_name?: string;
  serial_code?: string;
  severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  code: string;
  subsystem: string;
  description: string;
  status: 'OPEN' | 'ACKNOWLEDGED' | 'RESOLVED';
  detected_at: string;
  resolved_at: string | null;
}

interface MaintenanceRow {
  id: string;
  robot_id: string;
  robot_name?: string;
  serial_code?: string;
  assigned_user_id: string | null;
  title: string;
  maintenance_type: 'PREVENTIVE' | 'PREDICTIVE' | 'CORRECTIVE' | 'CALIBRATION';
  priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
  status: 'SCHEDULED' | 'IN_PROGRESS' | 'COMPLETED' | 'OVERDUE';
  scheduled_date: string;
  completed_at: string | null;
  notes: string;
  created_at: string;
}

interface NotificationRow {
  id: string;
  robot_id: string | null;
  robot_name?: string | null;
  channel: 'IN_APP' | 'EMAIL' | 'PUSH';
  severity: 'INFO' | 'WARNING' | 'CRITICAL';
  title: string;
  message: string;
  is_read: number;
  created_at: string;
}

interface ReportRow {
  id: string;
  generated_by_user_id: string;
  generated_by_name?: string;
  report_type: 'ROBOT' | 'MAINTENANCE' | 'FAULT' | 'ANALYTICS';
  format: 'PDF' | 'EXCEL' | 'CSV';
  title: string;
  row_count: number;
  created_at: string;
}

function mapRobot(r: RobotRow): Robot {
  return {
    id: r.id,
    serialCode: r.serial_code,
    name: r.name,
    model: r.model,
    manufacturer: r.manufacturer,
    department: r.department,
    zone: r.zone,
    status: r.status,
    healthScore: r.health_score,
    batteryLevel: r.battery_level,
    runtimeHours: r.runtime_hours,
    firmwareVersion: r.firmware_version,
    installedAt: r.installed_at,
    lastHeartbeatAt: r.last_heartbeat_at,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

function mapSensor(s: SensorRow): SensorTelemetry {
  return {
    id: s.id,
    robotId: s.robot_id,
    batteryPct: s.battery_pct,
    motorTempC: s.motor_temp_c,
    cpuUsagePct: s.cpu_usage_pct,
    ramUsagePct: s.ram_usage_pct,
    vibrationMmS: s.vibration_mm_s,
    motorLoadPct: s.motor_load_pct,
    voltageV: s.voltage_v,
    currentA: s.current_a,
    humidityPct: s.humidity_pct,
    networkLatencyMs: s.network_latency_ms,
    signalStrengthDbm: s.signal_strength_dbm,
    runtimeHours: s.runtime_hours,
    sensorHealthPct: s.sensor_health_pct,
    recordedAt: s.recorded_at,
  };
}

function mapPrediction(p: PredictionRow): PredictionRecord {
  let suggestions: string[] = [];
  try {
    const parsed = JSON.parse(p.maintenance_suggestions || '[]');
    if (Array.isArray(parsed)) suggestions = parsed.map(String);
  } catch {
    suggestions = [];
  }
  return {
    id: p.id,
    robotId: p.robot_id,
    robotName: p.robot_name,
    serialCode: p.serial_code,
    healthScore: p.health_score,
    remainingUsefulLifeDays: p.remaining_useful_life_days,
    batteryDegradationPct: p.battery_degradation_pct,
    failureProbabilityPct: p.failure_probability_pct,
    confidencePct: p.confidence_pct,
    riskLevel: (p.risk_level || 'LOW') as RiskLevel,
    anomalyDetected: Boolean(p.anomaly_detected),
    rootCause: p.root_cause || p.summary,
    summary: p.summary,
    recommendedAction: p.recommended_action,
    maintenanceSuggestions: suggestions,
    createdAt: p.created_at,
  };
}

function mapFault(f: FaultRow): FaultRecord {
  return {
    id: f.id,
    robotId: f.robot_id,
    robotName: f.robot_name,
    serialCode: f.serial_code,
    severity: f.severity,
    code: f.code,
    subsystem: f.subsystem,
    description: f.description,
    status: f.status,
    detectedAt: f.detected_at,
    resolvedAt: f.resolved_at,
  };
}

function mapMaintenance(m: MaintenanceRow): MaintenanceTask {
  return {
    id: m.id,
    robotId: m.robot_id,
    robotName: m.robot_name,
    serialCode: m.serial_code,
    assignedUserId: m.assigned_user_id,
    title: m.title,
    maintenanceType: m.maintenance_type,
    priority: m.priority,
    status: m.status,
    scheduledDate: m.scheduled_date,
    completedAt: m.completed_at,
    notes: m.notes,
    createdAt: m.created_at,
  };
}

export const fleetRepository = {
  listAllRobots(): Robot[] {
    const db = getDb();
    const rows = db.prepare(`SELECT * FROM robots ORDER BY health_score ASC, name ASC`).all() as RobotRow[];
    return rows.map(mapRobot);
  },

  queryRobots(params: {
    search?: string;
    department?: string;
    status?: string;
    manufacturer?: string;
    minHealth?: number;
    sortBy?: string;
    sortDir?: string;
    page?: number;
    pageSize?: number;
  }): { robots: Robot[]; total: number } {
    const db = getDb();
    const conditions: string[] = [];
    const args: unknown[] = [];

    if (params.search && params.search.trim()) {
      const q = `%${params.search.trim()}%`;
      conditions.push(`(name LIKE ? OR serial_code LIKE ? OR model LIKE ? OR department LIKE ? OR zone LIKE ?)`);
      args.push(q, q, q, q, q);
    }
    if (params.department) {
      conditions.push(`department = ?`);
      args.push(params.department);
    }
    if (params.status) {
      conditions.push(`status = ?`);
      args.push(params.status);
    }
    if (params.manufacturer) {
      conditions.push(`manufacturer = ?`);
      args.push(params.manufacturer);
    }
    if (typeof params.minHealth === 'number' && !Number.isNaN(params.minHealth)) {
      conditions.push(`health_score >= ?`);
      args.push(params.minHealth);
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const sortColumnMap: Record<string, string> = {
      name: 'name',
      serialCode: 'serial_code',
      department: 'department',
      status: 'status',
      healthScore: 'health_score',
      batteryLevel: 'battery_level',
      runtimeHours: 'runtime_hours',
      installedAt: 'installed_at',
    };
    const col = sortColumnMap[params.sortBy || ''] || 'name';
    const dir = params.sortDir?.toLowerCase() === 'desc' ? 'DESC' : 'ASC';

    const countRow = db.prepare(`SELECT COUNT(*) AS total FROM robots ${where}`).get(...args) as { total: number };
    const page = Math.max(params.page || 1, 1);
    const pageSize = Math.min(Math.max(params.pageSize || 10, 1), 100);
    const offset = (page - 1) * pageSize;

    const rows = db
      .prepare(`SELECT * FROM robots ${where} ORDER BY ${col} ${dir} LIMIT ? OFFSET ?`)
      .all(...args, pageSize, offset) as RobotRow[];

    return {
      total: countRow.total,
      robots: rows.map(mapRobot),
    };
  },

  findRobotById(id: string): Robot | null {
    const db = getDb();
    const row = db.prepare(`SELECT * FROM robots WHERE id = ?`).get(id) as RobotRow | undefined;
    return row ? mapRobot(row) : null;
  },

  createRobot(input: Omit<Robot, 'id' | 'lastHeartbeatAt' | 'createdAt' | 'updatedAt'>): Robot {
    const db = getDb();
    const id = `rob_${randomUUID().slice(0, 8)}`;
    db.prepare(
      `INSERT INTO robots (
        id, serial_code, name, model, manufacturer, department, zone,
        status, health_score, battery_level, runtime_hours, firmware_version, installed_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      input.serialCode,
      input.name,
      input.model,
      input.manufacturer,
      input.department,
      input.zone,
      input.status,
      input.healthScore,
      input.batteryLevel,
      input.runtimeHours,
      input.firmwareVersion,
      input.installedAt
    );

    // Insert initial baseline sensor sample
    db.prepare(
      `INSERT INTO sensors (
        id, robot_id, battery_pct, motor_temp_c, cpu_usage_pct, ram_usage_pct,
        vibration_mm_s, motor_load_pct, voltage_v, current_a, humidity_pct,
        network_latency_ms, signal_strength_dbm, runtime_hours, sensor_health_pct
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      `sen_${randomUUID().slice(0, 8)}`,
      id,
      input.batteryLevel,
      54.2,
      41.0,
      48.5,
      1.4,
      56.0,
      48.0,
      19.4,
      42.0,
      12.0,
      -55.0,
      input.runtimeHours,
      input.healthScore
    );

    return this.findRobotById(id)!;
  },

  updateRobot(id: string, updates: Partial<Omit<Robot, 'id' | 'createdAt' | 'updatedAt'>>): Robot | null {
    const db = getDb();
    const fieldMap: Array<[keyof typeof updates, string]> = [
      ['serialCode', 'serial_code'],
      ['name', 'name'],
      ['model', 'model'],
      ['manufacturer', 'manufacturer'],
      ['department', 'department'],
      ['zone', 'zone'],
      ['status', 'status'],
      ['healthScore', 'health_score'],
      ['batteryLevel', 'battery_level'],
      ['runtimeHours', 'runtime_hours'],
      ['firmwareVersion', 'firmware_version'],
      ['installedAt', 'installed_at'],
    ];

    const sets: string[] = [];
    const params: unknown[] = [];
    for (const [key, col] of fieldMap) {
      if (updates[key] !== undefined) {
        sets.push(`${col} = ?`);
        params.push(updates[key]);
      }
    }
    if (sets.length === 0) return this.findRobotById(id);

    sets.push(`updated_at = datetime('now')`);
    params.push(id);
    db.prepare(`UPDATE robots SET ${sets.join(', ')} WHERE id = ?`).run(...params);
    return this.findRobotById(id);
  },

  deleteRobot(id: string): boolean {
    const db = getDb();
    const res = db.prepare(`DELETE FROM robots WHERE id = ?`).run(id);
    return res.changes > 0;
  },

  bulkDeleteRobots(ids: string[]): number {
    const db = getDb();
    const stmt = db.prepare(`DELETE FROM robots WHERE id = ?`);
    const tx = db.transaction(() => {
      let deleted = 0;
      for (const id of ids) {
        deleted += stmt.run(id).changes;
      }
      return deleted;
    });
    return tx();
  },

  getSensorsForRobot(robotId: string, limit = 24): SensorTelemetry[] {
    const db = getDb();
    const rows = db
      .prepare(`SELECT * FROM sensors WHERE robot_id = ? ORDER BY recorded_at DESC LIMIT ?`)
      .all(robotId, limit) as SensorRow[];
    return rows.map(mapSensor);
  },

  insertSensorSample(sample: Omit<SensorTelemetry, 'id' | 'recordedAt'>): SensorTelemetry {
    const db = getDb();
    const id = `sen_${randomUUID().slice(0, 8)}`;
    db.prepare(
      `INSERT INTO sensors (
        id, robot_id, battery_pct, motor_temp_c, cpu_usage_pct, ram_usage_pct,
        vibration_mm_s, motor_load_pct, voltage_v, current_a, humidity_pct,
        network_latency_ms, signal_strength_dbm, runtime_hours, sensor_health_pct
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      sample.robotId,
      sample.batteryPct,
      sample.motorTempC,
      sample.cpuUsagePct,
      sample.ramUsagePct,
      sample.vibrationMmS,
      sample.motorLoadPct,
      sample.voltageV,
      sample.currentA,
      sample.humidityPct,
      sample.networkLatencyMs,
      sample.signalStrengthDbm,
      sample.runtimeHours,
      sample.sensorHealthPct
    );

    db.prepare(
      `UPDATE robots SET battery_level = ?, health_score = ?, runtime_hours = ?, last_heartbeat_at = datetime('now'), updated_at = datetime('now') WHERE id = ?`
    ).run(sample.batteryPct, sample.sensorHealthPct, sample.runtimeHours, sample.robotId);

    const row = db.prepare(`SELECT * FROM sensors WHERE id = ?`).get(id) as SensorRow;
    return mapSensor(row);
  },

  listPredictions(robotId?: string, limit = 40): PredictionRecord[] {
    const db = getDb();
    const where = robotId ? 'WHERE p.robot_id = ?' : '';
    const args = robotId ? [robotId, limit] : [limit];
    const rows = db
      .prepare(
        `SELECT p.*, r.name AS robot_name, r.serial_code AS serial_code
         FROM predictions p
         INNER JOIN robots r ON r.id = p.robot_id
         ${where}
         ORDER BY p.created_at DESC
         LIMIT ?`
      )
      .all(...args) as PredictionRow[];
    return rows.map(mapPrediction);
  },

  createPrediction(input: Omit<PredictionRecord, 'id' | 'createdAt' | 'robotName' | 'serialCode'>): PredictionRecord {
    const db = getDb();
    const id = `pred_${randomUUID().slice(0, 8)}`;
    db.prepare(
      `INSERT INTO predictions (
        id, robot_id, health_score, remaining_useful_life_days, battery_degradation_pct,
        failure_probability_pct, confidence_pct, risk_level, anomaly_detected,
        root_cause, summary, recommended_action, maintenance_suggestions
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      input.robotId,
      input.healthScore,
      input.remainingUsefulLifeDays,
      input.batteryDegradationPct,
      input.failureProbabilityPct,
      input.confidencePct,
      input.riskLevel,
      input.anomalyDetected ? 1 : 0,
      input.rootCause,
      input.summary,
      input.recommendedAction,
      JSON.stringify(input.maintenanceSuggestions)
    );

    const row = db
      .prepare(
        `SELECT p.*, r.name AS robot_name, r.serial_code AS serial_code
         FROM predictions p INNER JOIN robots r ON r.id = p.robot_id WHERE p.id = ?`
      )
      .get(id) as PredictionRow;
    return mapPrediction(row);
  },

  listFaults(robotId?: string, status?: string): FaultRecord[] {
    const db = getDb();
    const conditions: string[] = [];
    const args: unknown[] = [];
    if (robotId) {
      conditions.push('f.robot_id = ?');
      args.push(robotId);
    }
    if (status) {
      conditions.push('f.status = ?');
      args.push(status);
    }
    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const rows = db
      .prepare(
        `SELECT f.*, r.name AS robot_name, r.serial_code AS serial_code
         FROM faults f INNER JOIN robots r ON r.id = f.robot_id
         ${where}
         ORDER BY f.detected_at DESC`
      )
      .all(...args) as FaultRow[];
    return rows.map(mapFault);
  },

  updateFaultStatus(faultId: string, status: 'OPEN' | 'ACKNOWLEDGED' | 'RESOLVED'): FaultRecord | null {
    const db = getDb();
    const resolvedAt = status === 'RESOLVED' ? new Date().toISOString() : null;
    db.prepare(`UPDATE faults SET status = ?, resolved_at = ? WHERE id = ?`).run(status, resolvedAt, faultId);
    const row = db
      .prepare(
        `SELECT f.*, r.name AS robot_name, r.serial_code AS serial_code
         FROM faults f INNER JOIN robots r ON r.id = f.robot_id WHERE f.id = ?`
      )
      .get(faultId) as FaultRow | undefined;
    return row ? mapFault(row) : null;
  },

  listMaintenance(robotId?: string): MaintenanceTask[] {
    const db = getDb();
    const where = robotId ? 'WHERE m.robot_id = ?' : '';
    const args = robotId ? [robotId] : [];
    const rows = db
      .prepare(
        `SELECT m.*, r.name AS robot_name, r.serial_code AS serial_code
         FROM maintenance m INNER JOIN robots r ON r.id = m.robot_id
         ${where}
         ORDER BY m.scheduled_date ASC`
      )
      .all(...args) as MaintenanceRow[];
    return rows.map(mapMaintenance);
  },

  createMaintenance(input: {
    robotId: string;
    assignedUserId: string | null;
    title: string;
    maintenanceType: 'PREVENTIVE' | 'PREDICTIVE' | 'CORRECTIVE' | 'CALIBRATION';
    priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
    scheduledDate: string;
    notes: string;
  }): MaintenanceTask {
    const db = getDb();
    const id = `mnt_${randomUUID().slice(0, 8)}`;
    db.prepare(
      `INSERT INTO maintenance (id, robot_id, assigned_user_id, title, maintenance_type, priority, status, scheduled_date, notes)
       VALUES (?, ?, ?, ?, ?, ?, 'SCHEDULED', ?, ?)`
    ).run(id, input.robotId, input.assignedUserId, input.title, input.maintenanceType, input.priority, input.scheduledDate, input.notes);

    const row = db
      .prepare(
        `SELECT m.*, r.name AS robot_name, r.serial_code AS serial_code
         FROM maintenance m INNER JOIN robots r ON r.id = m.robot_id WHERE m.id = ?`
      )
      .get(id) as MaintenanceRow;
    return mapMaintenance(row);
  },

  updateMaintenance(
    id: string,
    updates: { status?: 'SCHEDULED' | 'IN_PROGRESS' | 'COMPLETED' | 'OVERDUE'; priority?: 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT'; notes?: string }
  ): MaintenanceTask | null {
    const db = getDb();
    const sets: string[] = [];
    const params: unknown[] = [];
    if (updates.status !== undefined) {
      sets.push('status = ?');
      params.push(updates.status);
      sets.push('completed_at = ?');
      params.push(updates.status === 'COMPLETED' ? new Date().toISOString() : null);
    }
    if (updates.priority !== undefined) {
      sets.push('priority = ?');
      params.push(updates.priority);
    }
    if (updates.notes !== undefined) {
      sets.push('notes = ?');
      params.push(updates.notes);
    }
    if (sets.length > 0) {
      params.push(id);
      db.prepare(`UPDATE maintenance SET ${sets.join(', ')} WHERE id = ?`).run(...params);
    }
    const row = db
      .prepare(
        `SELECT m.*, r.name AS robot_name, r.serial_code AS serial_code
         FROM maintenance m INNER JOIN robots r ON r.id = m.robot_id WHERE m.id = ?`
      )
      .get(id) as MaintenanceRow | undefined;
    return row ? mapMaintenance(row) : null;
  },

  listNotifications(): NotificationItem[] {
    const db = getDb();
    const rows = db
      .prepare(
        `SELECT n.*, r.name AS robot_name
         FROM notifications n LEFT JOIN robots r ON r.id = n.robot_id
         ORDER BY n.created_at DESC LIMIT 60`
      )
      .all() as NotificationRow[];
    return rows.map((n) => ({
      id: n.id,
      robotId: n.robot_id,
      robotName: n.robot_name,
      channel: n.channel,
      severity: n.severity,
      title: n.title,
      message: n.message,
      isRead: Boolean(n.is_read),
      createdAt: n.created_at,
    }));
  },

  createNotification(input: {
    robotId: string | null;
    channel: 'IN_APP' | 'EMAIL' | 'PUSH';
    severity: 'INFO' | 'WARNING' | 'CRITICAL';
    title: string;
    message: string;
  }): void {
    const db = getDb();
    db.prepare(
      `INSERT INTO notifications (id, robot_id, channel, severity, title, message, is_read)
       VALUES (?, ?, ?, ?, ?, ?, 0)`
    ).run(`not_${randomUUID().slice(0, 8)}`, input.robotId, input.channel, input.severity, input.title, input.message);
  },

  markNotificationRead(id: string): boolean {
    const db = getDb();
    const res = db.prepare(`UPDATE notifications SET is_read = 1 WHERE id = ?`).run(id);
    return res.changes > 0;
  },

  markAllNotificationsRead(): void {
    const db = getDb();
    db.prepare(`UPDATE notifications SET is_read = 1 WHERE is_read = 0`).run();
  },

  listReports(): ReportRecord[] {
    const db = getDb();
    const rows = db
      .prepare(
        `SELECT rep.*, u.full_name AS generated_by_name
         FROM reports rep LEFT JOIN users u ON u.id = rep.generated_by_user_id
         ORDER BY rep.created_at DESC LIMIT 50`
      )
      .all() as ReportRow[];
    return rows.map((r) => ({
      id: r.id,
      generatedByUserId: r.generated_by_user_id,
      generatedByName: r.generated_by_name || 'Operator',
      reportType: r.report_type,
      format: r.format,
      title: r.title,
      rowCount: r.row_count,
      createdAt: r.created_at,
    }));
  },

  createReport(input: {
    generatedByUserId: string;
    reportType: 'ROBOT' | 'MAINTENANCE' | 'FAULT' | 'ANALYTICS';
    format: 'PDF' | 'EXCEL' | 'CSV';
    title: string;
    rowCount: number;
  }): ReportRecord {
    const db = getDb();
    const id = `rep_${randomUUID().slice(0, 8)}`;
    db.prepare(
      `INSERT INTO reports (id, generated_by_user_id, report_type, format, title, row_count)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run(id, input.generatedByUserId, input.reportType, input.format, input.title, input.rowCount);

    const row = db
      .prepare(
        `SELECT rep.*, u.full_name AS generated_by_name
         FROM reports rep LEFT JOIN users u ON u.id = rep.generated_by_user_id WHERE rep.id = ?`
      )
      .get(id) as ReportRow;
    return {
      id: row.id,
      generatedByUserId: row.generated_by_user_id,
      generatedByName: row.generated_by_name || 'Operator',
      reportType: row.report_type,
      format: row.format,
      title: row.title,
      rowCount: row.row_count,
      createdAt: row.created_at,
    };
  },

  getOrganizationSettings(): OrganizationSettings {
    const db = getDb();
    const rows = db.prepare(`SELECT key, value FROM organization_settings`).all() as Array<{ key: string; value: string }>;
    const map = new Map(rows.map((r) => [r.key, r.value]));
    return {
      organizationName: map.get('organization_name') || 'RoboTrust Autonomous Operations',
      defaultTimezone: map.get('default_timezone') || 'UTC',
      language: map.get('language') || 'en-US',
      mfaEnforcement: map.get('mfa_enforcement') === 'required' ? 'required' : 'optional',
      sessionTimeoutMinutes: map.get('session_timeout_minutes') || '15',
      passwordMinLength: map.get('password_min_length') || '10',
      alertEmailEnabled: map.get('alert_email_enabled') !== 'false',
      alertPushEnabled: map.get('alert_push_enabled') !== 'false',
    };
  },

  updateOrganizationSettings(updates: Partial<OrganizationSettings>): OrganizationSettings {
    const db = getDb();
    const pairs: Array<[string, string | undefined]> = [
      ['organization_name', updates.organizationName],
      ['default_timezone', updates.defaultTimezone],
      ['language', updates.language],
      ['mfa_enforcement', updates.mfaEnforcement],
      ['session_timeout_minutes', updates.sessionTimeoutMinutes],
      ['password_min_length', updates.passwordMinLength],
      ['alert_email_enabled', updates.alertEmailEnabled !== undefined ? String(updates.alertEmailEnabled) : undefined],
      ['alert_push_enabled', updates.alertPushEnabled !== undefined ? String(updates.alertPushEnabled) : undefined],
    ];
    const stmt = db.prepare(
      `INSERT INTO organization_settings (key, value, updated_at) VALUES (?, ?, datetime('now'))
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')`
    );
    const tx = db.transaction(() => {
      for (const [k, v] of pairs) {
        if (v !== undefined) stmt.run(k, v);
      }
    });
    tx();
    return this.getOrganizationSettings();
  },

  getAggregateTimeSeries(): Array<{ bucket: string; avgBattery: number; avgHealth: number; avgTemp: number; avgLatency: number }> {
    const db = getDb();
    const rows = db
      .prepare(
        `SELECT
           strftime('%H:00', recorded_at) AS bucket,
           ROUND(AVG(battery_pct), 1) AS avgBattery,
           ROUND(AVG(sensor_health_pct), 1) AS avgHealth,
           ROUND(AVG(motor_temp_c), 1) AS avgTemp,
           ROUND(AVG(network_latency_ms), 1) AS avgLatency
         FROM sensors
         GROUP BY strftime('%Y-%m-%d %H', recorded_at)
         ORDER BY recorded_at ASC
         LIMIT 12`
      )
      .all() as Array<{ bucket: string; avgBattery: number; avgHealth: number; avgTemp: number; avgLatency: number }>;
    return rows;
  },
};
