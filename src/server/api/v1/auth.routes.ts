import { Router, type Request, type Response } from 'express';
import { authService } from '../../services/auth.service.ts';
import {
  bootstrapSchema,
  forgotPasswordSchema,
  loginSchema,
  mfaDisableSchema,
  mfaLoginVerifySchema,
  mfaVerifySetupSchema,
  resendVerificationSchema,
  resetPasswordSchema,
  signupSchema,
  verifyEmailSchema,
} from '../../validation/auth.validation.ts';
import { requireAuth } from '../../middleware/auth.middleware.ts';
import { createRateLimiter, parseCookies } from '../../middleware/security.middleware.ts';
import { AuthError } from '../../utils/errors.ts';

const REFRESH_COOKIE_NAME = 'robotrust_rt';

const strictAuthLimiter = createRateLimiter({
  windowMs: 60_000,
  max: 20,
  prefix: 'auth-strict',
});

function setRefreshCookie(req: Request, res: Response, token: string, ttlSeconds: number): void {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  const isLocalhost = req.hostname === 'localhost' || req.hostname === '127.0.0.1';
  const useSameSiteNone = isHttps || isLocalhost;
  const parts = [
    `${REFRESH_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'HttpOnly',
    'Path=/api/v1/auth',
    `Max-Age=${ttlSeconds}`,
  ];
  if (useSameSiteNone) {
    parts.push('SameSite=None', 'Secure', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function clearRefreshCookie(req: Request, res: Response): void {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  const isLocalhost = req.hostname === 'localhost' || req.hostname === '127.0.0.1';
  const useSameSiteNone = isHttps || isLocalhost;
  const parts = [
    `${REFRESH_COOKIE_NAME}=`,
    'HttpOnly',
    'Path=/api/v1/auth',
    'Max-Age=0',
  ];
  if (useSameSiteNone) {
    parts.push('SameSite=None', 'Secure', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function getMeta(req: Request) {
  return {
    ipAddress: req.ip || req.socket.remoteAddress || '127.0.0.1',
    userAgent: String(req.headers['user-agent'] || 'Unknown').slice(0, 240),
  };
}

export const authRouter = Router();

authRouter.get('/bootstrap-status', (_req, res) => {
  res.json({ success: true, data: authService.getBootstrapStatus() });
});

authRouter.post('/bootstrap', strictAuthLimiter, async (req, res, next) => {
  try {
    const input = bootstrapSchema.parse(req.body);
    const { authResponse, refreshToken, refreshTtlSeconds } = await authService.bootstrapSuperAdmin(
      input,
      getMeta(req)
    );
    setRefreshCookie(req, res, refreshToken, refreshTtlSeconds);
    res.status(201).json({ success: true, data: authResponse });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/signup', strictAuthLimiter, async (req, res, next) => {
  try {
    const input = signupSchema.parse(req.body);
    const result = await authService.signup(input, getMeta(req));
    res.status(201).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/verify-email', strictAuthLimiter, (req, res, next) => {
  try {
    const input = verifyEmailSchema.parse(req.body);
    const result = authService.verifyEmail(input, getMeta(req));
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/resend-verification', strictAuthLimiter, (req, res, next) => {
  try {
    const input = resendVerificationSchema.parse(req.body);
    const result = authService.resendEmailVerification(input.email, getMeta(req));
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/login', strictAuthLimiter, async (req, res, next) => {
  try {
    const input = loginSchema.parse(req.body);
    const outcome = await authService.login(input, getMeta(req));
    if (outcome.type === 'MFA_CHALLENGE') {
      res.json({ success: true, data: outcome.challenge });
      return;
    }
    setRefreshCookie(req, res, outcome.refreshToken, outcome.refreshTtlSeconds);
    res.json({ success: true, data: outcome.authResponse });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/login/mfa', strictAuthLimiter, (req, res, next) => {
  try {
    const input = mfaLoginVerifySchema.parse(req.body);
    const { authResponse, refreshToken, refreshTtlSeconds } = authService.verifyMfaLogin(input, getMeta(req));
    setRefreshCookie(req, res, refreshToken, refreshTtlSeconds);
    res.json({ success: true, data: authResponse });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/refresh', (req, res, next) => {
  try {
    const cookies = parseCookies(req.headers.cookie);
    const token = cookies[REFRESH_COOKIE_NAME];
    if (!token) {
      throw new AuthError('No refresh session cookie present', 'NO_REFRESH_COOKIE');
    }
    const { authResponse, refreshToken, refreshTtlSeconds } = authService.refreshSession(token, getMeta(req));
    setRefreshCookie(req, res, refreshToken, refreshTtlSeconds);
    res.json({ success: true, data: authResponse });
  } catch (err) {
    clearRefreshCookie(req, res);
    next(err);
  }
});

authRouter.post('/logout', requireAuth, (req, res) => {
  authService.logout(req.auth!.sessionId, req.auth!.userId, req.auth!.email, getMeta(req));
  clearRefreshCookie(req, res);
  res.json({ success: true, data: { loggedOut: true } });
});

authRouter.post('/forgot-password', strictAuthLimiter, (req, res, next) => {
  try {
    const input = forgotPasswordSchema.parse(req.body);
    const result = authService.forgotPassword(input.email, getMeta(req));
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/reset-password', strictAuthLimiter, async (req, res, next) => {
  try {
    const input = resetPasswordSchema.parse(req.body);
    await authService.resetPassword(input.token, input.newPassword, getMeta(req));
    res.json({ success: true, data: { reset: true } });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/mfa/setup', requireAuth, (req, res, next) => {
  try {
    const setup = authService.beginMfaSetup(req.auth!.userId);
    res.json({ success: true, data: setup });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/mfa/verify', requireAuth, (req, res, next) => {
  try {
    const input = mfaVerifySetupSchema.parse(req.body);
    const user = authService.verifyMfaSetup(req.auth!.userId, input.code, getMeta(req));
    res.json({ success: true, data: { user } });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/mfa/disable', requireAuth, async (req, res, next) => {
  try {
    const input = mfaDisableSchema.parse(req.body);
    const user = await authService.disableMfa(req.auth!.userId, input.password, getMeta(req));
    res.json({ success: true, data: { user } });
  } catch (err) {
    next(err);
  }
});
