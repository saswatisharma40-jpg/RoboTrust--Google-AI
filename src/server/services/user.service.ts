import { authRepository } from '../repositories/auth.repository.ts';
import { userRepository } from '../repositories/user.repository.ts';
import { auditRepository } from '../repositories/audit.repository.ts';
import { hashPassword, verifyPassword } from '../utils/crypto.ts';
import {
  AuthError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from '../utils/errors.ts';
import type { RoleName, SessionDTO, UserDTO } from '../../types/auth.types.ts';

export const userService = {
  getProfile(userId: string): UserDTO {
    const user = authRepository.findUserById(userId);
    if (!user) throw new NotFoundError('User profile not found');
    return authRepository.toUserDTO(user);
  },

  updateProfile(userId: string, fullName: string, department: string, ipAddress: string): UserDTO {
    const updated = userRepository.updateProfile(userId, fullName, department);
    if (!updated) throw new NotFoundError('User profile not found');
    auditRepository.create({
      actorUserId: userId,
      actorEmail: updated.email,
      action: 'PROFILE_UPDATED',
      resourceType: 'USER',
      resourceId: userId,
      ipAddress,
      status: 'SUCCESS',
      details: `Updated name/department (${department})`,
    });
    return updated;
  },

  async changePassword(
    userId: string,
    currentSessionId: string,
    currentPassword: string,
    newPassword: string,
    ipAddress: string
  ): Promise<void> {
    const user = authRepository.findUserById(userId);
    if (!user) throw new NotFoundError('User not found');
    const valid = await verifyPassword(currentPassword, user.password_hash);
    if (!valid) {
      throw new AuthError('Current password is incorrect', 'INVALID_CREDENTIALS');
    }
    const newHash = await hashPassword(newPassword);
    userRepository.updatePassword(userId, newHash);
    authRepository.revokeAllUserSessions(userId, currentSessionId);

    auditRepository.create({
      actorUserId: userId,
      actorEmail: user.email,
      action: 'PASSWORD_CHANGED',
      resourceType: 'USER',
      resourceId: userId,
      ipAddress,
      status: 'SUCCESS',
      details: 'Password updated; other active sessions revoked',
    });
  },

  listSessions(userId: string, currentSessionId: string): SessionDTO[] {
    return authRepository.listUserSessions(userId, currentSessionId);
  },

  revokeSession(userId: string, sessionId: string, email: string, ipAddress: string): void {
    const revoked = authRepository.revokeSession(sessionId, userId);
    if (!revoked) throw new NotFoundError('Session not found');
    auditRepository.create({
      actorUserId: userId,
      actorEmail: email,
      action: 'SESSION_REVOKED',
      resourceType: 'SESSION',
      resourceId: sessionId,
      ipAddress,
      status: 'SUCCESS',
      details: 'User terminated an active session',
    });
  },

  listUsers(search?: string, roleFilter?: RoleName): UserDTO[] {
    return userRepository.listUsers(search, roleFilter);
  },

  listRoles() {
    return userRepository.listRoles();
  },

  async adminCreateUser(
    actor: { userId: string; email: string; role: RoleName },
    input: { fullName: string; email: string; department: string; role: RoleName; password: string },
    ipAddress: string
  ): Promise<UserDTO> {
    if (input.role === 'SUPER_ADMIN' && actor.role !== 'SUPER_ADMIN') {
      throw new ForbiddenError('Only a Super Admin can provision another Super Admin');
    }
    const existing = authRepository.findUserByEmail(input.email);
    if (existing) {
      throw new ConflictError('A user with this email already exists');
    }
    const passwordHash = await hashPassword(input.password);
    const created = authRepository.createUser({
      email: input.email,
      passwordHash,
      fullName: input.fullName,
      department: input.department,
      roleName: input.role,
      isEmailVerified: true,
    });

    auditRepository.create({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'ADMIN_USER_CREATED',
      resourceType: 'USER',
      resourceId: created.id,
      ipAddress,
      status: 'SUCCESS',
      details: `Provisioned ${created.email} with role ${input.role}`,
    });

    return authRepository.toUserDTO(created);
  },

  adminUpdateUser(
    actor: { userId: string; email: string; role: RoleName },
    targetUserId: string,
    updates: {
      fullName?: string;
      department?: string;
      role?: RoleName;
      isLocked?: boolean;
      isEmailVerified?: boolean;
    },
    ipAddress: string
  ): UserDTO {
    const target = authRepository.findUserById(targetUserId);
    if (!target) throw new NotFoundError('Target user not found');

    if (target.role_name === 'SUPER_ADMIN' && actor.role !== 'SUPER_ADMIN') {
      throw new ForbiddenError('Only a Super Admin can modify a Super Admin account');
    }
    if (updates.role === 'SUPER_ADMIN' && actor.role !== 'SUPER_ADMIN') {
      throw new ForbiddenError('Only a Super Admin can assign the Super Admin role');
    }
    if (target.id === actor.userId && updates.isLocked === true) {
      throw new ValidationError('You cannot lock your own active account');
    }
    if (
      target.role_name === 'SUPER_ADMIN' &&
      updates.role &&
      updates.role !== 'SUPER_ADMIN' &&
      userRepository.countSuperAdmins() <= 1
    ) {
      throw new ValidationError('Cannot demote the last remaining Super Admin');
    }

    const updated = userRepository.adminUpdateUser(targetUserId, {
      fullName: updates.fullName,
      department: updates.department,
      roleName: updates.role,
      isLocked: updates.isLocked,
      isEmailVerified: updates.isEmailVerified,
    });
    if (!updated) throw new NotFoundError('Target user not found');

    auditRepository.create({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      action: 'ADMIN_USER_UPDATED',
      resourceType: 'USER',
      resourceId: targetUserId,
      ipAddress,
      status: 'SUCCESS',
      details: `Updated ${target.email}: ${JSON.stringify(updates)}`,
    });

    return updated;
  },

  listAuditLogs(limit = 50, offset = 0, status?: string) {
    return auditRepository.listRecent(limit, offset, status);
  },
};
