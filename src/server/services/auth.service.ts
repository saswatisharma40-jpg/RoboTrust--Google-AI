import { randomUUID } from 'node:crypto';
import { env } from '../config/env.ts';
import { authRepository, type UserRecordRow } from '../repositories/auth.repository.ts';
import { auditRepository } from '../repositories/audit.repository.ts';
import {
  generateNumericCode,
  generateSecureToken,
  generateTotpSecret,
  hashPassword,
  sha256,
  signAccessToken,
  signMfaChallengeToken,
  signRefreshToken,
  verifyMfaChallengeToken,
  verifyPassword,
  verifyRefreshToken,
  verifyTotpCode,
} from '../utils/crypto.ts';
import {
  AccountLockedError,
  AuthError,
  ConflictError,
  NotFoundError,
  ValidationError,
} from '../utils/errors.ts';
import type {
  AuthResponse,
  BootstrapStatusResponse,
  MfaChallengeResponse,
  MfaSetupResponse,
  RoleName,
  UserDTO,
} from '../../types/auth.types.ts';

interface RequestMeta {
  ipAddress: string;
  userAgent: string;
}

function issueAuthSession(
  user: UserRecordRow,
  rememberMe: boolean,
  meta: RequestMeta
): { authResponse: AuthResponse; refreshToken: string; refreshTtlSeconds: number } {
  const sessionId = randomUUID();
  const refreshTtlSeconds = rememberMe ? env.refreshTokenRememberSeconds : env.refreshTokenStandardSeconds;
  const expiresAt = new Date(Date.now() + refreshTtlSeconds * 1000).toISOString();

  const refreshToken = signRefreshToken({ sub: user.id, sid: sessionId }, refreshTtlSeconds);
  authRepository.createSession({
    id: sessionId,
    userId: user.id,
    refreshTokenHash: sha256(refreshToken),
    userAgent: meta.userAgent,
    ipAddress: meta.ipAddress,
    rememberMe,
    expiresAt,
  });

  const permissions = authRepository.getPermissionsForRole(user.role_name);
  const accessToken = signAccessToken({
    sub: user.id,
    sid: sessionId,
    role: user.role_name,
    email: user.email,
  });

  return {
    authResponse: {
      user: authRepository.toUserDTO(user, permissions),
      accessToken,
      expiresInSeconds: env.accessTokenTtlSeconds,
    },
    refreshToken,
    refreshTtlSeconds,
  };
}

