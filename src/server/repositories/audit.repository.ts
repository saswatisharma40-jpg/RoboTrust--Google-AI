import { randomUUID } from 'node:crypto';
import { getDb } from '../config/database.ts';
import type { AuditLogDTO } from '../../types/auth.types.ts';

export interface CreateAuditInput {
  actorUserId?: string | null;
  actorEmail: string;
  action: string;
  resourceType: string;
  resourceId?: string | null;
  ipAddress: string;
  status: 'SUCCESS' | 'FAILURE' | 'DENIED';
  details?: string;
}

interface AuditRow {
  id: string;
  actor_user_id: string | null;
  actor_email: string;
  action: string;
  resource_type: string;
  resource_id: string | null;
  ip_address: string;
  status: 'SUCCESS' | 'FAILURE' | 'DENIED';
  details: string;
  created_at: string;
}

export const auditRepository = {
  create(input: CreateAuditInput): void {
    const db = getDb();
    db.prepare(
      `INSERT INTO audit_logs (id, actor_user_id, actor_email, action, resource_type, resource_id, ip_address, status, details)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      randomUUID(),
      input.actorUserId ?? null,
      input.actorEmail,
      input.action,
      input.resourceType,
      input.resourceId ?? null,
      input.ipAddress,
      input.status,
      input.details ?? ''
    );
  },

  listRecent(limit = 50, offset = 0, statusFilter?: string): { logs: AuditLogDTO[]; total: number } {
    const db = getDb();
    let where = '';
    const params: unknown[] = [];
    if (statusFilter && ['SUCCESS', 'FAILURE', 'DENIED'].includes(statusFilter)) {
      where = 'WHERE status = ?';
      params.push(statusFilter);
    }

    const totalRow = db
      .prepare(`SELECT COUNT(*) as total FROM audit_logs ${where}`)
      .get(...params) as { total: number };

    const rows = db
      .prepare(
        `SELECT id, actor_user_id, actor_email, action, resource_type, resource_id, ip_address, status, details, created_at
         FROM audit_logs ${where}
         ORDER BY created_at DESC
         LIMIT ? OFFSET ?`
      )
      .all(...params, limit, offset) as AuditRow[];

    return {
      total: totalRow.total,
      logs: rows.map((row) => ({
        id: row.id,
        actorUserId: row.actor_user_id,
        actorEmail: row.actor_email,
        action: row.action,
        resourceType: row.resource_type,
        resourceId: row.resource_id,
        ipAddress: row.ip_address,
        status: row.status,
        details: row.details,
        createdAt: row.created_at,
      })),
    };
  },
};
