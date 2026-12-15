import { apiRequest } from './apiClient';
import type {
  FaultRecord,
  FleetAnalyticsBundle,
  GlobalSearchResults,
  MaintenanceTask,
  NotificationItem,
  OrganizationSettings,
  PredictionRecord,
  ReportRecord,
  Robot,
  RobotDetailBundle,
  SensorTelemetry,
} from '../types/fleet.types';

export const fleetApi = {
  getDashboard() {
    return apiRequest<FleetAnalyticsBundle>('/api/v1/fleet/dashboard');
  },

  globalSearch(query: string) {
    return apiRequest<GlobalSearchResults>(`/api/v1/fleet/search?q=${encodeURIComponent(query)}`);
  },

  listRobots(params: {
    search?: string;
    department?: string;
    status?: string;
    manufacturer?: string;
    minHealth?: string;
    sortBy?: string;
    sortDir?: 'asc' | 'desc';
    page?: number;
    pageSize?: number;
  }) {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== '') qs.set(k, String(v));
    });
    return apiRequest<{ robots: Robot[]; total: number }>(`/api/v1/fleet/robots?${qs.toString()}`);
  },

  getRobotDetail(id: string) {
    return apiRequest<RobotDetailBundle>(`/api/v1/fleet/robots/${encodeURIComponent(id)}`);
  },

  createRobot(payload: Partial<Robot>) {
    return apiRequest<{ robot: Robot }>('/api/v1/fleet/robots', {
      method: 'POST',
      body: payload,
    });
  },

  updateRobot(id: string, payload: Partial<Robot>) {
    return apiRequest<{ robot: Robot }>(`/api/v1/fleet/robots/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: payload,
    });
  },

  deleteRobot(id: string) {
    return apiRequest<{ deleted: boolean }>(`/api/v1/fleet/robots/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  bulkImportRobots(robots: Array<Partial<Robot>>) {
    return apiRequest<{ imported: number; skipped: number }>('/api/v1/fleet/robots/bulk-import', {
      method: 'POST',
      body: { robots },
    });
  },

  bulkDeleteRobots(ids: string[]) {
    return apiRequest<{ deleted: number }>('/api/v1/fleet/robots/bulk-delete', {
      method: 'POST',
      body: { ids },
    });
  },

  sampleTelemetry(robotId: string, overrides?: { batteryPct?: number; motorTempC?: number; vibrationMmS?: number; motorLoadPct?: number }) {
    return apiRequest<{ sample: SensorTelemetry }>(`/api/v1/fleet/robots/${encodeURIComponent(robotId)}/sensors/sample`, {
      method: 'POST',
      body: overrides || {},
    });
  },

  listPredictions(robotId?: string) {
    const qs = robotId ? `?robotId=${encodeURIComponent(robotId)}` : '';
    return apiRequest<{ predictions: PredictionRecord[] }>(`/api/v1/fleet/predictions${qs}`);
  },

  runAiDiagnostic(robotId: string) {
    return apiRequest<{ prediction: PredictionRecord }>('/api/v1/fleet/predictions/analyze', {
      method: 'POST',
      body: { robotId },
    });
  },

  listFaults(robotId?: string, status?: string) {
    const qs = new URLSearchParams();
    if (robotId) qs.set('robotId', robotId);
    if (status) qs.set('status', status);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<{ faults: FaultRecord[] }>(`/api/v1/fleet/faults${suffix}`);
  },

  updateFaultStatus(id: string, status: 'OPEN' | 'ACKNOWLEDGED' | 'RESOLVED') {
    return apiRequest<{ fault: FaultRecord }>(`/api/v1/fleet/faults/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: { status },
    });
  },

  listMaintenance(robotId?: string) {
    const qs = robotId ? `?robotId=${encodeURIComponent(robotId)}` : '';
    return apiRequest<{ tasks: MaintenanceTask[] }>(`/api/v1/fleet/maintenance${qs}`);
  },

  createMaintenance(payload: {
    robotId: string;
    title: string;
    maintenanceType: 'PREVENTIVE' | 'PREDICTIVE' | 'CORRECTIVE' | 'CALIBRATION';
    priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
    scheduledDate: string;
    notes: string;
  }) {
    return apiRequest<{ task: MaintenanceTask }>('/api/v1/fleet/maintenance', {
      method: 'POST',
      body: payload,
    });
  },

  updateMaintenance(
    id: string,
    payload: {
      status?: 'SCHEDULED' | 'IN_PROGRESS' | 'COMPLETED' | 'OVERDUE';
      priority?: 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
      notes?: string;
    }
  ) {
    return apiRequest<{ task: MaintenanceTask }>(`/api/v1/fleet/maintenance/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: payload,
    });
  },

  listNotifications() {
    return apiRequest<{ notifications: NotificationItem[] }>('/api/v1/fleet/notifications');
  },

  markNotificationRead(id: string) {
    return apiRequest<{ read: boolean }>(`/api/v1/fleet/notifications/${encodeURIComponent(id)}/read`, {
      method: 'PATCH',
    });
  },

  markAllNotificationsRead() {
    return apiRequest<{ readAll: boolean }>('/api/v1/fleet/notifications/read-all', {
      method: 'POST',
    });
  },

  listReports() {
    return apiRequest<{ reports: ReportRecord[] }>('/api/v1/fleet/reports');
  },

  createReportRecord(payload: {
    reportType: 'ROBOT' | 'MAINTENANCE' | 'FAULT' | 'ANALYTICS';
    format: 'PDF' | 'EXCEL' | 'CSV';
    title: string;
    rowCount: number;
  }) {
    return apiRequest<{ report: ReportRecord }>('/api/v1/fleet/reports', {
      method: 'POST',
      body: payload,
    });
  },

  getSettings() {
    return apiRequest<{ settings: OrganizationSettings }>('/api/v1/fleet/settings');
  },

  updateSettings(payload: Partial<OrganizationSettings>) {
    return apiRequest<{ settings: OrganizationSettings }>('/api/v1/fleet/settings', {
      method: 'PATCH',
      body: payload,
    });
  },
};
