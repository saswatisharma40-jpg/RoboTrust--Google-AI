export type RobotStatus = 'HEALTHY' | 'WARNING' | 'FAULTY' | 'CRITICAL' | 'OFFLINE' | 'MAINTENANCE';
export type RiskLevel = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

export interface Robot {
  id: string;
  serialCode: string;
  name: string;
  model: string;
  manufacturer: string;
  department: string;
  zone: string;
  status: RobotStatus;
  healthScore: number;
  batteryLevel: number;
  runtimeHours: number;
  firmwareVersion: string;
  installedAt: string;
  lastHeartbeatAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface SensorTelemetry {
  id: string;
  robotId: string;
  batteryPct: number;
  motorTempC: number;
  cpuUsagePct: number;
  ramUsagePct: number;
  vibrationMmS: number;
  motorLoadPct: number;
  voltageV: number;
  currentA: number;
  humidityPct: number;
  networkLatencyMs: number;
  signalStrengthDbm: number;
  runtimeHours: number;
  sensorHealthPct: number;
  recordedAt: string;
}

export interface PredictionRecord {
  id: string;
  robotId: string;
  robotName?: string;
  serialCode?: string;
  healthScore: number;
  remainingUsefulLifeDays: number;
  batteryDegradationPct: number;
  failureProbabilityPct: number;
  confidencePct: number;
  riskLevel: RiskLevel;
  anomalyDetected: boolean;
  rootCause: string;
  summary: string;
  recommendedAction: string;
  maintenanceSuggestions: string[];
  createdAt: string;
}

export interface FaultRecord {
  id: string;
  robotId: string;
  robotName?: string;
  serialCode?: string;
  severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  code: string;
  subsystem: string;
  description: string;
  status: 'OPEN' | 'ACKNOWLEDGED' | 'RESOLVED';
  detectedAt: string;
  resolvedAt: string | null;
}

export interface MaintenanceTask {
  id: string;
  robotId: string;
  robotName?: string;
  serialCode?: string;
  assignedUserId: string | null;
  title: string;
  maintenanceType: 'PREVENTIVE' | 'PREDICTIVE' | 'CORRECTIVE' | 'CALIBRATION';
  priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
  status: 'SCHEDULED' | 'IN_PROGRESS' | 'COMPLETED' | 'OVERDUE';
  scheduledDate: string;
  completedAt: string | null;
  notes: string;
  createdAt: string;
}

export interface NotificationItem {
  id: string;
  robotId: string | null;
  robotName?: string | null;
  channel: 'IN_APP' | 'EMAIL' | 'PUSH';
  severity: 'INFO' | 'WARNING' | 'CRITICAL';
  title: string;
  message: string;
  isRead: boolean;
  resolved?: boolean;
  createdAt: string;
}

export interface ReportRecord {
  id: string;
  generatedByUserId: string;
  generatedByName?: string;
  reportType: 'ROBOT' | 'MAINTENANCE' | 'FAULT' | 'ANALYTICS';
  format: 'PDF' | 'EXCEL' | 'CSV';
  title: string;
  rowCount: number;
  createdAt: string;
}

export interface FleetSummaryKPIs {
  totalRobots: number;
  healthyRobots: number;
  faultyRobots: number;
  criticalRobots: number;
  offlineRobots: number;
  maintenanceRobots: number;
  todaysAlerts: number;
  unreadNotifications: number;
  avgBattery: number;
  fleetHealthPct: number;
  maintenanceDue: number;
  predictionAccuracyPct: number;
}

export interface TimeSeriesPoint {
  label: string;
  value: number;
  secondaryValue?: number;
}

export interface CategorySlice {
  label: string;
  value: number;
  color: string;
}

export interface DepartmentComparisonPoint {
  department: string;
  healthScore: number;
  batteryAvg: number;
  robotCount: number;
}

export interface FleetAnalyticsBundle {
  kpis: FleetSummaryKPIs;
  batteryTrend: TimeSeriesPoint[];
  healthTrend: TimeSeriesPoint[];
  faultDistribution: CategorySlice[];
  robotStatusBreakdown: CategorySlice[];
  departmentComparison: DepartmentComparisonPoint[];
  maintenanceTimeline: MaintenanceTask[];
  predictionAccuracyTrend: TimeSeriesPoint[];
  sensorActivity: TimeSeriesPoint[];
  recentActivity: Array<{
    id: string;
    title: string;
    category: 'ALERT' | 'MAINTENANCE' | 'PREDICTION' | 'AUDIT';
    timestamp: string;
    detail: string;
  }>;
}

export interface RobotDetailBundle {
  robot: Robot;
  latestSensor: SensorTelemetry | null;
  sensorHistory: SensorTelemetry[];
  predictions: PredictionRecord[];
  faults: FaultRecord[];
  maintenance: MaintenanceTask[];
}

export interface OrganizationSettings {
  organizationName: string;
  defaultTimezone: string;
  language: string;
  mfaEnforcement: 'optional' | 'required';
  sessionTimeoutMinutes: string;
  passwordMinLength: string;
  alertEmailEnabled: boolean;
  alertPushEnabled: boolean;
}

export interface GlobalSearchResults {
  robots: Robot[];
  faults: FaultRecord[];
  maintenance: MaintenanceTask[];
}
