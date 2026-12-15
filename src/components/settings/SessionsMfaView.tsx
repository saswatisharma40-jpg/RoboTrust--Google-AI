import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { KeyRound, Laptop, Trash2, Copy, Check, ShieldAlert, Lock } from 'lucide-react';
import { authApi } from '../../services/authApi';
import { ApiClientError } from '../../services/apiClient';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { TableSkeleton } from '../common/Skeleton';
import type { MfaSetupResponse, SessionDTO } from '../../types/auth.types';

export function SessionsMfaView() {
  const { user, updateUser } = useAuth();
  const { pushToast } = useToast();

  const [sessions, setSessions] = useState<SessionDTO[]>([]);
  const [loadingSessions, setLoadingSessions] = useState(true);

  const [mfaSetup, setMfaSetup] = useState<MfaSetupResponse | null>(null);
  const [totpCode, setTotpCode] = useState('');
  const [disablePassword, setDisablePassword] = useState('');
  const [copiedSecret, setCopiedSecret] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [isBusy, setIsBusy] = useState(false);

  const loadSessions = useCallback(async () => {
    setLoadingSessions(true);
    try {
      const res = await authApi.listSessions();
      setSessions(res.sessions);
    } catch (err) {
      pushToast({
        title: 'Unable to load sessions',
        description: err instanceof ApiClientError ? err.message : 'Network error',
        variant: 'error',
      });
    } finally {
      setLoadingSessions(false);
    }
  }, [pushToast]);

  useEffect(() => {
    void loadSessions();
  }, [loadSessions]);

  async function handleRevokeSession(sessionId: string) {
    try {
      await authApi.revokeSession(sessionId);
      setSessions((prev) => prev.filter((s) => s.id !== sessionId));
      pushToast({
        title: 'Session terminated',
        description: 'The selected session token has been revoked.',
        variant: 'info',
      });
    } catch (err) {
      pushToast({
        title: 'Revoke failed',
        description: err instanceof ApiClientError ? err.message : 'Unable to revoke session',
        variant: 'error',
      });
    }
  }

  async function handleStartMfa() {
    setIsBusy(true);
    try {
      const setup = await authApi.beginMfaSetup();
      setMfaSetup(setup);
      setTotpCode('');
    } catch (err) {
      pushToast({
        title: 'MFA initialization failed',
        description: err instanceof ApiClientError ? err.message : 'Unable to generate TOTP secret',
        variant: 'error',
      });
    } finally {
      setIsBusy(false);
    }
  }

  async function handleVerifyMfa(e: FormEvent) {
    e.preventDefault();
    setIsBusy(true);
    try {
      const res = await authApi.verifyMfaSetup(totpCode);
      updateUser(res.user);
      setMfaSetup(null);
      setTotpCode('');
      pushToast({
        title: 'Two-factor authentication enabled',
        description: 'TOTP verification is now required on sign in.',
        variant: 'success',
      });
    } catch (err) {
      pushToast({
        title: 'MFA verification failed',
        description: err instanceof ApiClientError ? err.message : 'Invalid authenticator code',
        variant: 'error',
      });
    } finally {
      setIsBusy(false);
    }
  }

  async function handleDisableMfa(e: FormEvent) {
    e.preventDefault();
    setIsBusy(true);
    try {
      const res = await authApi.disableMfa(disablePassword);
      updateUser(res.user);
      setDisablePassword('');
      pushToast({
        title: 'MFA disabled',
        description: 'Two-factor authentication has been turned off for your account.',
        variant: 'warning',
      });
    } catch (err) {
      pushToast({
        title: 'Unable to disable MFA',
        description: err instanceof ApiClientError ? err.message : 'Check your current password',
        variant: 'error',
      });
    } finally {
      setIsBusy(false);
    }
  }

  async function handleChangePassword(e: FormEvent) {
    e.preventDefault();
    setIsBusy(true);
    try {
      await authApi.changePassword({ currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      await loadSessions();
      pushToast({
        title: 'Password updated',
        description: 'Other remote sessions have been invalidated.',
        variant: 'success',
      });
    } catch (err) {
      pushToast({
        title: 'Password update failed',
        description: err instanceof ApiClientError ? err.message : 'Unable to update password',
        variant: 'error',
      });
    } finally {
      setIsBusy(false);
    }
  }

  function handleCopySecret(secret: string) {
    void navigator.clipboard.writeText(secret);
    setCopiedSecret(true);
    setTimeout(() => setCopiedSecret(false), 2000);
  }

  if (!user) return null;

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
          Sessions, Passwords &amp; Multi-Factor Auth
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Manage RFC-6238 TOTP authenticator protection, credentials, and active JWT sessions.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* TOTP MFA Panel */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Authenticator App (TOTP MFA)
                </h2>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Status:{' '}
                <span className={user.mfaEnabled ? 'text-emerald-600 dark:text-emerald-400 font-medium' : 'text-amber-600 dark:text-amber-400 font-medium'}>
                  {user.mfaEnabled ? 'Enabled' : 'Disabled'}
                </span>
              </p>
            </div>
          </div>

          {user.mfaEnabled ? (
            <form onSubmit={handleDisableMfa} className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
                <ShieldAlert className="w-4 h-4 text-amber-500 shrink-0" />
                <span>Enter your current password to disable two-factor authentication.</span>
              </div>
              <div className="flex flex-col sm:flex-row gap-2.5">
                <input
                  type="password"
                  required
                  value={disablePassword}
                  onChange={(e) => setDisablePassword(e.target.value)}
                  placeholder="Current password"
                  className="flex-1 px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
                />
                <button
                  type="submit"
                  disabled={isBusy}
                  className="px-4 py-2 text-sm font-medium rounded-lg border border-rose-300 dark:border-rose-800 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors whitespace-nowrap"
                >
                  Disable MFA
                </button>
              </div>
            </form>
          ) : mfaSetup ? (
            <form onSubmit={handleVerifyMfa} className="space-y-4 pt-2 border-t border-slate-200 dark:border-slate-800">
              <div className="space-y-2">
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  Add this Base32 key to Google Authenticator, Authy, or 1Password, then enter the generated 6-digit code below.
                </p>
                <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3 py-2">
                  <code className="font-mono text-xs text-slate-800 dark:text-slate-200 break-all">
                    {mfaSetup.secret}
                  </code>
                  <button
                    type="button"
                    onClick={() => handleCopySecret(mfaSetup.secret)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400 shrink-0"
                  >
                    {copiedSecret ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedSecret ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-2.5">
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  required
                  value={totpCode}
                  onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, ''))}
                  placeholder="6-digit code"
                  className="flex-1 px-3 py-2 text-sm font-mono tabular-nums tracking-widest rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
                />
                <button
                  type="submit"
                  disabled={isBusy || totpCode.length !== 6}
                  className="px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white transition-colors whitespace-nowrap disabled:opacity-60"
                >
                  Activate MFA
                </button>
              </div>
            </form>
          ) : (
            <button
              type="button"
              disabled={isBusy}
              onClick={() => void handleStartMfa()}
              className="px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white transition-colors"
            >
              Configure TOTP Authenticator
            </button>
          )}
        </div>

        {/* Change Password Panel */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Lock className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">Update Password</h2>
          </div>

          <form onSubmit={handleChangePassword} className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Current Password
              </label>
              <input
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                New Password
              </label>
              <input
                type="password"
                required
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="10+ chars, upper/lower/digit/symbol"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
              />
            </div>

            <button
              type="submit"
              disabled={isBusy}
              className="px-4 py-2 text-sm font-medium rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:opacity-90 transition-opacity disabled:opacity-60"
            >
              Rotate Password &amp; Revoke Other Sessions
            </button>
          </form>
        </div>
      </div>

      {/* Active Sessions Table */}
      <div className="space-y-3">
        <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">Active Sessions</h2>

        {loadingSessions ? (
          <TableSkeleton rows={3} columns={4} />
        ) : (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-4">Client / Device</th>
                  <th className="py-3 px-4">IP Address</th>
                  <th className="py-3 px-4">Mode</th>
                  <th className="py-3 px-4 text-right">Last Active</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-sm">
                {sessions.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2">
                        <Laptop className="w-4 h-4 text-slate-400 shrink-0" />
                        <span className="truncate max-w-xs text-slate-800 dark:text-slate-200">{s.userAgent}</span>
                      </div>
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-xs text-slate-600 dark:text-slate-400">
                      {s.ipAddress}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-400">
                      {s.isCurrent ? 'Current Session' : s.rememberMe ? 'Remember Me (30d)' : 'Standard (24h)'}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-slate-500 dark:text-slate-400">
                      {new Date(s.lastActiveAt).toLocaleString()}
                    </td>
                    <td className="py-3 px-4 text-right">
                      {!s.isCurrent ? (
                        <button
                          type="button"
                          onClick={() => void handleRevokeSession(s.id)}
                          className="inline-flex items-center gap-1 text-xs font-medium text-rose-600 dark:text-rose-400 hover:underline"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Revoke</span>
                        </button>
                      ) : (
                        <span className="text-xs text-emerald-600 dark:text-emerald-400 font-medium">Active</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
