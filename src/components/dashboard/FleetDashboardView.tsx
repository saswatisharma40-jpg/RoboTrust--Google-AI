import { useCallback, useEffect, useState } from 'react';
import {
  Bot,
  CheckCircle2,
  AlertOctagon,
  WifiOff,
  Activity,
  BatteryCharging,
  BrainCircuit,
  Wrench,
  BellRing,
  RefreshCw,
  ArrowUpRight,
} from 'lucide-react';
import { fleetApi } from '../../services/fleetApi';
import { ApiClientError } from '../../services/apiClient';
import { CardSkeleton } from '../common/Skeleton';
import {
  AreaTrendChart,
  DepartmentBarChart,
  DonutDistributionChart,
  MaintenanceTimelineChart,
} from '../charts/FleetCharts';
import type { FleetAnalyticsBundle } from '../../types/fleet.types';
import type { AppTab } from '../common/CommandPalette';

interface FleetDashboardViewProps {
  onNavigate: (tab: AppTab, robotId?: string) => void;
  onSyncUnreadCount: (count: number) => void;
}

export function FleetDashboardView({ onNavigate, onSyncUnreadCount }: FleetDashboardViewProps) {
  const [bundle, setBundle] = useState<FleetAnalyticsBundle | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await fleetApi.getDashboard();
      setBundle(data);
      onSyncUnreadCount(data.kpis.unreadNotifications);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to load fleet dashboard');
    } finally {
      setIsLoading(false);
    }
  }, [onSyncUnreadCount]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  if (isLoading) {
    return (
      <div className="space-y-6">
        <CardSkeleton count={4} />
        <CardSkeleton count={4} />
      </div>
    );
  }

  if (error || !bundle) {
    return (
      <div className="rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 p-6 space-y-3">
        <p className="text-sm font-medium text-rose-700 dark:text-rose-300">{error || 'Dashboard unavailable'}</p>
        <button
          type="button"
          onClick={() => void loadDashboard()}
          className="px-4 py-2 text-xs font-medium rounded-lg bg-rose-600 text-white hover:bg-rose-700"
        >
          Retry
        </button>
      </div>
    );
  }

  const { kpis } = bundle;

  const kpiCards = [
    {
      label: 'Total Robots',
      value: String(kpis.totalRobots),
      sub: `${kpis.faultyRobots} warning/faulty`,
      icon: Bot,
      gradient: 'from-blue-500/10 via-transparent to-transparent',
      accent: 'text-blue-600 dark:text-blue-400',
      onClick: () => onNavigate('robots'),
    },
    {
      label: 'Healthy Robots',
      value: String(kpis.healthyRobots),
      sub: `${kpis.totalRobots > 0 ? Math.round((kpis.healthyRobots / kpis.totalRobots) * 100) : 0}% nominal`,
      icon: CheckCircle2,
      gradient: 'from-emerald-500/10 via-transparent to-transparent',
      accent: 'text-emerald-600 dark:text-emerald-400',
      onClick: () => onNavigate('robots'),
    },
    {
      label: 'Critical Robots',
      value: String(kpis.criticalRobots),
      sub: 'Immediate intervention',
      icon: AlertOctagon,
      gradient: 'from-rose-500/12 via-transparent to-transparent',
      accent: 'text-rose-600 dark:text-rose-400',
      onClick: () => onNavigate('ai-predictions'),
    },
    {
      label: 'Offline Robots',
      value: String(kpis.offlineRobots),
      sub: 'No heartbeat > 6h',
      icon: WifiOff,
      gradient: 'from-slate-500/10 via-transparent to-transparent',
      accent: 'text-slate-600 dark:text-slate-400',
      onClick: () => onNavigate('robots'),
    },
    {
      label: 'Fleet Health %',
      value: `${kpis.fleetHealthPct}%`,
      sub: 'Weighted 13-channel index',
      icon: Activity,
      gradient: 'from-cyan-500/10 via-transparent to-transparent',
      accent: 'text-cyan-600 dark:text-cyan-400',
      onClick: () => onNavigate('digital-twin'),
    },
    {
      label: 'Average Battery',
      value: `${kpis.avgBattery}%`,
      sub: 'Fleet state-of-charge',
      icon: BatteryCharging,
      gradient: 'from-emerald-500/10 via-transparent to-transparent',
      accent: 'text-emerald-600 dark:text-emerald-400',
      onClick: () => onNavigate('digital-twin'),
    },
    {
      label: 'AI Prediction Accuracy',
      value: `${kpis.predictionAccuracyPct}%`,
      sub: 'Mean diagnostic confidence',
      icon: BrainCircuit,
      gradient: 'from-indigo-500/10 via-transparent to-transparent',
      accent: 'text-indigo-600 dark:text-indigo-400',
      onClick: () => onNavigate('ai-predictions'),
    },
    {
      label: 'Maintenance Due',
      value: String(kpis.maintenanceDue),
      sub: 'Scheduled / overdue work',
      icon: Wrench,
      gradient: 'from-amber-500/10 via-transparent to-transparent',
      accent: 'text-amber-600 dark:text-amber-400',
      onClick: () => onNavigate('robots'),
    },
    {
      label: "Today's Alerts",
      value: String(kpis.todaysAlerts),
      sub: `${kpis.unreadNotifications} unread notifications`,
      icon: BellRing,
      gradient: 'from-rose-500/10 via-transparent to-transparent',
      accent: 'text-rose-600 dark:text-rose-400',
      onClick: () => onNavigate('notifications'),
    },
  ];

  return (
    <div className="space-y-8">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Executive Fleet Telemetry
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Real-time robotic health posture, AI failure forecasts, and multi-site maintenance readiness.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => void loadDashboard()}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('ai-predictions')}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white transition-colors"
          >
            <BrainCircuit className="w-3.5 h-3.5" />
            <span>Run AI Diagnostic</span>
          </button>
        </div>
      </div>

      {/* 9 Executive KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <button
              key={card.label}
              type="button"
              onClick={card.onClick}
              className={`text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-gradient-to-br ${card.gradient} bg-white dark:bg-slate-900 p-5 hover:border-blue-500/40 hover:-translate-y-0.5 transition-all duration-150 group`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">{card.label}</span>
                <Icon className={`w-4 h-4 ${card.accent}`} />
              </div>
              <div className="mt-2.5 flex items-baseline justify-between">
                <span className="font-mono tabular-nums text-2xl font-bold text-slate-900 dark:text-slate-100">
                  {card.value}
                </span>
                <ArrowUpRight className="w-4 h-4 text-slate-400 opacity-0 group-hover:opacity-100 transition-opacity" />
              </div>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{card.sub}</p>
            </button>
          );
        })}
      </div>

      {/* Row 1 Charts: Battery Trend & Health Trend */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">Battery Trend</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">Rolling fleet average state-of-charge (%)</p>
            </div>
            <span className="font-mono tabular-nums text-sm font-semibold text-emerald-600 dark:text-emerald-400">
              {kpis.avgBattery}% Avg
            </span>
          </div>
          <AreaTrendChart data={bundle.batteryTrend} strokeColor="#16A34A" primaryLabel="Battery" unit="%" />
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">Health Trend</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">Composite kinematic &amp; thermal reliability</p>
            </div>
            <span className="font-mono tabular-nums text-sm font-semibold text-blue-600 dark:text-blue-400">
              {kpis.fleetHealthPct}% Index
            </span>
          </div>
          <AreaTrendChart data={bundle.healthTrend} strokeColor="#2563EB" primaryLabel="Health" unit="%" />
        </div>
      </div>

      {/* Row 2 Charts: Fault Distribution, Robot Status, Department Comparison */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">Fault Distribution</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">Active &amp; historical faults by subsystem</p>
          </div>
          <DonutDistributionChart slices={bundle.faultDistribution} />
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">Robot Status</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">Operational readiness across fleet</p>
          </div>
          <DonutDistributionChart slices={bundle.robotStatusBreakdown} />
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">Department Comparison</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">Health (blue) vs. Battery (green)</p>
          </div>
          <DepartmentBarChart data={bundle.departmentComparison} />
        </div>
      </div>

      {/* Row 3 Charts: Prediction Accuracy & Sensor Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">Prediction Accuracy</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">Model confidence across recent diagnostics</p>
            </div>
            <span className="font-mono tabular-nums text-sm font-semibold text-indigo-600 dark:text-indigo-400">
              {kpis.predictionAccuracyPct}%
            </span>
          </div>
          <AreaTrendChart
            data={bundle.predictionAccuracyTrend}
            strokeColor="#4F46E5"
            primaryLabel="Confidence"
            unit="%"
          />
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">Sensor Activity</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">Average Motor Temp (°C) &amp; Network Latency (ms)</p>
          </div>
          <AreaTrendChart
            data={bundle.sensorActivity}
            strokeColor="#D97706"
            secondaryStrokeColor="#0EA5E9"
            primaryLabel="Motor Temp"
            secondaryLabel="Latency ms"
            unit="°C"
          />
        </div>
      </div>

      {/* Row 4: Maintenance Timeline & Recent Activity Timeline */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">Maintenance Timeline</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">Scheduled, active, and overdue work orders</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('robots')}
              className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
            >
              Manage Fleet
            </button>
          </div>
          <MaintenanceTimelineChart tasks={bundle.maintenanceTimeline} />
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">Recent Activity Timeline</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">Latest alerts, AI diagnostics, and security events</p>
          </div>
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {bundle.recentActivity.map((item) => (
              <div key={item.id} className="py-2.5 flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                    {item.title}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">{item.detail}</p>
                </div>
                <span className="font-mono tabular-nums text-[11px] text-slate-400 shrink-0">
                  {new Date(item.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
