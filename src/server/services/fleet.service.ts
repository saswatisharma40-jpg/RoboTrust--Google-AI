import { fleetRepository } from '../repositories/fleet.repository.ts';
import { auditRepository } from '../repositories/audit.repository.ts';
import { cache } from '../utils/cache.ts';
import { ConflictError, NotFoundError } from '../utils/errors.ts';
import type {
  FleetAnalyticsBundle,
  GlobalSearchResults,
  OrganizationSettings,
  Robot,
  RobotDetailBundle,
  SensorTelemetry,
} from '../../types/fleet.types.ts';

const DASHBOARD_CACHE_KEY = 'fleet:dashboard:bundle';

export const fleetService = {
  getDashboardBundle(): FleetAnalyticsBundle {
    const cached = cache.get<FleetAnalyticsBundle>(DASHBOARD_CACHE_KEY);
    if (cached) return cached;

    const robots = fleetRepository.listAllRobots();
    const faults = fleetRepository.listFaults();
    const maintenance = fleetRepository.listMaintenance();
    const predictions = fleetRepository.listPredictions(undefined, 20);
    const notifications = fleetRepository.listNotifications();
    const series = fleetRepository.getAggregateTimeSeries();
    const audit = auditRepository.listRecent(6, 0);

    const total = robots.length;
    const healthy = robots.filter((r) => r.status === 'HEALTHY').length;
    const faulty = robots.filter((r) => r.status === 'FAULTY' || r.status === 'WARNING').length;
    const critical = robots.filter((r) => r.status === 'CRITICAL').length;
    const offline = robots.filter((r) => r.status === 'OFFLINE').length;
    const maintenanceCount = robots.filter((r) => r.status === 'MAINTENANCE').length;

    const avgBattery =
      total > 0 ? Number((robots.reduce((acc, r) => acc + r.batteryLevel, 0) / total).toFixed(1)) : 0;
    const fleetHealthPct =
      total > 0 ? Number((robots.reduce((acc, r) => acc + r.healthScore, 0) / total).toFixed(1)) : 0;

    const maintenanceDue = maintenance.filter(
      (m) => m.status === 'SCHEDULED' || m.status === 'OVERDUE' || m.status === 'IN_PROGRESS'
    ).length;

    const avgConfidence =
      predictions.length > 0
        ? Number((predictions.reduce((acc, p) => acc + p.confidencePct, 0) / predictions.length).toFixed(1))
        : 98.7;

    const unreadNotifications = notifications.filter((n) => !n.isRead).length;
    const todaysAlerts = faults.filter((f) => f.status !== 'RESOLVED').length;

    // Department comparison aggregation
    const deptMap = new Map<string, { healthSum: number; battSum: number; count: number }>();
    for (const r of robots) {
      const entry = deptMap.get(r.department) || { healthSum: 0, battSum: 0, count: 0 };
      entry.healthSum += r.healthScore;
      entry.battSum += r.batteryLevel;
      entry.count += 1;
      deptMap.set(r.department, entry);
    }

    const departmentComparison = Array.from(deptMap.entries()).map(([department, d]) => ({
      department,
      healthScore: Number((d.healthSum / d.count).toFixed(1)),
      batteryAvg: Number((d.battSum / d.count).toFixed(1)),
      robotCount: d.count,
    }));

    // Fault distribution by subsystem
    const faultSubMap = new Map<string, number>();
    for (const f of faults) {
      faultSubMap.set(f.subsystem, (faultSubMap.get(f.subsystem) || 0) + 1);
    }
    const faultColors = ['#DC2626', '#D97706', '#2563EB', '#0EA5E9', '#64748B'];
    const faultDistribution = Array.from(faultSubMap.entries()).map(([label, value], idx) => ({
      label,
      value,
      color: faultColors[idx % faultColors.length],
    }));

    const robotStatusBreakdown = [
      { label: 'Healthy', value: healthy, color: '#16A34A' },
      { label: 'Warning / Faulty', value: faulty, color: '#D97706' },
      { label: 'Critical', value: critical, color: '#DC2626' },
      { label: 'Offline', value: offline, color: '#64748B' },
      { label: 'Maintenance', value: maintenanceCount, color: '#2563EB' },
    ].filter((s) => s.value > 0);

    const batteryTrend = series.map((pt) => ({
      label: pt.bucket,
      value: pt.avgBattery,
    }));

    const healthTrend = series.map((pt) => ({
      label: pt.bucket,
      value: pt.avgHealth,
    }));

    const sensorActivity = series.map((pt) => ({
      label: pt.bucket,
      value: pt.avgTemp,
      secondaryValue: pt.avgLatency,
    }));

    const predictionAccuracyTrend = predictions
      .slice(0, 8)
      .reverse()
      .map((p, idx) => ({
        label: p.serialCode || `Run ${idx + 1}`,
        value: p.confidencePct,
      }));

    const recentActivity = [
      ...notifications.slice(0, 3).map((n) => ({
        id: n.id,
        title: n.title,
        category: 'ALERT' as const,
        timestamp: n.createdAt,
        detail: n.message,
      })),
      ...predictions.slice(0, 2).map((p) => ({
        id: p.id,
        title: `AI Assessment · ${p.robotName || p.robotId}`,
        category: 'PREDICTION' as const,
        timestamp: p.createdAt,
        detail: `${p.riskLevel} risk (${p.confidencePct}% confidence) — RUL ${p.remainingUsefulLifeDays}d`,
      })),
      ...audit.logs.slice(0, 2).map((a) => ({
        id: a.id,
        title: a.action,
        category: 'AUDIT' as const,
        timestamp: a.createdAt,
        detail: `${a.actorEmail} — ${a.details}`,
      })),
    ].sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

    const bundle: FleetAnalyticsBundle = {
      kpis: {
        totalRobots: total,
        healthyRobots: healthy,
        faultyRobots: faulty,
        criticalRobots: critical,
        offlineRobots: offline,
        maintenanceRobots: maintenanceCount,
        todaysAlerts,
        unreadNotifications,
        avgBattery,
        fleetHealthPct,
        maintenanceDue,
        predictionAccuracyPct: avgConfidence,
      },
      batteryTrend,
      healthTrend,
      faultDistribution,
      robotStatusBreakdown,
      departmentComparison,
      maintenanceTimeline: maintenance,
      predictionAccuracyTrend,
      sensorActivity,
      recentActivity: recentActivity.slice(0, 8),
    };

    cache.set(DASHBOARD_CACHE_KEY, bundle, 15);
    return bundle;
  },

  invalidateCache(): void {
    cache.invalidatePrefix('fleet:');
  },

  queryRobots(params: Parameters<typeof fleetRepository.queryRobots>[0]) {
    return fleetRepository.queryRobots(params);
  },

  getRobotDetail(robotId: string): RobotDetailBundle {
    const robot = fleetRepository.findRobotById(robotId);
    if (!robot) throw new NotFoundError('Robot not found');
    const sensorHistory = fleetRepository.getSensorsForRobot(robotId, 20);
    const predictions = fleetRepository.listPredictions(robotId, 10);
    const faults = fleetRepository.listFaults(robotId);
    const maintenance = fleetRepository.listMaintenance(robotId);
    return {
      robot,
      latestSensor: sensorHistory[0] || null,
      sensorHistory,
      predictions,
      faults,
      maintenance,
    };
  },

  createRobot(
    input: Omit<Robot, 'id' | 'lastHeartbeatAt' | 'createdAt' | 'updatedAt'>,
    actor: { userId: string; email: string; ipAddress: string }
  ): Robot {
    try {
      const created = fleetRepository.createRobot(input);
      this.invalidateCache();
      auditRepository.create({
        actorUserId: actor.userId,
        actorEmail: actor.email,
        action: 'ROBOT_CREATED',
        resourceType: 'ROBOT',
        resourceId: created.id,
        ipAddress: actor.ipAddress,
        status: 'SUCCESS',
        details: `Registered ${created.name} (${created.serialCode})`,
      });
      return created;
    } catch (err) {
      if (err instanceof Error && err.message.includes('UNIQUE')) {
        throw new ConflictError(`Robot serial code ${input.serialCode} already exists`);
      }
      throw err;
    }
  },

  bulkImportRobots(
    items: Array<Omit<Robot, 'id' | 'lastHeartbeatAt' | 'createdAt' | 'updatedAt'>>,
    actor: { userId: string; email: string; ipAddress: string }
  ): { imported: number; skipped: number } {
    let imported = 0;
    let skipped = 0;
    for (const item of items) {
      try {
        fleetRepository.createRobot(item);
        imported += 1;
      } catch {
        skipped += 1;
      }
    }
    this.invalidateCache();
    auditRepository.create({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'ROBOT_BULK_IMPORT',
      resourceType: 'ROBOT',
      ipAddress: actor.ipAddress,
      status: 'SUCCESS',
      details: `Imported ${imported} robots (${skipped} skipped)`,
    });
    return { imported, skipped };
  },

  updateRobot(
    id: string,
    updates: Partial<Omit<Robot, 'id' | 'createdAt' | 'updatedAt'>>,
    actor: { userId: string; email: string; ipAddress: string }
  ): Robot {
    const updated = fleetRepository.updateRobot(id, updates);
    if (!updated) throw new NotFoundError('Robot not found');
    this.invalidateCache();
    auditRepository.create({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'ROBOT_UPDATED',
      resourceType: 'ROBOT',
      resourceId: id,
      ipAddress: actor.ipAddress,
      status: 'SUCCESS',
      details: `Updated ${updated.name} (${Object.keys(updates).join(', ')})`,
    });
    return updated;
  },

  deleteRobot(id: string, actor: { userId: string; email: string; ipAddress: string }): void {
    const deleted = fleetRepository.deleteRobot(id);
    if (!deleted) throw new NotFoundError('Robot not found');
    this.invalidateCache();
    auditRepository.create({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'ROBOT_DELETED',
      resourceType: 'ROBOT',
      resourceId: id,
      ipAddress: actor.ipAddress,
      status: 'SUCCESS',
      details: `Deleted robot ${id}`,
    });
  },

  bulkDeleteRobots(ids: string[], actor: { userId: string; email: string; ipAddress: string }): number {
    const count = fleetRepository.bulkDeleteRobots(ids);
    this.invalidateCache();
    auditRepository.create({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'ROBOT_BULK_DELETE',
      resourceType: 'ROBOT',
      ipAddress: actor.ipAddress,
      status: 'SUCCESS',
      details: `Deleted ${count} robots`,
    });
    return count;
  },

  recordSensorSample(
    robotId: string,
    overrides?: { batteryPct?: number; motorTempC?: number; vibrationMmS?: number; motorLoadPct?: number }
  ): SensorTelemetry {
    const robot = fleetRepository.findRobotById(robotId);
    if (!robot) throw new NotFoundError('Robot not found');
    const prev = fleetRepository.getSensorsForRobot(robotId, 1)[0];

    const jitter = (base: number, delta: number, min: number, max: number) =>
      Number(Math.min(max, Math.max(min, base + (Math.random() * 2 - 1) * delta)).toFixed(2));

    const batteryPct = overrides?.batteryPct ?? jitter(prev?.batteryPct ?? robot.batteryLevel, 1.2, 5, 100);
    const motorTempC = overrides?.motorTempC ?? jitter(prev?.motorTempC ?? 55, 2.4, 24, 110);
    const vibrationMmS = overrides?.vibrationMmS ?? jitter(prev?.vibrationMmS ?? 1.8, 0.35, 0.3, 12);
    const motorLoadPct = overrides?.motorLoadPct ?? jitter(prev?.motorLoadPct ?? 60, 4.5, 5, 100);

    // Derive sensor health penalty cleanly from thermal/vibration bounds
    const thermalPenalty = motorTempC > 75 ? (motorTempC - 75) * 1.1 : 0;
    const vibPenalty = vibrationMmS > 3.5 ? (vibrationMmS - 3.5) * 6.5 : 0;
    const sensorHealthPct = Number(Math.max(15, Math.min(99.5, 97 - thermalPenalty - vibPenalty)).toFixed(1));

    const sample = fleetRepository.insertSensorSample({
      robotId,
      batteryPct,
      motorTempC,
      cpuUsagePct: jitter(prev?.cpuUsagePct ?? 45, 5, 8, 98),
      ramUsagePct: jitter(prev?.ramUsagePct ?? 52, 3, 15, 96),
      vibrationMmS,
      motorLoadPct,
      voltageV: jitter(prev?.voltageV ?? 47.8, 0.4, 38, 52),
      currentA: jitter(prev?.currentA ?? 20.4, 1.8, 2, 48),
      humidityPct: jitter(prev?.humidityPct ?? 42, 1.5, 18, 85),
      networkLatencyMs: jitter(prev?.networkLatencyMs ?? 14, 3.5, 4, 250),
      signalStrengthDbm: jitter(prev?.signalStrengthDbm ?? -56, 2.5, -95, -30),
      runtimeHours: Number(((prev?.runtimeHours ?? robot.runtimeHours) + 0.2).toFixed(1)),
      sensorHealthPct,
    });

    this.invalidateCache();
    return sample;
  },

  globalSearch(query: string): GlobalSearchResults {
    const q = query.trim().toLowerCase();
    if (!q) return { robots: [], faults: [], maintenance: [] };

    const robots = fleetRepository
      .listAllRobots()
      .filter(
        (r) =>
          r.name.toLowerCase().includes(q) ||
          r.serialCode.toLowerCase().includes(q) ||
          r.department.toLowerCase().includes(q) ||
          r.manufacturer.toLowerCase().includes(q)
      )
      .slice(0, 6);

    const faults = fleetRepository
      .listFaults()
      .filter(
        (f) =>
          f.code.toLowerCase().includes(q) ||
          f.subsystem.toLowerCase().includes(q) ||
          f.description.toLowerCase().includes(q) ||
          (f.robotName || '').toLowerCase().includes(q)
      )
      .slice(0, 5);

    const maintenance = fleetRepository
      .listMaintenance()
      .filter(
        (m) =>
          m.title.toLowerCase().includes(q) ||
          m.maintenanceType.toLowerCase().includes(q) ||
          (m.robotName || '').toLowerCase().includes(q)
      )
      .slice(0, 5);

    return { robots, faults, maintenance };
  },

  updateOrganizationSettings(
    updates: Partial<OrganizationSettings>,
    actor: { userId: string; email: string; ipAddress: string }
  ): OrganizationSettings {
    const saved = fleetRepository.updateOrganizationSettings(updates);
    auditRepository.create({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'ORG_SETTINGS_UPDATED',
      resourceType: 'SETTINGS',
      ipAddress: actor.ipAddress,
      status: 'SUCCESS',
      details: `Updated organization configuration`,
    });
    return saved;
  },
};
