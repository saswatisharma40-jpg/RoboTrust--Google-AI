import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import helmet from 'helmet';
import { createServer as createViteServer } from 'vite';
import { env } from './src/server/config/env.ts';
import { initializeDatabase } from './src/server/config/database.ts';
import { logger } from './src/server/utils/logger.ts';
import { createRateLimiter, csrfGuard, errorHandler } from './src/server/middleware/security.middleware.ts';
import { healthRouter } from './src/server/api/v1/health.routes.ts';
import { authRouter } from './src/server/api/v1/auth.routes.ts';
import { usersRouter } from './src/server/api/v1/users.routes.ts';
import { fleetRouter } from './src/server/api/v1/fleet.routes.ts';

async function bootstrapServer() {
  initializeDatabase();

  const app = express();
  app.set('trust proxy', 1);

  // Security headers compatible with iframe preview & Vite
  app.use(
    helmet({
      frameguard: false,
      contentSecurityPolicy: false,
      crossOriginEmbedderPolicy: false,
    })
  );

  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: false, limit: '1mb' }));

  // General API rate limit + CSRF protection
  const apiLimiter = createRateLimiter({ windowMs: 60_000, max: 180, prefix: 'api-global' });
  app.use('/api', apiLimiter, csrfGuard);

  // Request telemetry log
  app.use('/api', (req, res, next) => {
    const start = Date.now();
    res.on('finish', () => {
      logger.info('HTTP Request', {
        method: req.method,
        path: req.originalUrl,
        status: res.statusCode,
        durationMs: Date.now() - start,
      });
    });
    next();
  });

  // RESTful API v1
  app.use('/api/v1/health', healthRouter);
  app.use('/api/v1/auth', authRouter);
  app.use('/api/v1/users', usersRouter);
  app.use('/api/v1/fleet', fleetRouter);

  // Unknown API routes return JSON 404
  app.use('/api', (_req, res) => {
    res.status(404).json({
      success: false,
      error: { code: 'NOT_FOUND', message: 'API endpoint not found' },
    });
  });

  app.use(errorHandler);

  if (env.nodeEnv !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'custom',
    });
    app.use(vite.middlewares);

    app.use(async (req, res, next) => {
      try {
        const templatePath = path.resolve(process.cwd(), 'index.html');
        let html = fs.readFileSync(templatePath, 'utf-8');
        html = await vite.transformIndexHtml(req.originalUrl, html);
        res.status(200).set({ 'Content-Type': 'text/html' }).end(html);
      } catch (err) {
        next(err);
      }
    });
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.use((_req, res) => {
      res.sendFile(path.resolve(distPath, 'index.html'));
    });
  }

  app.listen(env.port, '0.0.0.0', () => {
    logger.info(`RoboTrust Enterprise Server listening on http://0.0.0.0:${env.port}`, {
      env: env.nodeEnv,
    });
  });
}

bootstrapServer().catch((err) => {
  logger.error('Fatal server startup error', { error: err instanceof Error ? err.message : String(err) });
  process.exit(1);
});
