import { randomUUID } from 'node:crypto';
import { getDb } from '../config/database.ts';
import type { PermissionKey, RoleName, SessionDTO, UserDTO } from '../../types/auth.types.ts';
import { ROLE_LABELS } from '../../types/auth.types.ts';

export interface UserRecordRow {
  id: string;
  email: string;
  password_hash: string;
  full_name: string;
  department: string;
  role_id: string;
  role_name: RoleName;
  is_email_verified: number;
  mfa_enabled: number;
  mfa_secret: string | null;
  is_locked: number;
  locked_until: string | null;
  failed_login_attempts: number;
  last_login_at: string | null;
  avatar_url: string | null;
  created_at: string;
  updated_at: string;
}

export interface SessionRecordRow {
  id: string;
  user_id: string;
  refresh_token_hash: string;
  user_agent: string;
  ip_address: string;
  remember_me: number;
  is_revoked: number;
  expires_at: string;
  last_active_at: string;
  created_at: string;
}

export const authRepository = {
  countUsers(): number {
    const db = getDb();
    const row = db.prepare(`SELECT COUNT(*) AS cnt FROM users`).get() as { cnt: number };
    return row.cnt;
  },

  getRoleIdByName(roleName: RoleName): string | null {
    const db = getDb();
    const row = db.prepare(`SELECT id FROM roles WHERE name = ?`).get(roleName) as { id: string } | undefined;
    return row ? row.id : null;
  },

  getPermissionsForRole(roleName: RoleName): PermissionKey[] {
    const db = getDb();
    const rows = db
      .prepare(
        `SELECT p.key
         FROM permissions p
         INNER JOIN role_permissions rp ON rp.permission_id = p.id
         INNER JOIN roles r ON r.id = rp.role_id
         WHERE r.name = ?`
      )
      .all(roleName) as Array<{ key: PermissionKey }>;
    return rows.map((r) => r.key);
  },

  findUserByEmail(email: string): UserRecordRow | null {
    const db = getDb();
    const row = db
      .prepare(
        `SELECT u.*, r.name AS role_name
         FROM users u
         INNER JOIN roles r ON r.id = u.role_id
         WHERE u.email = ?`
      )
      .get(email) as UserRecordRow | undefined;
    return row ?? null;
  },

  findUserById(userId: string): UserRecordRow | null {
    const db = getDb();
    const row = db
      .prepare(
        `SELECT u.*, r.name AS role_name
         FROM users u
         INNER JOIN roles r ON r.id = u.role_id
         WHERE u.id = ?`
      )
      .get(userId) as UserRecordRow | undefined;
    return row ?? null;
  },

  createUser(input: {
    email: string;
    passwordHash: string;
    fullName: string;
    department: string;
    roleName: RoleName;
    isEmailVerified?: boolean;
  }): UserRecordRow {
    const db = getDb();
    const id = randomUUID();
    const roleId = this.getRoleIdByName(input.roleName);
    if (!roleId) {
      throw new Error(`Unknown role ${input.roleName}`);
    }
    db.prepare(
      `INSERT INTO users (id, email, password_hash, full_name, department, role_id, is_email_verified)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      input.email.toLowerCase(),
      input.passwordHash,
      input.fullName,
      input.department,
      roleId,
      input.isEmailVerified ? 1 : 0
    );
    const created = this.findUserById(id);
    if (!created) throw new Error('Failed to retrieve newly created user');
    return created;
  },

  bootstrapFirstSuperAdmin(input: {
    email: string;
    passwordHash: string;
    fullName: string;
    department: string;
  }): UserRecordRow | null {
    const db = getDb();
    const roleId = this.getRoleIdByName('SUPER_ADMIN');
    if (!roleId) throw new Error('SUPER_ADMIN role not seeded');
    const id = randomUUID();

    const tx = db.transaction(() => {
      const countRow = db.prepare(`SELECT COUNT(*) AS cnt FROM users`).get() as { cnt: number };
      if (countRow.cnt > 0) {
        return null;
      }
      db.prepare(
        `INSERT INTO users (id, email, password_hash, full_name, department, role_id, is_email_verified)
         VALUES (?, ?, ?, ?, ?, ?, 1)`
      ).run(id, input.email.toLowerCase(), input.passwordHash, input.fullName, input.department, roleId);
      return id;
    });

    const createdId = tx();
    if (!createdId) return null;
    return this.findUserById(createdId);
  },

  recordFailedLogin(userId: string, maxAttempts: number, lockMinutes: number): { attempts: number; lockedUntil: string | null } {
    const db = getDb();
    const user = this.findUserById(userId);
    if (!user) return { attempts: 0, lockedUntil: null };
    const nextAttempts = user.failed_login_attempts + 1;
    let lockedUntil: string | null = null;
    let isLocked = user.is_locked;
    if (nextAttempts >= maxAttempts) {
      lockedUntil = new Date(Date.now() + lockMinutes * 60 * 1000).toISOString();
      isLocked = 1;
    }
    db.prepare(
      `UPDATE users
       SET failed_login_attempts = ?, is_locked = ?, locked_until = ?, updated_at = datetime('now')
       WHERE id = ?`
    ).run(nextAttempts, isLocked, lockedUntil, userId);
    return { attempts: nextAttempts, lockedUntil };
  },

  resetLoginFailuresAndMarkLogin(userId: string): void {
    const db = getDb();
    db.prepare(
      `UPDATE users
       SET failed_login_attempts = 0, is_locked = 0, locked_until = NULL, last_login_at = datetime('now'), updated_at = datetime('now')
       WHERE id = ?`
    ).run(userId);
  },

  createSession(input: {
    id: string;
    userId: string;
    refreshTokenHash: string;
    userAgent: string;
    ipAddress: string;
    rememberMe: boolean;
    expiresAt: string;
  }): void {
    const db = getDb();
    db.prepare(
      `INSERT INTO sessions (id, user_id, refresh_token_hash, user_agent, ip_address, remember_me, expires_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(
      input.id,
      input.userId,
      input.refreshTokenHash,
      input.userAgent.slice(0, 240),
      input.ipAddress,
      input.rememberMe ? 1 : 0,
      input.expiresAt
    );
  },

  findSessionById(sessionId: string): SessionRecordRow | null {
    const db = getDb();
    const row = db.prepare(`SELECT * FROM sessions WHERE id = ?`).get(sessionId) as SessionRecordRow | undefined;
    return row ?? null;
  },

  rotateSessionToken(sessionId: string, newRefreshHash: string, newExpiresAt: string): void {
    const db = getDb();
    db.prepare(
      `UPDATE sessions
       SET refresh_token_hash = ?, expires_at = ?, last_active_at = datetime('now')
       WHERE id = ? AND is_revoked = 0`
    ).run(newRefreshHash, newExpiresAt, sessionId);
  },

  touchSession(sessionId: string): void {
    const db = getDb();
    db.prepare(`UPDATE sessions SET last_active_at = datetime('now') WHERE id = ?`).run(sessionId);
  },

  revokeSession(sessionId: string, userId?: string): boolean {
    const db = getDb();
    const res = userId
      ? db.prepare(`UPDATE sessions SET is_revoked = 1 WHERE id = ? AND user_id = ?`).run(sessionId, userId)
      : db.prepare(`UPDATE sessions SET is_revoked = 1 WHERE id = ?`).run(sessionId);
    return res.changes > 0;
  },

  revokeAllUserSessions(userId: string, exceptSessionId?: string): void {
    const db = getDb();
    if (exceptSessionId) {
      db.prepare(`UPDATE sessions SET is_revoked = 1 WHERE user_id = ? AND id != ?`).run(userId, exceptSessionId);
    } else {
      db.prepare(`UPDATE sessions SET is_revoked = 1 WHERE user_id = ?`).run(userId);
    }
  },

  listUserSessions(userId: string, currentSessionId: string): SessionDTO[] {
    const db = getDb();
    const rows = db
      .prepare(
        `SELECT * FROM sessions
         WHERE user_id = ? AND is_revoked = 0 AND datetime(expires_at) > datetime('now')
         ORDER BY last_active_at DESC`
      )
      .all(userId) as SessionRecordRow[];
    return rows.map((row) => ({
      id: row.id,
      userId: row.user_id,
      userAgent: row.user_agent,
      ipAddress: row.ip_address,
      rememberMe: Boolean(row.remember_me),
      expiresAt: row.expires_at,
      createdAt: row.created_at,
      lastActiveAt: row.last_active_at,
      isCurrent: row.id === currentSessionId,
    }));
  },

  createEmailVerification(userId: string, tokenHash: string, codeDisplay: string, expiresAt: string): void {
    const db = getDb();
    db.prepare(`DELETE FROM email_verifications WHERE user_id = ? AND used_at IS NULL`).run(userId);
    db.prepare(
      `INSERT INTO email_verifications (id, user_id, token_hash, code_display, expires_at)
       VALUES (?, ?, ?, ?, ?)`
    ).run(randomUUID(), userId, tokenHash, codeDisplay, expiresAt);
  },

  consumeEmailVerification(userId: string, tokenHash: string): boolean {
    const db = getDb();
    const tx = db.transaction(() => {
      const row = db
        .prepare(
          `SELECT id FROM email_verifications
           WHERE user_id = ? AND token_hash = ? AND used_at IS NULL AND datetime(expires_at) > datetime('now')`
        )
        .get(userId, tokenHash) as { id: string } | undefined;
      if (!row) return false;
      db.prepare(`UPDATE email_verifications SET used_at = datetime('now') WHERE id = ?`).run(row.id);
      db.prepare(`UPDATE users SET is_email_verified = 1, updated_at = datetime('now') WHERE id = ?`).run(userId);
      return true;
    });
    return tx();
  },

  createPasswordReset(userId: string, tokenHash: string, expiresAt: string): void {
    const db = getDb();
    db.prepare(`DELETE FROM password_resets WHERE user_id = ? AND used_at IS NULL`).run(userId);
    db.prepare(
      `INSERT INTO password_resets (id, user_id, token_hash, expires_at)
       VALUES (?, ?, ?, ?)`
    ).run(randomUUID(), userId, tokenHash, expiresAt);
  },

  consumePasswordReset(tokenHash: string, newPasswordHash: string): string | null {
    const db = getDb();
    const tx = db.transaction(() => {
      const row = db
        .prepare(
          `SELECT id, user_id FROM password_resets
           WHERE token_hash = ? AND used_at IS NULL AND datetime(expires_at) > datetime('now')`
        )
        .get(tokenHash) as { id: string; user_id: string } | undefined;
      if (!row) return null;
      db.prepare(`UPDATE password_resets SET used_at = datetime('now') WHERE id = ?`).run(row.id);
      db.prepare(
        `UPDATE users
         SET password_hash = ?, failed_login_attempts = 0, is_locked = 0, locked_until = NULL, updated_at = datetime('now')
         WHERE id = ?`
      ).run(newPasswordHash, row.user_id);
      db.prepare(`UPDATE sessions SET is_revoked = 1 WHERE user_id = ?`).run(row.user_id);
      return row.user_id;
    });
    return tx();
  },

  setPendingMfaSecret(userId: string, secret: string): void {
    const db = getDb();
    db.prepare(`UPDATE users SET mfa_secret = ?, updated_at = datetime('now') WHERE id = ?`).run(secret, userId);
  },

  enableMfa(userId: string): void {
    const db = getDb();
    db.prepare(`UPDATE users SET mfa_enabled = 1, updated_at = datetime('now') WHERE id = ?`).run(userId);
  },

  disableMfa(userId: string): void {
    const db = getDb();
    db.prepare(`UPDATE users SET mfa_enabled = 0, mfa_secret = NULL, updated_at = datetime('now') WHERE id = ?`).run(userId);
  },

  toUserDTO(row: UserRecordRow, permissions?: PermissionKey[]): UserDTO {
    const resolvedPermissions = permissions ?? this.getPermissionsForRole(row.role_name);
    return {
      id: row.id,
      email: row.email,
      fullName: row.full_name,
      department: row.department,
      role: row.role_name,
      roleLabel: ROLE_LABELS[row.role_name],
      permissions: resolvedPermissions,
      isEmailVerified: Boolean(row.is_email_verified),
      mfaEnabled: Boolean(row.mfa_enabled),
      isLocked: Boolean(row.is_locked),
      lockedUntil: row.locked_until,
      failedLoginAttempts: row.failed_login_attempts,
      lastLoginAt: row.last_login_at,
      avatarUrl: row.avatar_url,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  },
};
