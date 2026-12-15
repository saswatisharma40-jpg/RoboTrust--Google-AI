import { useState, type FormEvent } from 'react';
import {
  ShieldCheck,
  Lock,
  Mail,
  User,
  Building2,
  Eye,
  EyeOff,
  KeyRound,
  ArrowLeft,
  Check,
  Sun,
  Moon,
  Cpu,
  Globe,
  Fingerprint,
} from 'lucide-react';
import { authApi } from '../../services/authApi';
import { ApiClientError } from '../../services/apiClient';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import type { ThemeMode } from '../../hooks/useTheme';

type AuthMode = 'login' | 'signup' | 'verify-email' | 'forgot-password' | 'reset-password' | 'mfa-challenge';

interface AuthPortalProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
}

const PASSWORD_CHECKS = [
  { label: 'At least 10 characters', test: (v: string) => v.length >= 10 },
  { label: 'Uppercase letter (A-Z)', test: (v: string) => /[A-Z]/.test(v) },
  { label: 'Lowercase letter (a-z)', test: (v: string) => /[a-z]/.test(v) },
  { label: 'Numeric digit (0-9)', test: (v: string) => /[0-9]/.test(v) },
  { label: 'Special symbol (!@#$...)', test: (v: string) => /[^A-Za-z0-9]/.test(v) },
];

const HERO_STATS = [
  { label: '1200+ Robots Protected', sub: 'Multi-site articulated & AMR telemetry' },
  { label: '98.7% Prediction Accuracy', sub: 'AI-driven failure & RUL modeling' },
  { label: 'Enterprise Security', sub: '6-tier RBAC, JWT, and TOTP MFA' },
  { label: '24×7 Monitoring', sub: 'Continuous 13-channel diagnostics' },
];

