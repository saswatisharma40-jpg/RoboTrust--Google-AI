import { useCallback, useEffect, useState } from 'react';
import { FileDown, FileSpreadsheet, FileText, ShieldCheck } from 'lucide-react';
import { fleetApi } from '../../services/fleetApi';
import { ApiClientError } from '../../services/apiClient';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { TableSkeleton } from '../common/Skeleton';
import { DepartmentBarChart } from '../charts/FleetCharts';
import { exportBrandedPdfReport, exportToCsv, exportToExcel } from '../../utils/exportUtils';
import { PermissionKeys } from '../../types/auth.types';
import type { FleetAnalyticsBundle, ReportRecord } from '../../types/fleet.types';

type ReportKind = 'ROBOT' | 'MAINTENANCE' | 'FAULT' | 'ANALYTICS';

export function ReportsView() {
  const { hasPermission } = useAuth();
  const { pushToast } = useToast();
  const canExport = hasPermission(PermissionKeys.REPORTS_EXPORT);

  const [reportType, setReportType] = useState<ReportKind>('ROBOT');
  const [orgName, setOrgName] = useState('RoboTrust Autonomous Operations');
  const [dashboard, setDashboard] = useState<FleetAnalyticsBundle | null>(null);
  const [reports, setReports] = useState<ReportRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isExporting, setIsExporting] = useState(false);

  const loadData = useCallback(async () => {
    setIsLoading(true);
    try {
      const [dash, repRes, settingsRes] = await Promise.all([
        fleetApi.getDashboard(),
        fleetApi.listReports(),
        fleetApi.getSettings(),
      ]);
      setDashboard(dash);
      setReports(repRes.reports);
      setOrgName(settingsRes.settings.organizationName);
    } catch (err) {
      pushToast({
        title: 'Unable to load reports',
        description: err instanceof ApiClientError ? err.message : 'Network error',
        variant: 'error',
      });
    } finally {
      setIsLoading(false);
    }
  }, [pushToast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function handleGenerate(format: 'PDF' | 'EXCEL' | 'CSV') {
    if (!dashboard) return;
    setIsExporting(true);
    try {
      let title = '';
      let headers: string[] = [];
      let rows: Array<Array<string | number | boolean | null>> = [];

      if (reportType === 'ROBOT') {
        title = 'Robotic Fleet Health & Readiness Report';
        const res = await fleetApi.listRobots({ pageSize: 100 });
        headers = ['Serial', 'Name', 'Department', 'Status', 'Health %', 'Battery %', 'Runtime Hrs'];
        rows = res.robots.map((r) => [r.serialCode, r.name, r.department, r.status, r.healthScore, r.batteryLevel, r.runtimeHours]);
      } else if (reportType === 'MAINTENANCE') {
        title = 'Predictive & Preventive Maintenance Ledger';
        const res = await fleetApi.listMaintenance();
        headers = ['Robot', 'Task', 'Type', 'Priority', 'Status', 'Scheduled'];
        rows = res.tasks.map((m) => [m.robotName || m.robotId, m.title, m.maintenanceType, m.priority, m.status, m.scheduledDate]);
      } else if (reportType === 'FAULT') {
        title = 'Robotic Fault & Anomaly Audit Report';
        const res = await fleetApi.listFaults();
        headers = ['Code', 'Robot', 'Subsystem', 'Severity', 'Status', 'Detected'];
        rows = res.faults.map((f) => [f.code, f.robotName || f.robotId, f.subsystem, f.severity, f.status, f.detectedAt.slice(0, 10)]);
      } else {
        title = 'AI Predictive Analytics & Confidence Report';
        const res = await fleetApi.listPredictions();
        headers = ['Robot', 'Risk', 'RUL (Days)', 'Fail Prob %', 'Confidence %', 'Root Cause'];
        rows = res.predictions.map((p) => [
          p.robotName || p.robotId,
          p.riskLevel,
          p.remainingUsefulLifeDays,
          p.failureProbabilityPct,
          p.confidencePct,
          p.rootCause,
        ]);
      }

      const fileBase = `robotrust-${reportType.toLowerCase()}-${new Date().toISOString().slice(0, 10)}`;

      if (format === 'CSV') {
        exportToCsv(`${fileBase}.csv`, headers, rows);
      } else if (format === 'EXCEL') {
        exportToExcel(`${fileBase}.xls`, reportType, headers, rows);
      } else {
        exportBrandedPdfReport({
          filename: `${fileBase}.pdf`,
          organizationName: orgName,
          title,
          subtitle: `Prepared for ${orgName} · ${rows.length} verified records`,
          kpis: [
            { label: 'Total Robots', value: String(dashboard.kpis.totalRobots) },
            { label: 'Fleet Health', value: `${dashboard.kpis.fleetHealthPct}%` },
            { label: 'Avg Battery', value: `${dashboard.kpis.avgBattery}%` },
            { label: 'AI Accuracy', value: `${dashboard.kpis.predictionAccuracyPct}%` },
          ],
          chartTitle: 'Department Health Score Comparison (%)',
          chartBars: dashboard.departmentComparison.map((d) => ({
            label: d.department,
            value: d.healthScore,
          })),
          headers,
          rows,
        });
      }

      const saved = await fleetApi.createReportRecord({
        reportType,
        format,
        title,
        rowCount: rows.length,
      });
      setReports((prev) => [saved.report, ...prev]);

      pushToast({
        title: `${format} report generated`,
        description: `Downloaded ${title} (${rows.length} rows).`,
        variant: 'success',
      });
    } catch (err) {
      pushToast({
        title: 'Report generation failed',
        description: err instanceof ApiClientError ? err.message : 'Error',
        variant: 'error',
      });
    } finally {
      setIsExporting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
          Enterprise Reports &amp; Exports
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Generate branded PDF documents with embedded charts, Excel workbooks, and sanitized CSV exports.
        </p>
      </div>

      {/* Report Builder & Branded Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
          <div className="space-y-2">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">Report Dataset</label>
            <div className="grid grid-cols-2 gap-2">
              {([
                ['ROBOT', 'Robot Fleet'],
                ['MAINTENANCE', 'Maintenance'],
                ['FAULT', 'Fault Ledger'],
                ['ANALYTICS', 'AI Analytics'],
              ] as Array<[ReportKind, string]>).map(([kind, label]) => (
                <button
                  key={kind}
                  type="button"
                  onClick={() => setReportType(kind)}
                  className={`px-3 py-2 text-xs font-medium rounded-lg border transition-colors ${
                    reportType === kind
                      ? 'border-blue-600 bg-blue-600/10 text-blue-700 dark:text-blue-400'
                      : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
            <p className="text-xs font-medium text-slate-700 dark:text-slate-300">Export Format</p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <button
                type="button"
                disabled={!canExport || isExporting}
                onClick={() => void handleGenerate('PDF')}
                className="inline-flex items-center justify-center gap-2 px-3 py-2.5 text-xs font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white disabled:opacity-50 transition-colors"
              >
                <FileText className="w-4 h-4" />
                <span>Export PDF</span>
              </button>
              <button
                type="button"
                disabled={!canExport || isExporting}
                onClick={() => void handleGenerate('EXCEL')}
                className="inline-flex items-center justify-center gap-2 px-3 py-2.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 transition-colors"
              >
                <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                <span>Excel</span>
              </button>
              <button
                type="button"
                disabled={!canExport || isExporting}
                onClick={() => void handleGenerate('CSV')}
                className="inline-flex items-center justify-center gap-2 px-3 py-2.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 transition-colors"
              >
                <FileDown className="w-4 h-4 text-blue-600" />
                <span>CSV</span>
              </button>
            </div>
            {!canExport && (
              <p className="text-xs text-amber-600 dark:text-amber-400">
                Your current role does not hold report export permissions.
              </p>
            )}
          </div>
        </div>

        {/* Branded PDF Preview Card */}
        <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="bg-slate-950 text-white px-6 py-4 flex items-center justify-between border-b-2 border-blue-600">
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="w-5 h-5 text-blue-500" />
              <div>
                <p className="font-display text-sm font-bold">RoboTrust</p>
                <p className="text-[11px] text-slate-400">{orgName}</p>
              </div>
            </div>
            <span className="text-xs text-slate-400">Executive PDF Preview</span>
          </div>

          <div className="p-6 space-y-5">
            {dashboard ? (
              <>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3">
                    <span className="text-slate-500">Total Units</span>
                    <p className="font-mono tabular-nums text-base font-bold mt-0.5">{dashboard.kpis.totalRobots}</p>
                  </div>
                  <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3">
                    <span className="text-slate-500">Fleet Health</span>
                    <p className="font-mono tabular-nums text-base font-bold mt-0.5">{dashboard.kpis.fleetHealthPct}%</p>
                  </div>
                  <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3">
                    <span className="text-slate-500">Avg Battery</span>
                    <p className="font-mono tabular-nums text-base font-bold mt-0.5">{dashboard.kpis.avgBattery}%</p>
                  </div>
                  <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3">
                    <span className="text-slate-500">AI Accuracy</span>
                    <p className="font-mono tabular-nums text-base font-bold mt-0.5">{dashboard.kpis.predictionAccuracyPct}%</p>
                  </div>
                </div>

                <div className="space-y-2">
                  <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Embedded Chart: Department Health Comparison
                  </p>
                  <DepartmentBarChart data={dashboard.departmentComparison} />
                </div>
              </>
            ) : (
              <TableSkeleton rows={3} columns={3} />
            )}
          </div>
        </div>
      </div>

      {/* Report Export History */}
      <div className="space-y-3">
        <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">Generated Report History</h2>
        {isLoading ? (
          <TableSkeleton rows={4} columns={5} />
        ) : reports.length === 0 ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center text-xs text-slate-500">
            No reports exported yet. Select a dataset and export PDF, Excel, or CSV above.
          </div>
        ) : (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-4">Report Title</th>
                  <th className="py-3 px-4">Type</th>
                  <th className="py-3 px-4">Format</th>
                  <th className="py-3 px-4 text-right">Rows</th>
                  <th className="py-3 px-4">Generated By</th>
                  <th className="py-3 px-4 text-right">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
                {reports.map((rep) => (
                  <tr key={rep.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-4 font-medium text-slate-900 dark:text-slate-100">{rep.title}</td>
                    <td className="py-3 px-4 font-mono">{rep.reportType}</td>
                    <td className="py-3 px-4 font-mono font-semibold text-blue-600 dark:text-blue-400">{rep.format}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{rep.rowCount}</td>
                    <td className="py-3 px-4 text-slate-600 dark:text-slate-300">{rep.generatedByName}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-500">
                      {new Date(rep.createdAt).toLocaleString()}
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
