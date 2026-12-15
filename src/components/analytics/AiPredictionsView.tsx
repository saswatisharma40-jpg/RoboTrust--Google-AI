import { useCallback, useEffect, useState } from 'react';
import { BrainCircuit, AlertTriangle, CheckCircle2, Sparkles, Clock } from 'lucide-react';
import { fleetApi } from '../../services/fleetApi';
import { ApiClientError } from '../../services/apiClient';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { CardSkeleton } from '../common/Skeleton';
import { AreaTrendChart } from '../charts/FleetCharts';
import { PermissionKeys } from '../../types/auth.types';
import type { PredictionRecord, Robot } from '../../types/fleet.types';

interface AiPredictionsViewProps {
  initialRobotId?: string | null;
}

export function AiPredictionsView({ initialRobotId }: AiPredictionsViewProps) {
  const { hasPermission } = useAuth();
  const { pushToast } = useToast();
  const canRunPrediction = hasPermission(PermissionKeys.PREDICTIONS_RUN);

  const [robots, setRobots] = useState<Robot[]>([]);
  const [selectedRobotId, setSelectedRobotId] = useState<string>(initialRobotId || '');
  const [predictions, setPredictions] = useState<PredictionRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setIsLoading(true);
    try {
      const [robotRes, predRes] = await Promise.all([
        fleetApi.listRobots({ pageSize: 50 }),
        fleetApi.listPredictions(),
      ]);
      setRobots(robotRes.robots);
      setPredictions(predRes.predictions);
      if (!selectedRobotId && robotRes.robots.length > 0) {
        setSelectedRobotId(initialRobotId || robotRes.robots[0].id);
      }
    } catch (err) {
      pushToast({
        title: 'Failed to load AI analytics',
        description: err instanceof ApiClientError ? err.message : 'Network error',
        variant: 'error',
      });
    } finally {
      setIsLoading(false);
    }
  }, [initialRobotId, selectedRobotId, pushToast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    if (initialRobotId) setSelectedRobotId(initialRobotId);
  }, [initialRobotId]);

  async function handleRunDiagnostic() {
    if (!selectedRobotId) return;
    setIsAnalyzing(true);
    setErrorBanner(null);
    try {
      const res = await fleetApi.runAiDiagnostic(selectedRobotId);
      setPredictions((prev) => [res.prediction, ...prev]);
      pushToast({
        title: 'AI diagnostic complete',
        description: `${res.prediction.robotName || 'Robot'} assessed at ${res.prediction.confidencePct}% confidence.`,
        variant: 'success',
      });
    } catch (err) {
      const msg = err instanceof ApiClientError ? err.message : 'AI diagnostic failed';
      setErrorBanner(msg);
      pushToast({
        title: 'AI Diagnostic Notice',
        description: msg,
        variant: 'warning',
      });
    } finally {
      setIsAnalyzing(false);
    }
  }

  const activeRobotPredictions = predictions.filter((p) => p.robotId === selectedRobotId);
  const featured = activeRobotPredictions[0] || predictions[0] || null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            AI Predictive Maintenance
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Failure probability modeling, root-cause diagnosis, battery degradation, and RUL estimation.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={selectedRobotId}
            onChange={(e) => setSelectedRobotId(e.target.value)}
            aria-label="Select robot to analyze"
            className="px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
          >
            {robots.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name} ({r.serialCode})
              </option>
            ))}
          </select>

          {canRunPrediction && (
            <button
              type="button"
              disabled={isAnalyzing || !selectedRobotId}
              onClick={() => void handleRunDiagnostic()}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white transition-colors disabled:opacity-60"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{isAnalyzing ? 'Analyzing Telemetry...' : 'Run AI Diagnostic'}</span>
            </button>
          )}
        </div>
      </div>

      {errorBanner && (
        <div className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/40 px-4 py-3 text-xs text-amber-800 dark:text-amber-300">
          {errorBanner}
        </div>
      )}

      {isLoading ? (
        <CardSkeleton count={4} />
      ) : !featured ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center text-sm text-slate-500">
          Select a robot and run an AI diagnostic to view predictive analytics.
        </div>
      ) : (
        <>
          {/* Primary Diagnostic KPI Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <span className="text-xs text-slate-500 dark:text-slate-400">Confidence Score</span>
              <p className="mt-1 font-mono tabular-nums text-2xl font-bold text-indigo-600 dark:text-indigo-400">
                {featured.confidencePct}%
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <span className="text-xs text-slate-500 dark:text-slate-400">Risk Level</span>
              <p
                className={`mt-1 text-2xl font-bold ${
                  featured.riskLevel === 'CRITICAL'
                    ? 'text-rose-600 dark:text-rose-400'
                    : featured.riskLevel === 'HIGH'
                      ? 'text-amber-600 dark:text-amber-400'
                      : featured.riskLevel === 'MEDIUM'
                        ? 'text-blue-600 dark:text-blue-400'
                        : 'text-emerald-600 dark:text-emerald-400'
                }`}
              >
                {featured.riskLevel}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <span className="text-xs text-slate-500 dark:text-slate-400">Estimated Remaining Life</span>
              <p className="mt-1 font-mono tabular-nums text-2xl font-bold text-slate-900 dark:text-slate-100">
                {featured.remainingUsefulLifeDays} days
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <span className="text-xs text-slate-500 dark:text-slate-400">Failure Probability (30d)</span>
              <p className="mt-1 font-mono tabular-nums text-2xl font-bold text-slate-900 dark:text-slate-100">
                {featured.failureProbabilityPct}%
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <span className="text-xs text-slate-500 dark:text-slate-400">Battery Degradation</span>
              <p className="mt-1 font-mono tabular-nums text-2xl font-bold text-slate-900 dark:text-slate-100">
                {featured.batteryDegradationPct}%
              </p>
            </div>
          </div>

          {/* Root Cause, Recommended Action & Maintenance Suggestions */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <BrainCircuit className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                  <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                    Root Cause &amp; Action Plan
                  </h2>
                </div>
                <span className="font-mono tabular-nums text-xs text-slate-500 dark:text-slate-400">
                  {featured.robotName} · {featured.serialCode}
                </span>
              </div>

              <div className="space-y-3 text-sm">
                <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-3.5 space-y-1">
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Root Cause</span>
                  <p className="font-medium text-slate-900 dark:text-slate-100">{featured.rootCause}</p>
                  <p className="text-xs text-slate-600 dark:text-slate-400 pt-1">{featured.summary}</p>
                </div>

                <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-3.5 space-y-1">
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Recommended Action</span>
                  <p className="text-slate-900 dark:text-slate-100 font-medium">{featured.recommendedAction}</p>
                </div>

                <div className="space-y-2 pt-1">
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Maintenance Suggestions</span>
                  <ul className="space-y-1.5">
                    {featured.maintenanceSuggestions.map((step, i) => (
                      <li key={i} className="flex items-start gap-2 text-xs text-slate-700 dark:text-slate-300">
                        <CheckCircle2 className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
                        <span>{step}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>

            {/* Historical Comparison Chart */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Historical Comparison
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Health score vs. failure probability across fleet prediction snapshots
                </p>
              </div>
              <AreaTrendChart
                data={[...predictions]
                  .slice(0, 10)
                  .reverse()
                  .map((p, i) => ({
                    label: p.serialCode || `Run ${i + 1}`,
                    value: p.healthScore,
                    secondaryValue: p.failureProbabilityPct,
                  }))}
                primaryLabel="Health %"
                secondaryLabel="Failure Prob %"
                strokeColor="#2563EB"
                secondaryStrokeColor="#DC2626"
              />
            </div>
          </div>

          {/* Prediction History Table */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-4">Robot</th>
                  <th className="py-3 px-4">Risk</th>
                  <th className="py-3 px-4">Root Cause</th>
                  <th className="py-3 px-4 text-right">RUL</th>
                  <th className="py-3 px-4 text-right">Fail Prob</th>
                  <th className="py-3 px-4 text-right">Confidence</th>
                  <th className="py-3 px-4 text-right">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
                {predictions.map((p) => (
                  <tr
                    key={p.id}
                    onClick={() => setSelectedRobotId(p.robotId)}
                    className="hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer transition-colors"
                  >
                    <td className="py-3 px-4 font-medium text-slate-900 dark:text-slate-100">
                      {p.robotName} <span className="font-mono text-slate-400">· {p.serialCode}</span>
                    </td>
                    <td className="py-3 px-4 font-semibold">
                      <span className="inline-flex items-center gap-1">
                        {p.anomalyDetected && <AlertTriangle className="w-3.5 h-3.5 text-amber-500" />}
                        {p.riskLevel}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-slate-600 dark:text-slate-300 max-w-xs truncate">{p.rootCause}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{p.remainingUsefulLifeDays}d</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{p.failureProbabilityPct}%</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{p.confidencePct}%</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {new Date(p.createdAt).toLocaleDateString()}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
