import { Router } from 'express';
import { getDb } from '../../config/database.ts';

export const healthRouter = Router();

healthRouter.get('/', (_req, res) => {
  const db = getDb();
  const row = db.prepare('SELECT 1 AS ok').get() as { ok: number };
  res.json({
    success: true,
    data: {
      status: row.ok === 1 ? 'operational' : 'degraded',
      database: 'sqlite-wal',
      timestamp: new Date().toISOString(),
    },
  });
});
