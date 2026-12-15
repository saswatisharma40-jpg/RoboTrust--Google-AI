import crypto from 'node:crypto';
import path from 'node:path';
import dotenv from 'dotenv';

dotenv.config();

const runtimeFallbackJwtSecret = crypto.randomBytes(32).toString('hex');
const runtimeFallbackRefreshSecret = crypto.randomBytes(32).toString('hex');

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT || 3000),
  dbPath: path.resolve(process.cwd(), process.env.DB_PATH || './data/robotrust.db'),
  jwtAccessSecret: process.env.JWT_SECRET || runtimeFallbackJwtSecret,
  jwtRefreshSecret: process.env.JWT_REFRESH_SECRET || runtimeFallbackRefreshSecret,
  accessTokenTtlSeconds: 15 * 60, // 15 minutes
  refreshTokenStandardSeconds: 24 * 60 * 60, // 24 hours
  refreshTokenRememberSeconds: 30 * 24 * 60 * 60, // 30 days
  maxFailedLoginAttempts: 5,
  accountLockMinutes: 15,
  geminiApiKey: process.env.GEMINI_API_KEY || '',
  appUrl: process.env.APP_URL || 'http://localhost:3000',
};
