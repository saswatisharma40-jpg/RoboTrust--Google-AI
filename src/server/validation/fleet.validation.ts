import { z } from 'zod';

const robotStatuses = ['HEALTHY', 'WARNING', 'FAULTY', 'CRITICAL', 'OFFLINE', 'MAINTENANCE'] as const;

export const createRobotSchema = z.object({
  serialCode: z.string().trim().min(3).max(40),
  name: z.string().trim().min(2).max(80),
  model: z.string().trim().min(2).max(80),
  manufacturer: z.string().trim().min(2).max(80),
  department: z.string().trim().min(2).max(80),
  zone: z.string().trim().min(1).max(60),
  status: z.enum(robotStatuses).default('HEALTHY'),
  healthScore: z.number().min(0).max(100).default(95),
  batteryLevel: z.number().min(0).max(100).default(90),
  runtimeHours: z.number().min(0).max(500000).default(0),
  firmwareVersion: z.string().trim().min(1).max(32).default('v4.8.2'),
  installedAt: z.string().trim().min(4).max(30).default(() => new Date().toISOString().slice(0, 10)),
});

export const updateRobotSchema = createRobotSchema.partial();

export const bulkImportRobotsSchema = z.object({
  robots: z.array(createRobotSchema).min(1).max(100),
});

export const bulkDeleteRobotsSchema = z.object({
  ids: z.array(z.string().trim().min(1)).min(1).max(100),
});

export const sampleTelemetrySchema = z.object({
  batteryPct: z.number().min(0).max(100).optional(),
  motorTempC: z.number().min(0).max(180).optional(),
  vibrationMmS: z.number().min(0).max(50).optional(),
  motorLoadPct: z.number().min(0).max(100).optional(),
});

export const runPredictionSchema = z.object({
  robotId: z.string().trim().min(1),
});

export const createMaintenanceSchema = z.object({
  robotId: z.string().trim().min(1),
  title: z.string().trim().min(3).max(120),
  maintenanceType: z.enum(['PREVENTIVE', 'PREDICTIVE', 'CORRECTIVE', 'CALIBRATION']),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT']),
  scheduledDate: z.string().trim().min(4).max(30),
  notes: z.string().trim().max(500).default(''),
});

export const updateMaintenanceSchema = z.object({
  status: z.enum(['SCHEDULED', 'IN_PROGRESS', 'COMPLETED', 'OVERDUE']).optional(),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT']).optional(),
  notes: z.string().trim().max(500).optional(),
});

export const updateFaultSchema = z.object({
  status: z.enum(['OPEN', 'ACKNOWLEDGED', 'RESOLVED']),
});

export const createReportSchema = z.object({
  reportType: z.enum(['ROBOT', 'MAINTENANCE', 'FAULT', 'ANALYTICS']),
  format: z.enum(['PDF', 'EXCEL', 'CSV']),
  title: z.string().trim().min(3).max(120),
  rowCount: z.number().int().min(0).max(100000).default(0),
});

export const updateOrganizationSettingsSchema = z.object({
  organizationName: z.string().trim().min(2).max(120).optional(),
  defaultTimezone: z.string().trim().min(2).max(60).optional(),
  language: z.string().trim().min(2).max(20).optional(),
  mfaEnforcement: z.enum(['optional', 'required']).optional(),
  sessionTimeoutMinutes: z.string().regex(/^\d+$/).optional(),
  passwordMinLength: z.string().regex(/^\d+$/).optional(),
  alertEmailEnabled: z.boolean().optional(),
  alertPushEnabled: z.boolean().optional(),
});
