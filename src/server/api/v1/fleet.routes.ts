import { Router } from 'express';
import { requireAuth, requirePermission } from '../../middleware/auth.middleware.ts';
import { fleetService } from '../../services/fleet.service.ts';
import { fleetRepository } from '../../repositories/fleet.repository.ts';
import { aiPredictionService } from '../../services/aiPrediction.service.ts';
import {
  bulkDeleteRobotsSchema,
  bulkImportRobotsSchema,
  createMaintenanceSchema,
  createReportSchema,
  createRobotSchema,
  runPredictionSchema,
  sampleTelemetrySchema,
  updateFaultSchema,
  updateMaintenanceSchema,
  updateOrganizationSettingsSchema,
  updateRobotSchema,
} from '../../validation/fleet.validation.ts';
import { PermissionKeys } from '../../../types/auth.types.ts';
import { NotFoundError } from '../../utils/errors.ts';

export const fleetRouter = Router();

fleetRouter.use(requireAuth);

fleetRouter.get('/dashboard', requirePermission(PermissionKeys.FLEET_READ), (_req, res, next) => {
  try {
    const bundle = fleetService.getDashboardBundle();
    res.json({ success: true, data: bundle });
  } catch (err) {
    next(err);
  }
});

fleetRouter.get('/search', requirePermission(PermissionKeys.FLEET_READ), (req, res, next) => {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q : '';
    const results = fleetService.globalSearch(q);
    res.json({ success: true, data: results });
  } catch (err) {
    next(err);
  }
});

