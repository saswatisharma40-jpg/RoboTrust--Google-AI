type LogLevel = 'INFO' | 'WARN' | 'ERROR' | 'DEBUG';

function formatLog(level: LogLevel, message: string, meta?: Record<string, unknown>): string {
  return JSON.stringify({
    timestamp: new Date().toISOString(),
    level,
    service: 'robotrust-api',
    message,
    ...(meta ? { meta } : {}),
  });
}

export const logger = {
  info(message: string, meta?: Record<string, unknown>) {
    console.log(formatLog('INFO', message, meta));
  },
  warn(message: string, meta?: Record<string, unknown>) {
    console.warn(formatLog('WARN', message, meta));
  },
  error(message: string, meta?: Record<string, unknown>) {
    console.error(formatLog('ERROR', message, meta));
  },
  debug(message: string, meta?: Record<string, unknown>) {
    if (process.env.NODE_ENV !== 'production') {
      console.debug(formatLog('DEBUG', message, meta));
    }
  },
};
