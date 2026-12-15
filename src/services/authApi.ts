import { apiRequest } from './apiClient';
import type {
  AuditLogDTO,
  AuthResponse,
  BootstrapStatusResponse,
  MfaChallengeResponse,
  MfaSetupResponse,
  RoleName,
  SessionDTO,
  UserDTO,
} from '../types/auth.types';

export const authApi = {
  getBootstrapStatus() {
    return apiRequest<BootstrapStatusResponse>('/api/v1/auth/bootstrap-status', { skipAuth: true });
  },

  bootstrapSuperAdmin(payload: {
    fullName: string;
    email: string;
    department: string;
    password: string;
  }) {
    return apiRequest<AuthResponse>('/api/v1/auth/bootstrap', {
      method: 'POST',
      body: payload,
      skipAuth: true,
    });
  },

  signup(payload: {
    fullName: string;
    email: string;
    department: string;
    requestedRole: 'OPERATOR' | 'GUEST';
    password: string;
  }) {
    return apiRequest<{ user: UserDTO; verificationCodePreview: string }>('/api/v1/auth/signup', {
      method: 'POST',
      body: payload,
      skipAuth: true,
    });
  },

  verifyEmail(payload: { email: string; code: string }) {
    return apiRequest<{ verified: boolean }>('/api/v1/auth/verify-email', {
      method: 'POST',
      body: payload,
      skipAuth: true,
    });
  },

  resendVerification(email: string) {
    return apiRequest<{ verificationCodePreview: string | null }>('/api/v1/auth/resend-verification', {
      method: 'POST',
      body: { email },
      skipAuth: true,
    });
  },

  login(payload: { email: string; password: string; rememberMe: boolean }) {
    return apiRequest<AuthResponse | MfaChallengeResponse>('/api/v1/auth/login', {
      method: 'POST',
      body: payload,
      skipAuth: true,
    });
  },

  verifyMfaLogin(payload: { challengeToken: string; code: string }) {
    return apiRequest<AuthResponse>('/api/v1/auth/login/mfa', {
      method: 'POST',
      body: payload,
      skipAuth: true,
    });
  },

  refresh() {
    return apiRequest<AuthResponse>('/api/v1/auth/refresh', {
      method: 'POST',
      skipAuth: true,
      retryOn401: false,
    });
  },

  logout() {
    return apiRequest<{ loggedOut: boolean }>('/api/v1/auth/logout', {
      method: 'POST',
    });
  },

  forgotPassword(email: string) {
    return apiRequest<{ resetTokenPreview: string | null }>('/api/v1/auth/forgot-password', {
      method: 'POST',
      body: { email },
      skipAuth: true,
    });
  },

  resetPassword(payload: { token: string; newPassword: string }) {
    return apiRequest<{ reset: boolean }>('/api/v1/auth/reset-password', {
      method: 'POST',
      body: payload,
      skipAuth: true,
    });
  },

  beginMfaSetup() {
    return apiRequest<MfaSetupResponse>('/api/v1/auth/mfa/setup', { method: 'POST' });
  },

  verifyMfaSetup(code: string) {
    return apiRequest<{ user: UserDTO }>('/api/v1/auth/mfa/verify', {
      method: 'POST',
      body: { code },
    });
  },

  disableMfa(password: string) {
    return apiRequest<{ user: UserDTO }>('/api/v1/auth/mfa/disable', {
      method: 'POST',
      body: { password },
    });
  },

  getProfile() {
    return apiRequest<{ user: UserDTO }>('/api/v1/users/me');
  },

  updateProfile(payload: { fullName: string; department: string }) {
    return apiRequest<{ user: UserDTO }>('/api/v1/users/me', {
      method: 'PATCH',
      body: payload,
    });
  },

  changePassword(payload: { currentPassword: string; newPassword: string }) {
    return apiRequest<{ updated: boolean }>('/api/v1/users/me/password', {
      method: 'POST',
      body: payload,
    });
  },

  listSessions() {
    return apiRequest<{ sessions: SessionDTO[] }>('/api/v1/users/me/sessions');
  },

  revokeSession(sessionId: string) {
    return apiRequest<{ revoked: boolean }>(`/api/v1/users/me/sessions/${encodeURIComponent(sessionId)}`, {
      method: 'DELETE',
    });
  },

  listUsers(search = '', role?: RoleName) {
    const params = new URLSearchParams();
    if (search) params.set('search', search);
    if (role) params.set('role', role);
    const qs = params.toString();
    return apiRequest<{ users: UserDTO[] }>(`/api/v1/users${qs ? `?${qs}` : ''}`);
  },

  listRoles() {
    return apiRequest<{
      roles: Array<{ id: string; name: RoleName; displayName: string; description: string; permissionCount: number }>;
    }>('/api/v1/users/roles');
  },

  adminCreateUser(payload: {
    fullName: string;
    email: string;
    department: string;
    role: RoleName;
    password: string;
  }) {
    return apiRequest<{ user: UserDTO }>('/api/v1/users', {
      method: 'POST',
      body: payload,
    });
  },

  adminUpdateUser(
    userId: string,
    payload: {
      fullName?: string;
      department?: string;
      role?: RoleName;
      isLocked?: boolean;
      isEmailVerified?: boolean;
    }
  ) {
    return apiRequest<{ user: UserDTO }>(`/api/v1/users/${encodeURIComponent(userId)}`, {
      method: 'PATCH',
      body: payload,
    });
  },

  listAuditLogs(limit = 50, offset = 0, status?: string) {
    const params = new URLSearchParams({ limit: String(limit), offset: String(offset) });
    if (status) params.set('status', status);
    return apiRequest<{ logs: AuditLogDTO[]; total: number }>(`/api/v1/users/audit-logs?${params.toString()}`);
  },
};
