import { Router } from 'express';
import { requireAuth, requirePermission } from '../../middleware/auth.middleware.ts';
import { userService } from '../../services/user.service.ts';
import {
  adminCreateUserSchema,
  adminUpdateUserSchema,
  changePasswordSchema,
  updateProfileSchema,
} from '../../validation/auth.validation.ts';
import { PermissionKeys, type RoleName } from '../../../types/auth.types.ts';

export const usersRouter = Router();

usersRouter.use(requireAuth);

usersRouter.get('/me', (req, res, next) => {
  try {
    const user = userService.getProfile(req.auth!.userId);
    res.json({ success: true, data: { user } });
  } catch (err) {
    next(err);
  }
});

usersRouter.patch('/me', (req, res, next) => {
  try {
    const input = updateProfileSchema.parse(req.body);
    const user = userService.updateProfile(
      req.auth!.userId,
      input.fullName,
      input.department,
      req.ip || '127.0.0.1'
    );
    res.json({ success: true, data: { user } });
  } catch (err) {
    next(err);
  }
});

usersRouter.post('/me/password', async (req, res, next) => {
  try {
    const input = changePasswordSchema.parse(req.body);
    await userService.changePassword(
      req.auth!.userId,
      req.auth!.sessionId,
      input.currentPassword,
      input.newPassword,
      req.ip || '127.0.0.1'
    );
    res.json({ success: true, data: { updated: true } });
  } catch (err) {
    next(err);
  }
});

usersRouter.get('/me/sessions', (req, res, next) => {
  try {
    const sessions = userService.listSessions(req.auth!.userId, req.auth!.sessionId);
    res.json({ success: true, data: { sessions } });
  } catch (err) {
    next(err);
  }
});

usersRouter.delete('/me/sessions/:sessionId', (req, res, next) => {
  try {
    userService.revokeSession(
      req.auth!.userId,
      String(req.params.sessionId),
      req.auth!.email,
      req.ip || '127.0.0.1'
    );
    res.json({ success: true, data: { revoked: true } });
  } catch (err) {
    next(err);
  }
});

usersRouter.get('/roles', requirePermission(PermissionKeys.USERS_READ), (_req, res, next) => {
  try {
    const roles = userService.listRoles();
    res.json({ success: true, data: { roles } });
  } catch (err) {
    next(err);
  }
});

usersRouter.get('/audit-logs', requirePermission(PermissionKeys.AUDIT_READ), (req, res, next) => {
  try {
    const limit = Math.min(Math.max(Number(req.query.limit || 50), 1), 200);
    const offset = Math.max(Number(req.query.offset || 0), 0);
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    const result = userService.listAuditLogs(limit, offset, status);
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});

usersRouter.get('/', requirePermission(PermissionKeys.USERS_READ), (req, res, next) => {
  try {
    const search = typeof req.query.search === 'string' ? req.query.search : '';
    const role = typeof req.query.role === 'string' && req.query.role ? (req.query.role as RoleName) : undefined;
    const users = userService.listUsers(search, role);
    res.json({ success: true, data: { users } });
  } catch (err) {
    next(err);
  }
});

usersRouter.post('/', requirePermission(PermissionKeys.USERS_MANAGE), async (req, res, next) => {
  try {
    const input = adminCreateUserSchema.parse(req.body);
    const user = await userService.adminCreateUser(
      { userId: req.auth!.userId, email: req.auth!.email, role: req.auth!.role },
      input,
      req.ip || '127.0.0.1'
    );
    res.status(201).json({ success: true, data: { user } });
  } catch (err) {
    next(err);
  }
});

usersRouter.patch('/:userId', requirePermission(PermissionKeys.USERS_MANAGE), (req, res, next) => {
  try {
    const input = adminUpdateUserSchema.parse(req.body);
    const user = userService.adminUpdateUser(
      { userId: req.auth!.userId, email: req.auth!.email, role: req.auth!.role },
      String(req.params.userId),
      input,
      req.ip || '127.0.0.1'
    );
    res.json({ success: true, data: { user } });
  } catch (err) {
    next(err);
  }
});