export function AuthPortal({ theme, onToggleTheme }: AuthPortalProps) {
  const { needsBootstrap, setAuthenticatedSession } = useAuth();
  const { pushToast } = useToast();

  const [mode, setMode] = useState<AuthMode>('login');
  const [facilityImgError, setFacilityImgError] = useState(false);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [department, setDepartment] = useState('Fleet Command');
  const [requestedRole, setRequestedRole] = useState<'OPERATOR' | 'GUEST'>('OPERATOR');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);

  const [verificationCode, setVerificationCode] = useState('');
  const [verificationPreview, setVerificationPreview] = useState<string | null>(null);
  const [resetToken, setResetToken] = useState('');
  const [resetTokenPreview, setResetTokenPreview] = useState<string | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [mfaChallengeToken, setMfaChallengeToken] = useState('');
  const [mfaCode, setMfaCode] = useState('');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const resetError = () => setErrorMessage(null);

  async function handleBootstrapSubmit(e: FormEvent) {
    e.preventDefault();
    resetError();
    setIsSubmitting(true);
    try {
      const auth = await authApi.bootstrapSuperAdmin({
        fullName,
        email,
        department,
        password,
      });
      setAuthenticatedSession(auth);
      pushToast({
        title: 'Super Admin workspace initialized',
        description: `Signed in as ${auth.user.fullName} (${auth.user.roleLabel}).`,
        variant: 'success',
      });
    } catch (err) {
      setErrorMessage(err instanceof ApiClientError ? err.message : 'Unable to initialize workspace');
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleLoginSubmit(e: FormEvent) {
    e.preventDefault();
    resetError();
    setIsSubmitting(true);
    try {
      const res = await authApi.login({ email, password, rememberMe });
      if ('mfaRequired' in res && res.mfaRequired) {
        setMfaChallengeToken(res.challengeToken);
        setMfaCode('');
        setMode('mfa-challenge');
        return;
      }
      setAuthenticatedSession(res);
      pushToast({
        title: 'Authenticated',
        description: `Welcome back, ${res.user.fullName}.`,
        variant: 'success',
      });
    } catch (err) {
      if (err instanceof ApiClientError && err.code === 'EMAIL_NOT_VERIFIED') {
        setErrorMessage(err.message);
        setMode('verify-email');
      } else {
        setErrorMessage(err instanceof ApiClientError ? err.message : 'Authentication failed');
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleMfaChallengeSubmit(e: FormEvent) {
    e.preventDefault();
    resetError();
    setIsSubmitting(true);
    try {
      const auth = await authApi.verifyMfaLogin({
        challengeToken: mfaChallengeToken,
        code: mfaCode,
      });
      setAuthenticatedSession(auth);
      pushToast({
        title: 'Multi-factor authentication verified',
        description: `Signed in as ${auth.user.fullName}.`,
        variant: 'success',
      });
    } catch (err) {
      setErrorMessage(err instanceof ApiClientError ? err.message : 'MFA verification failed');
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleSignupSubmit(e: FormEvent) {
    e.preventDefault();
    resetError();
    setIsSubmitting(true);
    try {
      const res = await authApi.signup({
        fullName,
        email,
        department,
        requestedRole,
        password,
      });
      setVerificationPreview(res.verificationCodePreview);
      setVerificationCode('');
      setMode('verify-email');
      pushToast({
        title: 'Account created',
        description: 'Enter the 6-digit verification code to activate your account.',
        variant: 'info',
      });
    } catch (err) {
      setErrorMessage(err instanceof ApiClientError ? err.message : 'Signup failed');
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleVerifyEmailSubmit(e: FormEvent) {
    e.preventDefault();
    resetError();
    setIsSubmitting(true);
    try {
      await authApi.verifyEmail({ email, code: verificationCode });
      setVerificationPreview(null);
      setMode('login');
      pushToast({
        title: 'Email verified',
        description: 'Your account is active. You may now sign in.',
        variant: 'success',
      });
    } catch (err) {
      setErrorMessage(err instanceof ApiClientError ? err.message : 'Verification failed');
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleResendCode() {
    resetError();
    setIsSubmitting(true);
    try {
      const res = await authApi.resendVerification(email);
      setVerificationPreview(res.verificationCodePreview);
      pushToast({
        title: 'Verification code reissued',
        description: 'A fresh 6-digit verification code has been generated.',
        variant: 'info',
      });
    } catch (err) {
      setErrorMessage(err instanceof ApiClientError ? err.message : 'Unable to resend verification code');
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleForgotPasswordSubmit(e: FormEvent) {
    e.preventDefault();
    resetError();
    setIsSubmitting(true);
    try {
      const res = await authApi.forgotPassword(email);
      setResetTokenPreview(res.resetTokenPreview);
      setMode('reset-password');
      pushToast({
        title: 'Password reset initiated',
        description: 'If an account matches this email, a reset token has been generated.',
        variant: 'info',
      });
    } catch (err) {
      setErrorMessage(err instanceof ApiClientError ? err.message : 'Unable to initiate password reset');
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleResetPasswordSubmit(e: FormEvent) {
    e.preventDefault();
    resetError();
    setIsSubmitting(true);
    try {
      await authApi.resetPassword({ token: resetToken, newPassword });
      setResetToken('');
      setResetTokenPreview(null);
      setNewPassword('');
      setMode('login');
      pushToast({
        title: 'Password updated',
        description: 'All previous sessions were revoked. Sign in with your new password.',
        variant: 'success',
      });
    } catch (err) {
      setErrorMessage(err instanceof ApiClientError ? err.message : 'Password reset failed');
    } finally {
      setIsSubmitting(false);
    }
  }

  function handleSsoSelect(provider: string) {
    pushToast({
      title: `${provider} SSO integration`,
      description: 'Sign in with your workspace email first, or bind your SAML/OIDC identity provider in Settings > Security.',
      variant: 'info',
    });
  }

  const activePasswordForStrength =
    needsBootstrap || mode === 'signup' ? password : mode === 'reset-password' ? newPassword : password;

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Left Brand, Animated Robotics Illustration & Statistics Column */}
      <div className="relative hidden lg:flex lg:col-span-6 flex-col justify-between overflow-hidden bg-slate-950">
        {!facilityImgError ? (
          <img
            src="/src/assets/images/robot_fleet_facility_1797317332253.jpg"
            alt="RoboTrust automated robotic assembly bay"
            referrerPolicy="no-referrer"
            onError={() => setFacilityImgError(true)}
            className="absolute inset-0 h-full w-full object-cover opacity-55"
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-slate-900 via-slate-950 to-blue-950/60 flex items-center justify-center">
            <Cpu className="w-24 h-24 text-slate-700" />
          </div>
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/75 to-slate-950/45" />

        {/* Top Brand Row */}
        <div className="relative z-10 p-10 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-blue-600 flex items-center justify-center text-white shadow-sm">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <span className="font-display text-xl font-bold tracking-tight text-white">RoboTrust</span>
          </div>
          <span className="text-xs font-medium text-slate-300">Industrial Fleet Intelligence</span>
        </div>

        {/* Center Animated Articulated Robotics Schematic */}
        <div className="relative z-10 px-10 flex items-center justify-center">
          <div className="w-full max-w-md rounded-2xl border border-white/10 bg-slate-900/55 backdrop-blur-md p-6">
            <div className="flex items-center justify-between text-xs text-slate-300 mb-3">
              <span className="font-medium text-white">Kinematic Telemetry Twin</span>
              <span className="font-mono tabular-nums text-emerald-400">Nominal · 98.7%</span>
            </div>
            <svg viewBox="0 0 360 150" className="w-full h-36" aria-hidden="true">
              <defs>
                <linearGradient id="armGrad" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#3B82F6" />
                  <stop offset="100%" stopColor="#06B6D4" />
                </linearGradient>
              </defs>
              {/* Calibrated floor grid */}
              <line x1="20" y1="132" x2="340" y2="132" stroke="rgba(148,163,184,0.28)" strokeWidth="1" />
              <rect x="64" y="114" width="60" height="18" rx="4" fill="#1E293B" stroke="#475569" strokeWidth="1.2" />
              {/* Lower articulated arm */}
              <g className="origin-[94px_114px] animate-[pulse_4s_ease-in-out_infinite]">
                <line x1="94" y1="114" x2="155" y2="56" stroke="url(#armGrad)" strokeWidth="10" strokeLinecap="round" />
                <line x1="155" y1="56" x2="238" y2="68" stroke="#E2E8F0" strokeWidth="7" strokeLinecap="round" />
                <line x1="238" y1="68" x2="274" y2="94" stroke="#94A3B8" strokeWidth="4" strokeLinecap="round" />
                <circle cx="94" cy="114" r="7" fill="#3B82F6" />
                <circle cx="155" cy="56" r="6" fill="#0EA5E9" />
                <circle cx="238" cy="68" r="5" fill="#F8FAFC" />
              </g>
              {/* Telemetry Scan Rings */}
              <circle cx="274" cy="94" r="14" fill="none" stroke="#06B6D4" strokeWidth="1.2" strokeDasharray="3 3" />
              <circle cx="274" cy="94" r="5" fill="#10B981" />
            </svg>
          </div>
        </div>

        {/* Bottom Headline & 4 Statistics */}
        <div className="relative z-10 p-10 space-y-6">
          <div className="space-y-2 max-w-xl">
            <h1 className="font-display text-3xl xl:text-4xl font-semibold tracking-tight text-white leading-tight [text-wrap:balance]">
              AI-Powered Robotic Fleet Monitoring
            </h1>
            <p className="text-sm text-slate-300 leading-relaxed">
              Predict actuator wear, visualize multi-channel sensor health, and govern enterprise maintenance across every automated facility.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            {HERO_STATS.map((stat) => (
              <div
                key={stat.label}
                className="rounded-xl border border-white/10 bg-slate-900/60 backdrop-blur-md p-3.5"
              >
                <p className="text-sm font-semibold text-white tabular-nums">{stat.label}</p>
                <p className="text-xs text-slate-400 mt-0.5">{stat.sub}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Right Authentication Workspace */}
      <div className="lg:col-span-6 flex flex-col justify-between p-6 sm:p-10 lg:p-12">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5 lg:hidden">
            <div className="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center text-white">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <span className="font-display text-lg font-bold tracking-tight">RoboTrust</span>
          </div>
          <div className="hidden lg:block text-xs text-slate-500 dark:text-slate-400">
            {needsBootstrap ? 'First-Run Workspace Setup' : 'Identity & Access Portal'}
          </div>
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            <span>{theme === 'dark' ? 'Light' : 'Dark'}</span>
          </button>
        </div>

        <div className="my-auto py-6 w-full max-w-md mx-auto">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/90 backdrop-blur-md p-6 sm:p-8 shadow-sm">
            {errorMessage && (
              <div
                role="alert"
                className="mb-5 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 px-4 py-3 text-sm text-rose-700 dark:text-rose-300"
              >
                {errorMessage}
              </div>
            )}

            {needsBootstrap ? (
              <div className="space-y-5">
                <div className="space-y-1">
                  <h2 className="font-display text-2xl font-semibold tracking-tight">Initialize Super Admin</h2>
                  <p className="text-sm text-slate-600 dark:text-slate-400">
                    Create the primary Super Admin account to claim this RoboTrust workspace.
                  </p>
                </div>

                <form onSubmit={handleBootstrapSubmit} className="space-y-3.5">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Full Name</label>
                    <div className="relative">
                      <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        required
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="Elena Rostova"
                        className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Work Email</label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="director@robotrust.io"
                        className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Department</label>
                    <div className="relative">
                      <Building2 className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        required
                        value={department}
                        onChange={(e) => setDepartment(e.target.value)}
                        placeholder="Fleet Command"
                        className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Master Password</label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Create a strong password"
                        className="w-full pl-9 pr-10 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((p) => !p)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <PasswordStrengthMeter password={activePasswordForStrength} />

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full py-2.5 px-4 text-sm font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white transition-colors disabled:opacity-60"
                  >
                    {isSubmitting ? 'Initializing Workspace...' : 'Initialize Super Admin Account'}
                  </button>
                </form>
              </div>
            ) : (
              <>
                {(mode === 'login' || mode === 'signup') && (
                  <div className="mb-5 flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={() => {
                        resetError();
                        setMode('login');
                      }}
                      className={`flex-1 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                        mode === 'login'
                          ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                      }`}
                    >
                      Sign In
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        resetError();
                        setMode('signup');
                      }}
                      className={`flex-1 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                        mode === 'signup'
                          ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                      }`}
                    >
                      Create Account
                    </button>
                  </div>
                )}

                {mode === 'login' && (
                  <div className="space-y-5">
                    <div className="space-y-1">
                      <h2 className="font-display text-2xl font-semibold tracking-tight">Sign in to RoboTrust</h2>
                      <p className="text-sm text-slate-600 dark:text-slate-400">
                        Access robotic fleet monitoring and predictive diagnostics.
                      </p>
                    </div>

                    <form onSubmit={handleLoginSubmit} className="space-y-4">
                      <div>
                        <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                          Email Address
                        </label>
                        <div className="relative">
                          <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                          <input
                            type="email"
                            required
                            autoComplete="email"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            placeholder="operator@robotrust.io"
                            className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600"
                          />
                        </div>
                      </div>

                      <div>
                        <div className="flex items-center justify-between mb-1.5">
                          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">Password</label>
                          <button
                            type="button"
                            onClick={() => {
                              resetError();
                              setMode('forgot-password');
                            }}
                            className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
                          >
                            Forgot password?
                          </button>
                        </div>
                        <div className="relative">
                          <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                          <input
                            type={showPassword ? 'text' : 'password'}
                            required
                            autoComplete="current-password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder="Enter your password"
                            className="w-full pl-9 pr-10 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600"
                          />
                          <button
                            type="button"
                            onClick={() => setShowPassword((p) => !p)}
                            aria-label={showPassword ? 'Hide password' : 'Show password'}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                          >
                            {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                        </div>
                        {password.length > 0 && <PasswordStrengthMeter password={password} compact />}
                      </div>

                      <div className="flex items-center justify-between">
                        <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400 cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={rememberMe}
                            onChange={(e) => setRememberMe(e.target.checked)}
                            className="rounded border-slate-300 dark:border-slate-700 text-blue-600 focus:ring-blue-600"
                          />
                          <span>Remember this device (30 days)</span>
                        </label>
                      </div>

                      <button
                        type="submit"
                        disabled={isSubmitting}
                        className="w-full py-2.5 px-4 text-sm font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white transition-colors disabled:opacity-60"
                      >
                        {isSubmitting ? 'Authenticating...' : 'Sign In'}
                      </button>
                    </form>

                    {/* Enterprise SSO Options */}
                    <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
                      <p className="text-xs text-center text-slate-500 dark:text-slate-400">Enterprise Identity Providers</p>
                      <div className="grid grid-cols-2 gap-2.5">
                        <button
                          type="button"
                          onClick={() => handleSsoSelect('Google Workspace')}
                          className="inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
                        >
                          <Globe className="w-3.5 h-3.5 text-slate-500" />
                          <span>Google SSO</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSsoSelect('Enterprise SAML')}
                          className="inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
                        >
                          <Fingerprint className="w-3.5 h-3.5 text-slate-500" />
                          <span>SAML 2.0</span>
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {mode === 'mfa-challenge' && (
                  <div className="space-y-5">
                    <button
                      type="button"
                      onClick={() => {
                        resetError();
                        setMode('login');
                      }}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      Back to Sign In
                    </button>

                    <div className="space-y-1">
                      <h2 className="font-display text-2xl font-semibold tracking-tight">Two-Factor Verification</h2>
                      <p className="text-sm text-slate-600 dark:text-slate-400">
                        Enter the 6-digit code from your authenticator app for{' '}
                        <span className="font-medium text-slate-900 dark:text-slate-100">{email}</span>.
                      </p>
                    </div>

                    <form onSubmit={handleMfaChallengeSubmit} className="space-y-4">
                      <div className="relative">
                        <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          inputMode="numeric"
                          pattern="\d{6}"
                          maxLength={6}
                          required
                          value={mfaCode}
                          onChange={(e) => setMfaCode(e.target.value.replace(/\D/g, ''))}
                          placeholder="000000"
                          className="w-full pl-9 pr-3 py-2.5 text-base font-mono tabular-nums tracking-widest rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
                        />
                      </div>

                      <button
                        type="submit"
                        disabled={isSubmitting || mfaCode.length !== 6}
                        className="w-full py-2.5 px-4 text-sm font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white transition-colors disabled:opacity-60"
                      >
                        {isSubmitting ? 'Verifying...' : 'Verify & Sign In'}
                      </button>
                    </form>
                  </div>
                )}

                {mode === 'signup' && (
                  <div className="space-y-4">
                    <div className="space-y-1">
                      <h2 className="font-display text-2xl font-semibold tracking-tight">Create Team Account</h2>
                      <p className="text-sm text-slate-600 dark:text-slate-400">
                        Register for fleet visibility. Elevated roles are managed by Super Admin.
                      </p>
                    </div>

                    <form onSubmit={handleSignupSubmit} className="space-y-3">
                      <div>
                        <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Full Name</label>
                        <input
                          type="text"
                          required
                          value={fullName}
                          onChange={(e) => setFullName(e.target.value)}
                          placeholder="Marcus Chen"
                          className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Work Email</label>
                        <input
                          type="email"
                          required
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="m.chen@robotrust.io"
                          className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Department</label>
                          <input
                            type="text"
                            required
                            value={department}
                            onChange={(e) => setDepartment(e.target.value)}
                            className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Access Tier</label>
                          <select
                            value={requestedRole}
                            onChange={(e) => setRequestedRole(e.target.value as 'OPERATOR' | 'GUEST')}
                            className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
                          >
                            <option value="OPERATOR">Operator</option>
                            <option value="GUEST">Guest (Read Only)</option>
                          </select>
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Password</label>
                        <div className="relative">
                          <input
                            type={showPassword ? 'text' : 'password'}
                            required
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder="Minimum 10 characters"
                            className="w-full pl-3 pr-10 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
                          />
                          <button
                            type="button"
                            onClick={() => setShowPassword((p) => !p)}
                            aria-label={showPassword ? 'Hide password' : 'Show password'}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                          >
                            {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                        </div>
                      </div>

                      <PasswordStrengthMeter password={password} />

                      <button
                        type="submit"
                        disabled={isSubmitting}
                        className="w-full py-2.5 px-4 text-sm font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white transition-colors disabled:opacity-60"
                      >
                        {isSubmitting ? 'Creating Account...' : 'Register & Verify Email'}
                      </button>
                    </form>
                  </div>
                )}

                {mode === 'verify-email' && (
                  <div className="space-y-4">
                    <button
                      type="button"
                      onClick={() => {
                        resetError();
                        setMode('login');
                      }}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      Back to Sign In
                    </button>

                    <div className="space-y-1">
                      <h2 className="font-display text-2xl font-semibold tracking-tight">Verify Email Address</h2>
                      <p className="text-sm text-slate-600 dark:text-slate-400">
                        Confirm ownership of <span className="font-medium text-slate-900 dark:text-slate-100">{email}</span>.
                      </p>
                    </div>

                    {verificationPreview && (
                      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3.5 text-xs space-y-1">
                        <p className="font-medium text-slate-700 dark:text-slate-300">Verification Code Dispatch</p>
                        <p className="text-slate-600 dark:text-slate-400">
                          Code:{' '}
                          <span className="font-mono tabular-nums font-semibold text-blue-600 dark:text-blue-400">
                            {verificationPreview}
                          </span>
                        </p>
                      </div>
                    )}

                    <form onSubmit={handleVerifyEmailSubmit} className="space-y-4">
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        required
                        value={verificationCode}
                        onChange={(e) => setVerificationCode(e.target.value.replace(/\D/g, ''))}
                        placeholder="6-digit verification code"
                        className="w-full px-3 py-2.5 text-base font-mono tabular-nums tracking-widest rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
                      />

                      <div className="flex items-center gap-3">
                        <button
                          type="submit"
                          disabled={isSubmitting || verificationCode.length !== 6}
                          className="flex-1 py-2.5 px-4 text-sm font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white transition-colors disabled:opacity-60"
                        >
                          {isSubmitting ? 'Verifying...' : 'Verify Email'}
                        </button>
                        <button
                          type="button"
                          disabled={isSubmitting || !email}
                          onClick={handleResendCode}
                          className="py-2.5 px-4 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
                        >
                          Resend
                        </button>
                      </div>
                    </form>
                  </div>
                )}

                {mode === 'forgot-password' && (
                  <div className="space-y-4">
                    <button
                      type="button"
                      onClick={() => {
                        resetError();
                        setMode('login');
                      }}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      Back to Sign In
                    </button>

                    <div className="space-y-1">
                      <h2 className="font-display text-2xl font-semibold tracking-tight">Reset Password</h2>
                      <p className="text-sm text-slate-600 dark:text-slate-400">
                        Request a time-limited security token to recover your account.
                      </p>
                    </div>

                    <form onSubmit={handleForgotPasswordSubmit} className="space-y-4">
                      <input
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="operator@robotrust.io"
                        className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
                      />

                      <button
                        type="submit"
                        disabled={isSubmitting}
                        className="w-full py-2.5 px-4 text-sm font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white transition-colors disabled:opacity-60"
                      >
                        {isSubmitting ? 'Generating Token...' : 'Issue Reset Token'}
                      </button>
                    </form>
                  </div>
                )}

                {mode === 'reset-password' && (
                  <div className="space-y-4">
                    <button
                      type="button"
                      onClick={() => {
                        resetError();
                        setMode('login');
                      }}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      Back to Sign In
                    </button>

                    <div className="space-y-1">
                      <h2 className="font-display text-2xl font-semibold tracking-tight">Set New Password</h2>
                      <p className="text-sm text-slate-600 dark:text-slate-400">
                        Paste your reset token and configure a compliant password.
                      </p>
                    </div>

                    {resetTokenPreview && (
                      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3.5 text-xs space-y-1">
                        <p className="font-medium text-slate-700 dark:text-slate-300">Password Reset Token</p>
                        <p className="font-mono tabular-nums break-all text-blue-600 dark:text-blue-400">
                          {resetTokenPreview}
                        </p>
                        <button
                          type="button"
                          onClick={() => setResetToken(resetTokenPreview)}
                          className="text-xs font-medium underline"
                        >
                          Autofill token
                        </button>
                      </div>
                    )}

                    <form onSubmit={handleResetPasswordSubmit} className="space-y-3.5">
                      <input
                        type="text"
                        required
                        value={resetToken}
                        onChange={(e) => setResetToken(e.target.value)}
                        placeholder="Paste reset token"
                        className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
                      />
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="Create new password"
                        className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
                      />

                      <PasswordStrengthMeter password={newPassword} />

                      <button
                        type="submit"
                        disabled={isSubmitting}
                        className="w-full py-2.5 px-4 text-sm font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white transition-colors disabled:opacity-60"
                      >
                        {isSubmitting ? 'Updating Password...' : 'Confirm Password Reset'}
                      </button>
                    </form>
                  </div>
                )}
              </>
            )}
          </div>
        </div>

        <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 border-t border-slate-200 dark:border-slate-800 pt-4">
          <span>RoboTrust Platform</span>
          <span>Scrypt + JWT + TOTP Protected</span>
        </div>
      </div>
    </div>
  );
}

function PasswordStrengthMeter({ password, compact = false }: { password: string; compact?: boolean }) {
  const score = PASSWORD_CHECKS.reduce((acc, r) => acc + (r.test(password) ? 1 : 0), 0);
  const strengthLabel =
    score <= 1 ? 'Weak' : score <= 3 ? 'Moderate' : score === 4 ? 'Strong' : 'Enterprise Grade';
  const barColor =
    score <= 1
      ? 'bg-rose-500'
      : score <= 3
        ? 'bg-amber-500'
        : score === 4
          ? 'bg-blue-500'
          : 'bg-emerald-500';

  return (
    <div className="space-y-2 pt-1.5">
      <div className="flex items-center justify-between text-xs">
        <span className="text-slate-500 dark:text-slate-400">Password Strength</span>
        <span className="font-medium text-slate-700 dark:text-slate-300 tabular-nums">{strengthLabel}</span>
      </div>
      <div className="grid grid-cols-5 gap-1">
        {Array.from({ length: 5 }).map((_, idx) => (
          <div
            key={idx}
            className={`h-1.5 rounded-full transition-colors ${
              idx < score ? barColor : 'bg-slate-200 dark:bg-slate-800'
            }`}
          />
        ))}
      </div>
      {!compact && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 pt-0.5">
          {PASSWORD_CHECKS.map((rule) => {
            const passed = rule.test(password);
            return (
              <div
                key={rule.label}
                className={`flex items-center gap-1.5 text-xs ${
                  passed ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <Check className={`w-3.5 h-3.5 shrink-0 ${passed ? 'opacity-100' : 'opacity-35'}`} />
                <span>{rule.label}</span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
