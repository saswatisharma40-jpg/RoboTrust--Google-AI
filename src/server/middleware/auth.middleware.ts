import type { NextFunction, Request, Response } from 'express';
import { verifyAccessToken } from '../utils/crypto.ts';
import { authRepository } from '../repositories/auth.repository.ts';
import { auditRepository } from '../repositories/audit.repository.ts';
import { AuthError, ForbiddenError } from '../utils/errors.ts';
import type { PermissionKey, RoleName } from '../../types/auth.types.ts';

export interface AuthContext {
  userId: string;
  sessionId: string;
  email: string;
  role: RoleName;
  permissions: PermissionKey[];
}

declare global {
  namespace Express {
    interface Request {
      auth?: AuthContext;
    }
  }
}

export function requireAuth(req: Request, _res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return next(new AuthError('Missing or invalid Authorization header'));
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    return next(new AuthError('Access token is empty'));
  }

  try {
    const payload = verifyAccessToken(token);
    const session = authRepository.findSessionById(payload.sid);
    if (!session || session.is_revoked || new Date(session.expires_at).getTime() <= Date.now()) {
      return next(new AuthError('Session has expired or been revoked', 'SESSION_REVOKED'));
    }

    const user = authRepository.findUserById(payload.sub);
    if (!user) {
      return next(new AuthError('User account no longer exists'));
    }
    if (user.is_locked && (!user.locked_until || new Date(user.locked_until).getTime() > Date.now())) {
      return next(new AuthError('Account is locked by administrator or security policy', 'ACCOUNT_LOCKED'));
    }

    const permissions = authRepository.getPermissionsForRole(user.role_name);
    req.auth = {
      userId: user.id,
      sessionId: session.id,
      email: user.email,
      role: user.role_name,
      permissions,
    };

    authRepository.touchSession(session.id);
    return next();
  } catch {
    return next(new AuthError('Invalid or expired access token', 'TOKEN_INVALID'));
  }
}

export function requirePermission(permission: PermissionKey) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.auth) {
      return next(new AuthError('Authentication required'));
    }
    if (!req.auth.permissions.includes(permission)) {
      auditRepository.create({
        actorUserId: req.auth.userId,
        actorEmail: req.auth.email,
        action: 'PERMISSION_DENIED',
        resourceType: 'ENDPOINT',
        resourceId: `${req.method} ${req.originalUrl}`,
        ipAddress: req.ip || '127.0.0.1',
        status: 'DENIED',
        details: `Missing required permission: ${permission}`,
      });
      return next(new ForbiddenError(`Missing required permission: ${permission}`));
    }
    return next();
  };
}

export function requireRole(allowedRoles: RoleName[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.auth) {
      return next(new AuthError('Authentication required'));
    }
    if (!allowedRoles.includes(req.auth.role)) {
      auditRepository.create({
        actorUserId: req.auth.userId,
        actorEmail: req.auth.email,
        action: 'ROLE_DENIED',
        resourceType: 'ENDPOINT',
        resourceId: `${req.method} ${req.originalUrl}`,
        ipAddress: req.ip || '127.0.0.1',
        status: 'DENIED',
        details: `Role ${req.auth.role} not in allowed roles [${allowedRoles.join(', ')}]`,
      });
      return next(new ForbiddenError('Insufficient role privileges'));
    }
    return next();
  };
}