// Robots CRUD + Bulk Operations
fleetRouter.get('/robots', requirePermission(PermissionKeys.FLEET_READ), (req, res, next) => {
  try {
    const minHealth = req.query.minHealth !== undefined && req.query.minHealth !== ''
      ? Number(req.query.minHealth)
      : undefined;
    const result = fleetService.queryRobots({
      search: typeof req.query.search === 'string' ? req.query.search : undefined,
      department: typeof req.query.department === 'string' ? req.query.department : undefined,
      status: typeof req.query.status === 'string' ? req.query.status : undefined,
      manufacturer: typeof req.query.manufacturer === 'string' ? req.query.manufacturer : undefined,
      minHealth,
      sortBy: typeof req.query.sortBy === 'string' ? req.query.sortBy : undefined,
      sortDir: typeof req.query.sortDir === 'string' ? req.query.sortDir : undefined,
      page: req.query.page ? Number(req.query.page) : 1,
      pageSize: req.query.pageSize ? Number(req.query.pageSize) : 10,
    });
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});

fleetRouter.post('/robots', requirePermission(PermissionKeys.FLEET_WRITE), (req, res, next) => {
  try {
    const input = createRobotSchema.parse(req.body);
    const robot = fleetService.createRobot(input, {
      userId: req.auth!.userId,
      email: req.auth!.email,
      ipAddress: req.ip || '127.0.0.1',
    });
    res.status(201).json({ success: true, data: { robot } });
  } catch (err) {
    next(err);
  }
});

fleetRouter.post('/robots/bulk-import', requirePermission(PermissionKeys.FLEET_WRITE), (req, res, next) => {
  try {
    const input = bulkImportRobotsSchema.parse(req.body);
    const summary = fleetService.bulkImportRobots(input.robots, {
      userId: req.auth!.userId,
      email: req.auth!.email,
      ipAddress: req.ip || '127.0.0.1',
    });
    res.status(201).json({ success: true, data: summary });
  } catch (err) {
    next(err);
  }
});

fleetRouter.post('/robots/bulk-delete', requirePermission(PermissionKeys.FLEET_DELETE), (req, res, next) => {
  try {
    const input = bulkDeleteRobotsSchema.parse(req.body);
    const deleted = fleetService.bulkDeleteRobots(input.ids, {
      userId: req.auth!.userId,
      email: req.auth!.email,
      ipAddress: req.ip || '127.0.0.1',
    });
    res.json({ success: true, data: { deleted } });
  } catch (err) {
    next(err);
  }
});

fleetRouter.get('/robots/:id', requirePermission(PermissionKeys.FLEET_READ), (req, res, next) => {
  try {
    const detail = fleetService.getRobotDetail(String(req.params.id));
    res.json({ success: true, data: detail });
  } catch (err) {
    next(err);
  }
});

fleetRouter.patch('/robots/:id', requirePermission(PermissionKeys.FLEET_WRITE), (req, res, next) => {
  try {
    const input = updateRobotSchema.parse(req.body);
    const robot = fleetService.updateRobot(String(req.params.id), input, {
      userId: req.auth!.userId,
      email: req.auth!.email,
      ipAddress: req.ip || '127.0.0.1',
    });
    res.json({ success: true, data: { robot } });
  } catch (err) {
    next(err);
  }
});

fleetRouter.delete('/robots/:id', requirePermission(PermissionKeys.FLEET_DELETE), (req, res, next) => {
  try {
    fleetService.deleteRobot(String(req.params.id), {
      userId: req.auth!.userId,
      email: req.auth!.email,
      ipAddress: req.ip || '127.0.0.1',
    });
    res.json({ success: true, data: { deleted: true } });
  } catch (err) {
    next(err);
  }
});

// Sensors & Digital Twin Live Telemetry
fleetRouter.get('/robots/:id/sensors', requirePermission(PermissionKeys.SENSORS_READ), (req, res, next) => {
  try {
    const limit = Math.min(Math.max(Number(req.query.limit || 20), 1), 100);
    const sensors = fleetRepository.getSensorsForRobot(String(req.params.id), limit);
    res.json({ success: true, data: { sensors } });
  } catch (err) {
    next(err);
  }
});

fleetRouter.post('/robots/:id/sensors/sample', requirePermission(PermissionKeys.SENSORS_READ), (req, res, next) => {
  try {
    const overrides = sampleTelemetrySchema.parse(req.body || {});
    const sample = fleetService.recordSensorSample(String(req.params.id), overrides);
    res.status(201).json({ success: true, data: { sample } });
  } catch (err) {
    next(err);
  }
});

// AI Predictive Analytics
fleetRouter.get('/predictions', requirePermission(PermissionKeys.FLEET_READ), (req, res, next) => {
  try {
    const robotId = typeof req.query.robotId === 'string' && req.query.robotId ? req.query.robotId : undefined;
    const predictions = fleetRepository.listPredictions(robotId, 50);
    res.json({ success: true, data: { predictions } });
  } catch (err) {
    next(err);
  }
});

fleetRouter.post('/predictions/analyze', requirePermission(PermissionKeys.PREDICTIONS_RUN), async (req, res, next) => {
  try {
    const input = runPredictionSchema.parse(req.body);
    const prediction = await aiPredictionService.runDiagnosticForRobot(input.robotId, {
      userId: req.auth!.userId,
      email: req.auth!.email,
      ipAddress: req.ip || '127.0.0.1',
    });
    fleetService.invalidateCache();
    res.status(201).json({ success: true, data: { prediction } });
  } catch (err) {
    next(err);
  }
});

// Faults
fleetRouter.get('/faults', requirePermission(PermissionKeys.FLEET_READ), (req, res, next) => {
  try {
    const robotId = typeof req.query.robotId === 'string' && req.query.robotId ? req.query.robotId : undefined;
    const status = typeof req.query.status === 'string' && req.query.status ? req.query.status : undefined;
    const faults = fleetRepository.listFaults(robotId, status);
    res.json({ success: true, data: { faults } });
  } catch (err) {
    next(err);
  }
});

fleetRouter.patch('/faults/:id', requirePermission(PermissionKeys.ALERTS_MANAGE), (req, res, next) => {
  try {
    const input = updateFaultSchema.parse(req.body);
    const fault = fleetRepository.updateFaultStatus(String(req.params.id), input.status);
    if (!fault) throw new NotFoundError('Fault not found');
    fleetService.invalidateCache();
    res.json({ success: true, data: { fault } });
  } catch (err) {
    next(err);
  }
});

// Maintenance
fleetRouter.get('/maintenance', requirePermission(PermissionKeys.FLEET_READ), (req, res, next) => {
  try {
    const robotId = typeof req.query.robotId === 'string' && req.query.robotId ? req.query.robotId : undefined;
    const tasks = fleetRepository.listMaintenance(robotId);
    res.json({ success: true, data: { tasks } });
  } catch (err) {
    next(err);
  }
});

fleetRouter.post('/maintenance', requirePermission(PermissionKeys.MAINTENANCE_WRITE), (req, res, next) => {
  try {
    const input = createMaintenanceSchema.parse(req.body);
    const task = fleetRepository.createMaintenance({
      ...input,
      assignedUserId: req.auth!.userId,
    });
    fleetService.invalidateCache();
    res.status(201).json({ success: true, data: { task } });
  } catch (err) {
    next(err);
  }
});

fleetRouter.patch('/maintenance/:id', requirePermission(PermissionKeys.MAINTENANCE_WRITE), (req, res, next) => {
  try {
    const input = updateMaintenanceSchema.parse(req.body);
    const task = fleetRepository.updateMaintenance(String(req.params.id), input);
    if (!task) throw new NotFoundError('Maintenance task not found');
    fleetService.invalidateCache();
    res.json({ success: true, data: { task } });
  } catch (err) {
    next(err);
  }
});

// Notifications
fleetRouter.get('/notifications', requirePermission(PermissionKeys.FLEET_READ), (_req, res, next) => {
  try {
    const notifications = fleetRepository.listNotifications();
    res.json({ success: true, data: { notifications } });
  } catch (err) {
    next(err);
  }
});

fleetRouter.patch('/notifications/:id/read', requirePermission(PermissionKeys.FLEET_READ), (req, res, next) => {
  try {
    const ok = fleetRepository.markNotificationRead(String(req.params.id));
    if (!ok) throw new NotFoundError('Notification not found');
    fleetService.invalidateCache();
    res.json({ success: true, data: { read: true } });
  } catch (err) {
    next(err);
  }
});

fleetRouter.post('/notifications/read-all', requirePermission(PermissionKeys.FLEET_READ), (_req, res, next) => {
  try {
    fleetRepository.markAllNotificationsRead();
    fleetService.invalidateCache();
    res.json({ success: true, data: { readAll: true } });
  } catch (err) {
    next(err);
  }
});

// Reports
fleetRouter.get('/reports', requirePermission(PermissionKeys.FLEET_READ), (_req, res, next) => {
  try {
    const reports = fleetRepository.listReports();
    res.json({ success: true, data: { reports } });
  } catch (err) {
    next(err);
  }
});

fleetRouter.post('/reports', requirePermission(PermissionKeys.REPORTS_EXPORT), (req, res, next) => {
  try {
    const input = createReportSchema.parse(req.body);
    const report = fleetRepository.createReport({
      generatedByUserId: req.auth!.userId,
      ...input,
    });
    res.status(201).json({ success: true, data: { report } });
  } catch (err) {
    next(err);
  }
});

// Organization Settings
fleetRouter.get('/settings', requirePermission(PermissionKeys.FLEET_READ), (_req, res, next) => {
  try {
    const settings = fleetRepository.getOrganizationSettings();
    res.json({ success: true, data: { settings } });
  } catch (err) {
    next(err);
  }
});

fleetRouter.patch('/settings', requirePermission(PermissionKeys.SETTINGS_MANAGE), (req, res, next) => {
  try {
    const input = updateOrganizationSettingsSchema.parse(req.body);
    const settings = fleetService.updateOrganizationSettings(input, {
      userId: req.auth!.userId,
      email: req.auth!.email,
      ipAddress: req.ip || '127.0.0.1',
    });
    res.json({ success: true, data: { settings } });
  } catch (err) {
    next(err);
  }
});
