import { ShieldCheck, Users, KeyRound, ScrollText, ArrowRight, CheckCircle2, Lock } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { PermissionKeys } from '../../types/auth.types';

export type Module1Tab = 'overview' | 'users' | 'sessions' | 'audit' | 'profile';

interface AccessOverviewViewProps {
  onNavigate: (tab: Module1Tab) => void;
}

export function AccessOverviewView({ onNavigate }: AccessOverviewViewProps) {
  const { user, hasPermission } = useAuth();
  if (!user) return null;

  const canManageUsers = hasPermission(PermissionKeys.USERS_READ);
  const canReadAudit = hasPermission(PermissionKeys.AUDIT_READ);

  return (
    <div className="space-y-8">
      {/* Identity Header Summary */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span>Identity Governance</span>
              <span aria-hidden="true">·</span>
              <span>{user.department}</span>
              <span aria-hidden="true">·</span>
              <span>{user.roleLabel}</span>
            </div>
            <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
              Welcome, {user.fullName}
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 max-w-2xl">
              Your session is protected by rotating JWT credentials, CSRF header verification, and normalized 6-tier role-based permissions.
            </p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('sessions')}
              className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
            >
              Manage MFA &amp; Sessions
            </button>
            {canManageUsers && (
              <button
                type="button"
                onClick={() => onNavigate('users')}
                className="px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white transition-colors whitespace-nowrap"
              >
                Open User Directory
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Security Posture Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Assigned Role</span>
            <ShieldCheck className="w-4 h-4 text-blue-600 dark:text-blue-400" />
          </div>
          <p className="text-lg font-semibold text-slate-900 dark:text-slate-100">{user.roleLabel}</p>
          <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {user.permissions.length} active capability grants
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Multi-Factor Auth</span>
            <KeyRound className="w-4 h-4 text-slate-400" />
          </div>
          <p className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            {user.mfaEnabled ? 'TOTP Active' : 'Not Enrolled'}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {user.mfaEnabled ? 'Protected by 6-digit authenticator' : 'Recommended for elevated roles'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Email Verification</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <p className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            {user.isEmailVerified ? 'Verified' : 'Pending'}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{user.email}</p>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Brute-Force Protection</span>
            <Lock className="w-4 h-4 text-slate-400" />
          </div>
          <p className="text-lg font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
            {user.failedLoginAttempts} / 5 Failures
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Auto-lock triggers at 5 failed attempts
          </p>
        </div>
      </div>

      {/* Effective Permissions Matrix */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Effective Role Permissions
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Server-enforced capabilities granted to {user.roleLabel}
            </p>
          </div>
        </div>

        <div className="p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {user.permissions.map((perm) => (
            <div
              key={perm}
              className="flex items-center justify-between px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50"
            >
              <span className="font-mono text-xs text-slate-700 dark:text-slate-300">{perm}</span>
              <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400">Granted</span>
            </div>
          ))}
        </div>
      </div>

      {/* Quick Action Directory */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <button
          type="button"
          onClick={() => onNavigate('sessions')}
          className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 hover:border-blue-600/50 transition-colors group"
        >
          <div className="flex items-center justify-between">
            <KeyRound className="w-5 h-5 text-blue-600 dark:text-blue-400" />
            <ArrowRight className="w-4 h-4 text-slate-400 group-hover:translate-x-0.5 transition-transform" />
          </div>
          <h3 className="mt-3 text-sm font-semibold text-slate-900 dark:text-slate-100">
            Active Sessions &amp; MFA
          </h3>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
            Inspect active tokens, revoke remote devices, and enroll TOTP two-factor authentication.
          </p>
        </button>

        {canManageUsers && (
          <button
            type="button"
            onClick={() => onNavigate('users')}
            className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 hover:border-blue-600/50 transition-colors group"
          >
            <div className="flex items-center justify-between">
              <Users className="w-5 h-5 text-blue-600 dark:text-blue-400" />
              <ArrowRight className="w-4 h-4 text-slate-400 group-hover:translate-x-0.5 transition-transform" />
            </div>
            <h3 className="mt-3 text-sm font-semibold text-slate-900 dark:text-slate-100">
              Team &amp; RBAC Directory
            </h3>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
              Provision engineers, assign 6-tier roles, and manage account lock states.
            </p>
          </button>
        )}

        {canReadAudit && (
          <button
            type="button"
            onClick={() => onNavigate('audit')}
            className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 hover:border-blue-600/50 transition-colors group"
          >
            <div className="flex items-center justify-between">
              <ScrollText className="w-5 h-5 text-blue-600 dark:text-blue-400" />
              <ArrowRight className="w-4 h-4 text-slate-400 group-hover:translate-x-0.5 transition-transform" />
            </div>
            <h3 className="mt-3 text-sm font-semibold text-slate-900 dark:text-slate-100">
              Security Audit Trail
            </h3>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
              Review authentication events, permission denials, and administrative changes.
            </p>
          </button>
        )}
      </div>
    </div>
  );
}
