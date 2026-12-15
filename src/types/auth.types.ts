export const RoleNames = {
  SUPER_ADMIN: 'SUPER_ADMIN',
  ADMIN: 'ADMIN',
  MAINTENANCE_ENGINEER: 'MAINTENANCE_ENGINEER',
  OPERATOR: 'OPERATOR',
  MANAGER: 'MANAGER',
  GUEST: 'GUEST',
} as const;

export type RoleName = (typeof RoleNames)[keyof typeof RoleNames];

export const ROLE_LABELS: Record<RoleName, string> = {
  SUPER_ADMIN: 'Super Admin',
  ADMIN: 'Admin',
  MAINTENANCE_ENGINEER: 'Maintenance Engineer',
  OPERATOR: 'Operator',
  MANAGER: 'Manager',
  GUEST: 'Guest (Read Only)',
};

export const PermissionKeys = {
  FLEET_READ: 'fleet:read',
  FLEET_WRITE: 'fleet:write',
  FLEET_DELETE: 'fleet:delete',
  SENSORS_READ: 'sensors:read',
  PREDICTIONS_RUN: 'predictions:run',
  MAINTENANCE_WRITE: 'maintenance:write',
  ALERTS_MANAGE: 'alerts:manage',
  REPORTS_EXPORT: 'reports:export',
  USERS_READ: 'users:read',
  USERS_MANAGE: 'users:manage',
  ROLES_MANAGE: 'roles:manage',
  SETTINGS_MANAGE: 'settings:manage',
  AUDIT_READ: 'audit:read',
} as const;

export type PermissionKey = (typeof PermissionKeys)[keyof typeof PermissionKeys];

export interface UserDTO {
  id: string;
  email: string;
  fullName: string;
  department: string;
  role: RoleName;
  roleLabel: string;
  permissions: PermissionKey[];
  isEmailVerified: boolean;
  mfaEnabled: boolean;
  isLocked: boolean;
  lockedUntil: string | null;
  failedLoginAttempts: number;
  lastLoginAt: string | null;
  avatarUrl: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SessionDTO {
  id: string;
  userId: string;
  userAgent: string;
  ipAddress: string;
  rememberMe: boolean;
  expiresAt: string;
  createdAt: string;
  lastActiveAt: string;
  isCurrent: boolean;
}

export interface AuditLogDTO {
  id: string;
  actorUserId: string | null;
  actorEmail: string;
  action: string;
  resourceType: string;
  resourceId: string | null;
  ipAddress: string;
  status: 'SUCCESS' | 'FAILURE' | 'DENIED';
  details: string;
  createdAt: string;
}

export interface AuthResponse {
  user: UserDTO;
  accessToken: string;
  expiresInSeconds: number;
  mfaRequired?: false;
}

export interface MfaChallengeResponse {
  mfaRequired: true;
  challengeToken: string;
  email: string;
}

export interface MfaSetupResponse {
  secret: string;
  otpauthUri: string;
  issuer: string;
  accountName: string;
}

export interface BootstrapStatusResponse {
  needsBootstrap: boolean;
  totalUsers: number;
}