export const authService = {
  getBootstrapStatus(): BootstrapStatusResponse {
    const totalUsers = authRepository.countUsers();
    return {
      needsBootstrap: totalUsers === 0,
      totalUsers,
    };
  },

  async bootstrapSuperAdmin(
    input: { fullName: string; email: string; department: string; password: string },
    meta: RequestMeta
  ): Promise<{ authResponse: AuthResponse; refreshToken: string; refreshTtlSeconds: number }> {
    const passwordHash = await hashPassword(input.password);
    const created = authRepository.bootstrapFirstSuperAdmin({
      email: input.email,
      passwordHash,
      fullName: input.fullName,
      department: input.department,
    });

    if (!created) {
      throw new ConflictError('Workspace Super Admin has already been initialized');
    }

    authRepository.resetLoginFailuresAndMarkLogin(created.id);
    auditRepository.create({
      actorUserId: created.id,
      actorEmail: created.email,
      action: 'BOOTSTRAP_SUPER_ADMIN',
      resourceType: 'USER',
      resourceId: created.id,
      ipAddress: meta.ipAddress,
      status: 'SUCCESS',
      details: 'Initial Super Admin workspace owner created',
    });

    return issueAuthSession(created, true, meta);
  },

  async signup(
    input: { fullName: string; email: string; department: string; requestedRole: RoleName; password: string },
    meta: RequestMeta
  ): Promise<{ user: UserDTO; verificationCodePreview: string }> {
    if (authRepository.countUsers() === 0) {
      throw new ConflictError('Initialize the first Super Admin workspace owner before registering additional accounts');
    }

    const existing = authRepository.findUserByEmail(input.email);
    if (existing) {
      throw new ConflictError('An account with this email already exists');
    }

    // Enforce public signup role ceiling (OPERATOR or GUEST only)
    const safeRole: RoleName = input.requestedRole === 'GUEST' ? 'GUEST' : 'OPERATOR';
    const passwordHash = await hashPassword(input.password);

    const user = authRepository.createUser({
      email: input.email,
      passwordHash,
      fullName: input.fullName,
      department: input.department,
      roleName: safeRole,
      isEmailVerified: false,
    });

    const code = generateNumericCode(6);
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();
    authRepository.createEmailVerification(user.id, sha256(code), code, expiresAt);

    auditRepository.create({
      actorUserId: user.id,
      actorEmail: user.email,
      action: 'USER_SIGNUP',
      resourceType: 'USER',
      resourceId: user.id,
      ipAddress: meta.ipAddress,
      status: 'SUCCESS',
      details: `Registered with role ${safeRole}; email verification issued`,
    });

    return {
      user: authRepository.toUserDTO(user),
      verificationCodePreview: code,
    };
  },

  verifyEmail(input: { email: string; code: string }, meta: RequestMeta): { verified: boolean } {
    const user = authRepository.findUserByEmail(input.email);
    if (!user) {
      throw new ValidationError('Invalid email or verification code');
    }
    if (user.is_email_verified) {
      return { verified: true };
    }

    const consumed = authRepository.consumeEmailVerification(user.id, sha256(input.code));
    if (!consumed) {
      auditRepository.create({
        actorUserId: user.id,
        actorEmail: user.email,
        action: 'EMAIL_VERIFY_FAILED',
        resourceType: 'USER',
        resourceId: user.id,
        ipAddress: meta.ipAddress,
        status: 'FAILURE',
        details: 'Invalid or expired verification code',
      });
      throw new ValidationError('Invalid or expired 6-digit verification code');
    }

    auditRepository.create({
      actorUserId: user.id,
      actorEmail: user.email,
      action: 'EMAIL_VERIFIED',
      resourceType: 'USER',
      resourceId: user.id,
      ipAddress: meta.ipAddress,
      status: 'SUCCESS',
      details: 'Email verified via 6-digit code',
    });
    return { verified: true };
  },

  resendEmailVerification(email: string, meta: RequestMeta): { verificationCodePreview: string | null } {
    const user = authRepository.findUserByEmail(email);
    if (!user || user.is_email_verified) {
      return { verificationCodePreview: null };
    }
    const code = generateNumericCode(6);
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();
    authRepository.createEmailVerification(user.id, sha256(code), code, expiresAt);

    auditRepository.create({
      actorUserId: user.id,
      actorEmail: user.email,
      action: 'EMAIL_VERIFICATION_RESENT',
      resourceType: 'USER',
      resourceId: user.id,
      ipAddress: meta.ipAddress,
      status: 'SUCCESS',
      details: 'Issued new 6-digit email verification code',
    });

    return { verificationCodePreview: code };
  },

  async login(
    input: { email: string; password: string; rememberMe: boolean },
    meta: RequestMeta
  ): Promise<
    | { type: 'MFA_CHALLENGE'; challenge: MfaChallengeResponse }
    | { type: 'AUTHENTICATED'; authResponse: AuthResponse; refreshToken: string; refreshTtlSeconds: number }
  > {
    const user = authRepository.findUserByEmail(input.email);
    if (!user) {
      auditRepository.create({
        actorEmail: input.email,
        action: 'LOGIN_FAILED',
        resourceType: 'SESSION',
        ipAddress: meta.ipAddress,
        status: 'FAILURE',
        details: 'Unknown email address',
      });
      throw new AuthError('Invalid email or password', 'INVALID_CREDENTIALS');
    }

    if (user.is_locked) {
      const lockExpired = user.locked_until && new Date(user.locked_until).getTime() <= Date.now();
      if (!lockExpired) {
        auditRepository.create({
          actorUserId: user.id,
          actorEmail: user.email,
          action: 'LOGIN_BLOCKED_LOCKED',
          resourceType: 'SESSION',
          resourceId: user.id,
          ipAddress: meta.ipAddress,
          status: 'DENIED',
          details: 'Login attempt while account locked',
        });
        throw new AccountLockedError(
          user.locked_until
            ? `Account temporarily locked due to repeated failed attempts until ${new Date(user.locked_until).toLocaleTimeString()}`
            : 'Account is locked by an administrator',
          user.locked_until || 'ADMIN_LOCK'
        );
      }
    }

    const passwordValid = await verifyPassword(input.password, user.password_hash);
    if (!passwordValid) {
      const lockState = authRepository.recordFailedLogin(
        user.id,
        env.maxFailedLoginAttempts,
        env.accountLockMinutes
      );
      auditRepository.create({
        actorUserId: user.id,
        actorEmail: user.email,
        action: lockState.lockedUntil ? 'ACCOUNT_LOCKED_BRUTE_FORCE' : 'LOGIN_FAILED',
        resourceType: 'USER',
        resourceId: user.id,
        ipAddress: meta.ipAddress,
        status: 'FAILURE',
        details: `Failed attempt ${lockState.attempts}/${env.maxFailedLoginAttempts}`,
      });
      if (lockState.lockedUntil) {
        throw new AccountLockedError(
          `Too many failed attempts. Account locked for ${env.accountLockMinutes} minutes.`,
          lockState.lockedUntil
        );
      }
      throw new AuthError('Invalid email or password', 'INVALID_CREDENTIALS');
    }

    if (!user.is_email_verified) {
      throw new AuthError('Email address is not verified yet. Please verify your email code.', 'EMAIL_NOT_VERIFIED');
    }

    if (user.mfa_enabled && user.mfa_secret) {
      const challengeToken = signMfaChallengeToken({
        sub: user.id,
        rememberMe: input.rememberMe,
      });
      return {
        type: 'MFA_CHALLENGE',
        challenge: {
          mfaRequired: true,
          challengeToken,
          email: user.email,
        },
      };
    }

    authRepository.resetLoginFailuresAndMarkLogin(user.id);
    const updatedUser = authRepository.findUserById(user.id)!;
    const session = issueAuthSession(updatedUser, input.rememberMe, meta);

    auditRepository.create({
      actorUserId: user.id,
      actorEmail: user.email,
      action: 'LOGIN_SUCCESS',
      resourceType: 'SESSION',
      resourceId: updatedUser.id,
      ipAddress: meta.ipAddress,
      status: 'SUCCESS',
      details: `Authenticated (${input.rememberMe ? 'Remember Me' : 'Standard Session'})`,
    });

    return { type: 'AUTHENTICATED', ...session };
  },

  verifyMfaLogin(
    input: { challengeToken: string; code: string },
    meta: RequestMeta
  ): { authResponse: AuthResponse; refreshToken: string; refreshTtlSeconds: number } {
    let payload;
    try {
      payload = verifyMfaChallengeToken(input.challengeToken);
    } catch {
      throw new AuthError('MFA challenge expired. Please sign in again.', 'MFA_CHALLENGE_EXPIRED');
    }

    const user = authRepository.findUserById(payload.sub);
    if (!user || !user.mfa_enabled || !user.mfa_secret) {
      throw new AuthError('MFA is not configured for this user');
    }

    if (!verifyTotpCode(user.mfa_secret, input.code)) {
      auditRepository.create({
        actorUserId: user.id,
        actorEmail: user.email,
        action: 'MFA_LOGIN_FAILED',
        resourceType: 'SESSION',
        resourceId: user.id,
        ipAddress: meta.ipAddress,
        status: 'FAILURE',
        details: 'Invalid TOTP authenticator code',
      });
      throw new AuthError('Invalid 6-digit authenticator code', 'INVALID_MFA_CODE');
    }

    authRepository.resetLoginFailuresAndMarkLogin(user.id);
    const updatedUser = authRepository.findUserById(user.id)!;
    const session = issueAuthSession(updatedUser, payload.rememberMe, meta);

    auditRepository.create({
      actorUserId: user.id,
      actorEmail: user.email,
      action: 'MFA_LOGIN_SUCCESS',
      resourceType: 'SESSION',
      resourceId: user.id,
      ipAddress: meta.ipAddress,
      status: 'SUCCESS',
      details: 'Multi-factor authentication verified',
    });

    return session;
  },

  refreshSession(
    refreshToken: string,
    meta: RequestMeta
  ): { authResponse: AuthResponse; refreshToken: string; refreshTtlSeconds: number } {
    let payload;
    try {
      payload = verifyRefreshToken(refreshToken);
    } catch {
      throw new AuthError('Invalid or expired refresh token', 'REFRESH_INVALID');
    }

    const session = authRepository.findSessionById(payload.sid);
    if (
      !session ||
      session.is_revoked ||
      session.refresh_token_hash !== sha256(refreshToken) ||
      new Date(session.expires_at).getTime() <= Date.now()
    ) {
      throw new AuthError('Session revoked or expired', 'SESSION_REVOKED');
    }

    const user = authRepository.findUserById(payload.sub);
    if (!user || user.is_locked) {
      throw new AuthError('Account unavailable or locked');
    }

    const rememberMe = Boolean(session.remember_me);
    const refreshTtlSeconds = rememberMe ? env.refreshTokenRememberSeconds : env.refreshTokenStandardSeconds;
    const newExpiresAt = new Date(Date.now() + refreshTtlSeconds * 1000).toISOString();
    const newRefreshToken = signRefreshToken({ sub: user.id, sid: session.id }, refreshTtlSeconds);
    authRepository.rotateSessionToken(session.id, sha256(newRefreshToken), newExpiresAt);

    const permissions = authRepository.getPermissionsForRole(user.role_name);
    const accessToken = signAccessToken({
      sub: user.id,
      sid: session.id,
      role: user.role_name,
      email: user.email,
    });

    auditRepository.create({
      actorUserId: user.id,
      actorEmail: user.email,
      action: 'SESSION_REFRESH',
      resourceType: 'SESSION',
      resourceId: session.id,
      ipAddress: meta.ipAddress,
      status: 'SUCCESS',
      details: 'Rotated refresh token and renewed access JWT',
    });

    return {
      authResponse: {
        user: authRepository.toUserDTO(user, permissions),
        accessToken,
        expiresInSeconds: env.accessTokenTtlSeconds,
      },
      refreshToken: newRefreshToken,
      refreshTtlSeconds,
    };
  },

  logout(sessionId: string, userId: string, email: string, meta: RequestMeta): void {
    authRepository.revokeSession(sessionId, userId);
    auditRepository.create({
      actorUserId: userId,
      actorEmail: email,
      action: 'LOGOUT',
      resourceType: 'SESSION',
      resourceId: sessionId,
      ipAddress: meta.ipAddress,
      status: 'SUCCESS',
      details: 'User signed out and revoked session',
    });
  },

  forgotPassword(email: string, meta: RequestMeta): { resetTokenPreview: string | null } {
    const user = authRepository.findUserByEmail(email);
    if (!user) {
      // Do not enumerate account existence
      return { resetTokenPreview: null };
    }
    const rawToken = generateSecureToken(24);
    const expiresAt = new Date(Date.now() + 30 * 60 * 1000).toISOString();
    authRepository.createPasswordReset(user.id, sha256(rawToken), expiresAt);

    auditRepository.create({
      actorUserId: user.id,
      actorEmail: user.email,
      action: 'PASSWORD_RESET_REQUESTED',
      resourceType: 'USER',
      resourceId: user.id,
      ipAddress: meta.ipAddress,
      status: 'SUCCESS',
      details: 'Issued time-limited password reset token',
    });

    return { resetTokenPreview: rawToken };
  },

  async resetPassword(token: string, newPassword: string, meta: RequestMeta): Promise<void> {
    const passwordHash = await hashPassword(newPassword);
    const userId = authRepository.consumePasswordReset(sha256(token), passwordHash);
    if (!userId) {
      throw new ValidationError('Invalid or expired password reset token');
    }
    const user = authRepository.findUserById(userId);
    auditRepository.create({
      actorUserId: userId,
      actorEmail: user?.email || 'unknown',
      action: 'PASSWORD_RESET_COMPLETED',
      resourceType: 'USER',
      resourceId: userId,
      ipAddress: meta.ipAddress,
      status: 'SUCCESS',
      details: 'Password updated and all prior sessions revoked',
    });
  },

  beginMfaSetup(userId: string): MfaSetupResponse {
    const user = authRepository.findUserById(userId);
    if (!user) throw new NotFoundError('User not found');
    const secret = generateTotpSecret(20);
    authRepository.setPendingMfaSecret(userId, secret);
    const issuer = 'RoboTrust';
    const otpauthUri = `otpauth://totp/${encodeURIComponent(issuer)}:${encodeURIComponent(user.email)}?secret=${secret}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=6&period=30`;
    return {
      secret,
      otpauthUri,
      issuer,
      accountName: user.email,
    };
  },

  verifyMfaSetup(userId: string, code: string, meta: RequestMeta): UserDTO {
    const user = authRepository.findUserById(userId);
    if (!user || !user.mfa_secret) {
      throw new ValidationError('Start MFA setup before verifying a code');
    }
    if (!verifyTotpCode(user.mfa_secret, code)) {
      throw new ValidationError('Authenticator code did not match. Ensure device clock is synced.');
    }
    authRepository.enableMfa(userId);
    const updated = authRepository.findUserById(userId)!;

    auditRepository.create({
      actorUserId: userId,
      actorEmail: updated.email,
      action: 'MFA_ENABLED',
      resourceType: 'USER',
      resourceId: userId,
      ipAddress: meta.ipAddress,
      status: 'SUCCESS',
      details: 'TOTP multi-factor authentication activated',
    });

    return authRepository.toUserDTO(updated);
  },

  async disableMfa(userId: string, password: string, meta: RequestMeta): Promise<UserDTO> {
    const user = authRepository.findUserById(userId);
    if (!user) throw new NotFoundError('User not found');
    const valid = await verifyPassword(password, user.password_hash);
    if (!valid) {
      throw new AuthError('Current password is incorrect', 'INVALID_CREDENTIALS');
    }
    authRepository.disableMfa(userId);
    const updated = authRepository.findUserById(userId)!;

    auditRepository.create({
      actorUserId: userId,
      actorEmail: updated.email,
      action: 'MFA_DISABLED',
      resourceType: 'USER',
      resourceId: userId,
      ipAddress: meta.ipAddress,
      status: 'SUCCESS',
      details: 'TOTP multi-factor authentication disabled',
    });

    return authRepository.toUserDTO(updated);
  },
};
