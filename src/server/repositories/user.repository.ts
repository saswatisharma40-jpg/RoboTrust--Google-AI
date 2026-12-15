import { getDb } from '../config/database.ts';
import type { RoleName, UserDTO } from '../../types/auth.types.ts';
import { authRepository, type UserRecordRow } from './auth.repository.ts';

export const userRepository = {
  listUsers(search = '', roleFilter?: RoleName): UserDTO[] {
    const db = getDb();
    const conditions: string[] = [];
    const params: unknown[] = [];

    if (search.trim()) {
      conditions.push(`(u.full_name LIKE ? OR u.email LIKE ? OR u.department LIKE ?)`);
      const pattern = `%${search.trim()}%`;
      params.push(pattern, pattern, pattern);
    }

    if (roleFilter) {
      conditions.push(`r.name = ?`);
      params.push(roleFilter);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const rows = db
      .prepare(
        `SELECT u.*, r.name AS role_name
         FROM users u
         INNER JOIN roles r ON r.id = u.role_id
         ${whereClause}
         ORDER BY u.created_at DESC`
      )
      .all(...params) as UserRecordRow[];

    return rows.map((row) => authRepository.toUserDTO(row));
  },

  listRoles(): Array<{ id: string; name: RoleName; displayName: string; description: string; permissionCount: number }> {
    const db = getDb();
    return db
      .prepare(
        `SELECT r.id, r.name, r.display_name AS displayName, r.description, COUNT(rp.permission_id) AS permissionCount
         FROM roles r
         LEFT JOIN role_permissions rp ON rp.role_id = r.id
         GROUP BY r.id
         ORDER BY permissionCount DESC`
      )
      .all() as Array<{ id: string; name: RoleName; displayName: string; description: string; permissionCount: number }>;
  },

  updateProfile(userId: string, fullName: string, department: string): UserDTO | null {
    const db = getDb();
    db.prepare(
      `UPDATE users SET full_name = ?, department = ?, updated_at = datetime('now') WHERE id = ?`
    ).run(fullName, department, userId);
    const updated = authRepository.findUserById(userId);
    return updated ? authRepository.toUserDTO(updated) : null;
  },

  updatePassword(userId: string, passwordHash: string): void {
    const db = getDb();
    db.prepare(`UPDATE users SET password_hash = ?, updated_at = datetime('now') WHERE id = ?`).run(passwordHash, userId);
  },

  adminUpdateUser(
    userId: string,
    updates: {
      fullName?: string;
      department?: string;
      roleName?: RoleName;
      isLocked?: boolean;
      isEmailVerified?: boolean;
    }
  ): UserDTO | null {
    const db = getDb();
    const sets: string[] = [];
    const params: unknown[] = [];

    if (updates.fullName !== undefined) {
      sets.push('full_name = ?');
      params.push(updates.fullName);
    }
    if (updates.department !== undefined) {
      sets.push('department = ?');
      params.push(updates.department);
    }
    if (updates.roleName !== undefined) {
      const roleId = authRepository.getRoleIdByName(updates.roleName);
      if (roleId) {
        sets.push('role_id = ?');
        params.push(roleId);
      }
    }
    if (updates.isLocked !== undefined) {
      sets.push('is_locked = ?');
      params.push(updates.isLocked ? 1 : 0);
      if (!updates.isLocked) {
        sets.push('locked_until = NULL');
        sets.push('failed_login_attempts = 0');
      }
    }
    if (updates.isEmailVerified !== undefined) {
      sets.push('is_email_verified = ?');
      params.push(updates.isEmailVerified ? 1 : 0);
    }

    if (sets.length === 0) {
      const existing = authRepository.findUserById(userId);
      return existing ? authRepository.toUserDTO(existing) : null;
    }

    sets.push(`updated_at = datetime('now')`);
    params.push(userId);

    db.prepare(`UPDATE users SET ${sets.join(', ')} WHERE id = ?`).run(...params);

    if (updates.isLocked) {
      authRepository.revokeAllUserSessions(userId);
    }

    const updated = authRepository.findUserById(userId);
    return updated ? authRepository.toUserDTO(updated) : null;
  },

  countSuperAdmins(): number {
    const db = getDb();
    const row = db
      .prepare(
        `SELECT COUNT(*) AS cnt
         FROM users u
         INNER JOIN roles r ON r.id = u.role_id
         WHERE r.name = 'SUPER_ADMIN'`
      )
      .get() as { cnt: number };
    return row.cnt;
  },
};
