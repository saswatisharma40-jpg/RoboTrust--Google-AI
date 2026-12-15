import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Building2, Palette, Bell, Shield, Users, ScrollText, Sun, Moon } from 'lucide-react';
import { fleetApi } from '../../services/fleetApi';
import { authApi } from '../../services/authApi';
import { ApiClientError } from '../../services/apiClient';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import type { ThemeMode } from '../../hooks/useTheme';
import { SessionsMfaView } from './SessionsMfaView';
import { UsersRbacView } from './UsersRbacView';
import { AuditLogsView } from './AuditLogsView';
import { PermissionKeys, type RoleName } from '../../types/auth.types';
import type { OrganizationSettings } from '../../types/fleet.types';

interface SettingsHubViewProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
}

type SettingsTab = 'organization' | 'appearance' | 'notifications' | 'security' | 'users' | 'audit';

export function SettingsHubView({ theme, onToggleTheme }: SettingsHubViewProps) {
  const { hasPermission } = useAuth();
  const { pushToast } = useToast();

  const canManageSettings = hasPermission(PermissionKeys.SETTINGS_MANAGE);
  const canReadUsers = hasPermission(PermissionKeys.USERS_READ);
  const canReadAudit = hasPermission(PermissionKeys.AUDIT_READ);

  const [activeTab, setActiveTab] = useState<SettingsTab>('organization');
  const [settings, setSettings] = useState<OrganizationSettings>({
    organizationName: 'RoboTrust Autonomous Operations',
    defaultTimezone: 'UTC',
    language: 'en-US',
    mfaEnforcement: 'optional',
    sessionTimeoutMinutes: '15',
    passwordMinLength: '10',
    alertEmailEnabled: true,
    alertPushEnabled: true,
  });
  const [roles, setRoles] = useState<Array<{ id: string; name: RoleName; displayName: string; description: string; permissionCount: number }>>([]);
  const [isSaving, setIsSaving] = useState(false);

  const loadSettings = useCallback(async () => {
    try {
      const res = await fleetApi.getSettings();
      setSettings(res.settings);
      if (canReadUsers) {
        const rolesRes = await authApi.listRoles();
        setRoles(rolesRes.roles);
      }
    } catch {
      // ignore initial
    }
  }, [canReadUsers]);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  async function handleSaveSettings(e?: FormEvent) {
    if (e) e.preventDefault();
    setIsSaving(true);
    try {
      const res = await fleetApi.updateSettings(settings);
      setSettings(res.settings);
      pushToast({
        title: 'Settings saved',
        description: 'Organization configuration updated across workspace.',
        variant: 'success',
      });
    } catch (err) {
      pushToast({
        title: 'Save failed',
        description: err instanceof ApiClientError ? err.message : 'Unable to save settings',
        variant: 'error',
      });
    } finally {
      setIsSaving(false);
    }
  }

  const allTabs: Array<{ id: SettingsTab; label: string; icon: typeof Building2; visible: boolean }> = [
    { id: 'organization', label: 'Organization', icon: Building2, visible: true },
    { id: 'appearance', label: 'Theme & Language', icon: Palette, visible: true },
    { id: 'notifications', label: 'Notifications', icon: Bell, visible: true },
    { id: 'security', label: 'Security & MFA', icon: Shield, visible: true },
    { id: 'users', label: 'Users & Roles', icon: Users, visible: canReadUsers },
    { id: 'audit', label: 'Audit Logs', icon: ScrollText, visible: canReadAudit },
  ];
  const tabs = allTabs.filter((t) => t.visible);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
          Platform Settings &amp; Governance
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Configure organization defaults, localization, notification channels, security policies, and RBAC roles.
        </p>
      </div>

      {/* Horizontal Settings Nav */}
      <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 w-fit">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 px-3 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                activeTab === tab.id
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {activeTab === 'organization' && (
        <form
          onSubmit={handleSaveSettings}
          className="max-w-2xl rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4"
        >
          <h2 className="text-base font-semibold">Organization Profile &amp; Security Policy</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Organization Name
              </label>
              <input
                type="text"
                disabled={!canManageSettings}
                value={settings.organizationName}
                onChange={(e) => setSettings({ ...settings, organizationName: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 disabled:opacity-60"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Default Timezone
              </label>
              <select
                disabled={!canManageSettings}
                value={settings.defaultTimezone}
                onChange={(e) => setSettings({ ...settings, defaultTimezone: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 disabled:opacity-60"
              >
                <option value="UTC">UTC (Coordinated Universal Time)</option>
                <option value="America/Los_Angeles">America / Los Angeles (PT)</option>
                <option value="America/New_York">America / New York (ET)</option>
                <option value="Europe/Berlin">Europe / Berlin (CET)</option>
                <option value="Asia/Tokyo">Asia / Tokyo (JST)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                MFA Enforcement
              </label>
              <select
                disabled={!canManageSettings}
                value={settings.mfaEnforcement}
                onChange={(e) => setSettings({ ...settings, mfaEnforcement: e.target.value as 'optional' | 'required' })}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 disabled:opacity-60"
              >
                <option value="optional">Optional per user</option>
                <option value="required">Required for elevated roles</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Access Token Timeout (Minutes)
              </label>
              <input
                type="number"
                disabled={!canManageSettings}
                value={settings.sessionTimeoutMinutes}
                onChange={(e) => setSettings({ ...settings, sessionTimeoutMinutes: e.target.value })}
                className="w-full px-3 py-2 font-mono rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 disabled:opacity-60"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Minimum Password Length
              </label>
              <input
                type="number"
                min={10}
                max={32}
                disabled={!canManageSettings}
                value={settings.passwordMinLength}
                onChange={(e) => setSettings({ ...settings, passwordMinLength: e.target.value })}
                className="w-full px-3 py-2 font-mono rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 disabled:opacity-60"
              />
            </div>
          </div>

          {canManageSettings && (
            <button
              type="submit"
              disabled={isSaving}
              className="px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white transition-colors disabled:opacity-60"
            >
              {isSaving ? 'Saving...' : 'Save Organization Settings'}
            </button>
          )}
        </form>
      )}

      {activeTab === 'appearance' && (
        <div className="max-w-2xl rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold">Interface Theme</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Switch between calibrated dark slate and crisp daylight contrast.
              </p>
            </div>
            <button
              type="button"
              onClick={onToggleTheme}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              <span>{theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}</span>
            </button>
          </div>

          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Platform Language &amp; Locale
            </label>
            <div className="flex flex-col sm:flex-row gap-3">
              <select
                disabled={!canManageSettings}
                value={settings.language}
                onChange={(e) => setSettings({ ...settings, language: e.target.value })}
                className="flex-1 px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 disabled:opacity-60"
              >
                <option value="en-US">English (United States)</option>
                <option value="de-DE">Deutsch (Germany)</option>
                <option value="ja-JP">日本語 (Japan)</option>
                <option value="es-ES">Español (Spain)</option>
              </select>
              {canManageSettings && (
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => void handleSaveSettings()}
                  className="px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white"
                >
                  Apply Locale
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'notifications' && (
        <div className="max-w-2xl rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
          <h2 className="text-base font-semibold">Alert Dispatch Preferences</h2>
          <label className="flex items-center justify-between py-2 border-b border-slate-200 dark:border-slate-800 cursor-pointer">
            <div>
              <p className="text-sm font-medium">Critical Email Alerts</p>
              <p className="text-xs text-slate-500">Dispatch immediate email alerts when failure probability exceeds 75%.</p>
            </div>
            <input
              type="checkbox"
              disabled={!canManageSettings}
              checked={settings.alertEmailEnabled}
              onChange={(e) => setSettings({ ...settings, alertEmailEnabled: e.target.checked })}
              className="rounded border-slate-300 text-blue-600 w-4 h-4"
            />
          </label>
          <label className="flex items-center justify-between py-2 cursor-pointer">
            <div>
              <p className="text-sm font-medium">Push Telemetry Alerts</p>
              <p className="text-xs text-slate-500">Deliver live browser &amp; operator console warnings for offline units.</p>
            </div>
            <input
              type="checkbox"
              disabled={!canManageSettings}
              checked={settings.alertPushEnabled}
              onChange={(e) => setSettings({ ...settings, alertPushEnabled: e.target.checked })}
              className="rounded border-slate-300 text-blue-600 w-4 h-4"
            />
          </label>
          {canManageSettings && (
            <button
              type="button"
              disabled={isSaving}
              onClick={() => void handleSaveSettings()}
              className="px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white"
            >
              Save Preferences
            </button>
          )}
        </div>
      )}

      {activeTab === 'security' && <SessionsMfaView />}

      {activeTab === 'users' && (
        <div className="space-y-8">
          <UsersRbacView />
          {roles.length > 0 && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
              <h2 className="text-base font-semibold">6-Tier Role &amp; Permission Catalog</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {roles.map((r) => (
                  <div key={r.id} className="rounded-lg border border-slate-200 dark:border-slate-800 p-4 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold">{r.displayName}</span>
                      <span className="font-mono tabular-nums text-xs text-blue-600 dark:text-blue-400">
                        {r.permissionCount} grants
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">{r.description}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {activeTab === 'audit' && <AuditLogsView />}
    </div>
  );
}
