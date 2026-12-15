import { useCallback, useEffect, useState } from 'react';
import { Bell, AlertOctagon, AlertTriangle, CheckCircle2, Check } from 'lucide-react';
import { fleetApi } from '../../services/fleetApi';
import { ApiClientError } from '../../services/apiClient';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { TableSkeleton } from '../common/Skeleton';
import { PermissionKeys } from '../../types/auth.types';
import type { FaultRecord, NotificationItem } from '../../types/fleet.types';

interface NotificationsViewProps {
  onSyncUnreadCount: (count: number) => void;
}

type FilterTab = 'all' | 'unread' | 'critical' | 'warning' | 'resolved';

export function NotificationsView({ onSyncUnreadCount }: NotificationsViewProps) {
  const { hasPermission } = useAuth();
  const { pushToast } = useToast();
  const canManageAlerts = hasPermission(PermissionKeys.ALERTS_MANAGE);

  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [faults, setFaults] = useState<FaultRecord[]>([]);
  const [filter, setFilter] = useState<FilterTab>('all');
  const [isLoading, setIsLoading] = useState(true);

  const loadData = useCallback(async () => {
    setIsLoading(true);
    try {
      const [notRes, fltRes] = await Promise.all([fleetApi.listNotifications(), fleetApi.listFaults()]);
      setNotifications(notRes.notifications);
      setFaults(fltRes.faults);
      onSyncUnreadCount(notRes.notifications.filter((n) => !n.isRead).length);
    } catch (err) {
      pushToast({
        title: 'Unable to load alerts',
        description: err instanceof ApiClientError ? err.message : 'Network error',
        variant: 'error',
      });
    } finally {
      setIsLoading(false);
    }
  }, [onSyncUnreadCount, pushToast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function handleMarkRead(id: string) {
    try {
      await fleetApi.markNotificationRead(id);
      const next = notifications.map((n) => (n.id === id ? { ...n, isRead: true } : n));
      setNotifications(next);
      onSyncUnreadCount(next.filter((n) => !n.isRead).length);
    } catch {
      // ignore
    }
  }

  async function handleMarkAllRead() {
    try {
      await fleetApi.markAllNotificationsRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      onSyncUnreadCount(0);
      pushToast({ title: 'All notifications marked as read', variant: 'info' });
    } catch {
      // ignore
    }
  }

  async function handleResolveFault(fault: FaultRecord, status: 'ACKNOWLEDGED' | 'RESOLVED') {
    try {
      const res = await fleetApi.updateFaultStatus(fault.id, status);
      setFaults((prev) => prev.map((f) => (f.id === fault.id ? res.fault : f)));
      pushToast({
        title: `Fault ${res.fault.code} ${status.toLowerCase()}`,
        variant: status === 'RESOLVED' ? 'success' : 'info',
      });
    } catch (err) {
      pushToast({
        title: 'Update failed',
        description: err instanceof ApiClientError ? err.message : 'Unable to update fault',
        variant: 'error',
      });
    }
  }

  const unreadCount = notifications.filter((n) => !n.isRead).length;
  const criticalCount = notifications.filter((n) => n.severity === 'CRITICAL').length;
  const warningCount = notifications.filter((n) => n.severity === 'WARNING').length;
  const resolvedFaults = faults.filter((f) => f.status === 'RESOLVED');

  const filteredNotifications = notifications.filter((n) => {
    if (filter === 'unread') return !n.isRead;
    if (filter === 'critical') return n.severity === 'CRITICAL';
    if (filter === 'warning') return n.severity === 'WARNING';
    if (filter === 'resolved') return n.isRead;
    return true;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Notification Center &amp; Fault Ledger
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 tabular-nums">
            {unreadCount} unread · {criticalCount} critical · {warningCount} warning · {resolvedFaults.length} resolved faults
          </p>
        </div>

        <button
          type="button"
          disabled={unreadCount === 0}
          onClick={() => void handleMarkAllRead()}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 transition-colors shrink-0"
        >
          <Check className="w-3.5 h-3.5" />
          <span>Mark All Read</span>
        </button>
      </div>

      {/* Filter Tabs */}
      <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 w-fit">
        {[
          { id: 'all', label: 'All Alerts' },
          { id: 'unread', label: `Unread (${unreadCount})` },
          { id: 'critical', label: `Critical (${criticalCount})` },
          { id: 'warning', label: `Warning (${warningCount})` },
          { id: 'resolved', label: 'Acknowledged' },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id as FilterTab)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              filter === tab.id
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {isLoading ? (
        <TableSkeleton rows={5} columns={4} />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Notifications Feed */}
          <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-200 dark:divide-slate-800">
            {filteredNotifications.length === 0 ? (
              <div className="p-10 text-center text-sm text-slate-500">No notifications in this category.</div>
            ) : (
              filteredNotifications.map((n) => {
                const Icon =
                  n.severity === 'CRITICAL' ? AlertOctagon : n.severity === 'WARNING' ? AlertTriangle : Bell;
                const iconColor =
                  n.severity === 'CRITICAL'
                    ? 'text-rose-600 dark:text-rose-400'
                    : n.severity === 'WARNING'
                      ? 'text-amber-600 dark:text-amber-400'
                      : 'text-blue-600 dark:text-blue-400';

                return (
                  <div
                    key={n.id}
                    className={`p-4 flex items-start justify-between gap-4 ${
                      n.isRead ? 'opacity-75' : 'bg-blue-50/30 dark:bg-blue-950/15'
                    }`}
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <Icon className={`w-4 h-4 shrink-0 mt-0.5 ${iconColor}`} />
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-2 text-xs">
                          <span className="font-semibold text-slate-900 dark:text-slate-100">{n.title}</span>
                          {!n.isRead && <span className="text-blue-600 dark:text-blue-400 font-medium">· New</span>}
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-400">{n.message}</p>
                        <p className="font-mono tabular-nums text-[11px] text-slate-400">
                          {n.channel} · {new Date(n.createdAt).toLocaleString()}
                        </p>
                      </div>
                    </div>

                    {!n.isRead && (
                      <button
                        type="button"
                        onClick={() => void handleMarkRead(n.id)}
                        className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline shrink-0"
                      >
                        Mark read
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {/* Active & Resolved Faults */}
          <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 h-fit">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">Active &amp; Resolved Faults</h2>
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {faults.map((f) => (
                <div key={f.id} className="py-3 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                      {f.code} · {f.robotName}
                    </span>
                    <span
                      className={`font-medium ${
                        f.status === 'RESOLVED'
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : f.severity === 'CRITICAL'
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-amber-600 dark:text-amber-400'
                      }`}
                    >
                      {f.status}
                    </span>
                  </div>
                  <p className="text-slate-600 dark:text-slate-400">{f.description}</p>
                  {canManageAlerts && f.status !== 'RESOLVED' && (
                    <div className="flex items-center gap-2 pt-1">
                      {f.status === 'OPEN' && (
                        <button
                          type="button"
                          onClick={() => void handleResolveFault(f, 'ACKNOWLEDGED')}
                          className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          Acknowledge
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void handleResolveFault(f, 'RESOLVED')}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-600 text-white hover:bg-emerald-700"
                      >
                        <CheckCircle2 className="w-3 h-3" />
                        <span>Resolve Fault</span>
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
