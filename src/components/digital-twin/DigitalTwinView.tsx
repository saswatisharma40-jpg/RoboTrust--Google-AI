import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  BatteryCharging,
  Thermometer,
  Cpu,
  HardDrive,
  Waves,
  Zap,
  Wifi,
  Clock,
  RefreshCw,
  BrainCircuit,
} from 'lucide-react';
import { fleetApi } from '../../services/fleetApi';
import { ApiClientError } from '../../services/apiClient';
import { useToast } from '../../hooks/useToast';
import { CardSkeleton } from '../common/Skeleton';
import type { Robot, RobotDetailBundle } from '../../types/fleet.types';
import type { AppTab } from '../common/CommandPalette';

interface DigitalTwinViewProps {
  initialRobotId?: string | null;
  onNavigate: (tab: AppTab, robotId?: string) => void;
}

export function DigitalTwinView({ initialRobotId, onNavigate }: DigitalTwinViewProps) {
  const { pushToast } = useToast();
  const [robots, setRobots] = useState<Robot[]>([]);
  const [selectedId, setSelectedId] = useState<string>(initialRobotId || '');
  const [detail, setDetail] = useState<RobotDetailBundle | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSampling, setIsSampling] = useState(false);

  const loadFleet = useCallback(async () => {
    try {
      const res = await fleetApi.listRobots({ pageSize: 50 });
      setRobots(res.robots);
      if (!selectedId && res.robots.length > 0) {
        setSelectedId(initialRobotId || res.robots[0].id);
      }
    } catch {
      // handled below
    }
  }, [initialRobotId, selectedId]);

  const loadDetail = useCallback(
    async (id: string) => {
      if (!id) return;
      setIsLoading(true);
      try {
        const bundle = await fleetApi.getRobotDetail(id);
        setDetail(bundle);
      } catch (err) {
        pushToast({
          title: 'Digital Twin load failed',
          description: err instanceof ApiClientError ? err.message : 'Unable to fetch telemetry',
          variant: 'error',
        });
      } finally {
        setIsLoading(false);
      }
    },
    [pushToast]
  );

  useEffect(() => {
    void loadFleet();
  }, [loadFleet]);

  useEffect(() => {
    if (initialRobotId) setSelectedId(initialRobotId);
  }, [initialRobotId]);

  useEffect(() => {
    if (selectedId) void loadDetail(selectedId);
  }, [selectedId, loadDetail]);

  async function handleSampleTelemetry() {
    if (!selectedId) return;
    setIsSampling(true);
    try {
      await fleetApi.sampleTelemetry(selectedId);
      await loadDetail(selectedId);
      pushToast({
        title: 'Live telemetry sampled',
        description: 'Recorded fresh 13-channel sensor snapshot.',
        variant: 'success',
      });
    } catch (err) {
      pushToast({
        title: 'Telemetry sample failed',
        description: err instanceof ApiClientError ? err.message : 'Error',
        variant: 'error',
      });
    } finally {
      setIsSampling(false);
    }
  }

  const robot = detail?.robot;
  const sensor = detail?.latestSensor;
  const latestPrediction = detail?.predictions[0];

  const statusColor =
    robot?.status === 'HEALTHY'
      ? '#16A34A'
      : robot?.status === 'CRITICAL'
        ? '#DC2626'
        : robot?.status === 'OFFLINE'
          ? '#64748B'
          : '#D97706';

  const motorTemp = sensor?.motorTempC ?? 54;
  const tempPct = Math.min(100, Math.max(10, ((motorTemp - 20) / 90) * 100));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Digital Twin Telemetry
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Live kinematic representation, thermal envelope, battery diagnostics, and 13-channel sensor telemetry.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={selectedId}
            onChange={(e) => setSelectedId(e.target.value)}
            aria-label="Select robot for Digital Twin"
            className="px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
          >
            {robots.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name} ({r.serialCode}) — {r.status}
              </option>
            ))}
          </select>

          <button
            type="button"
            disabled={isSampling || !selectedId}
            onClick={() => void handleSampleTelemetry()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isSampling ? 'animate-spin' : ''}`} />
            <span>Sample Telemetry</span>
          </button>

          {robot && (
            <button
              type="button"
              onClick={() => onNavigate('ai-predictions', robot.id)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white transition-colors"
            >
              <BrainCircuit className="w-3.5 h-3.5" />
              <span>Run AI Diagnostic</span>
            </button>
          )}
        </div>
      </div>

      {isLoading || !robot ? (
        <CardSkeleton count={4} />
      ) : (
        <>
          {/* Twin Canvas + Primary Indicators */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Animated Schematic Viewport */}
            <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-950 text-white p-6 flex flex-col justify-between min-h-[340px]">
              <div className="flex items-center justify-between text-xs">
                <div>
                  <p className="font-mono text-slate-400">{robot.serialCode}</p>
                  <h2 className="text-lg font-semibold">{robot.name}</h2>
                </div>
                <span className="font-mono font-semibold" style={{ color: statusColor }}>
                  {robot.status}
                </span>
              </div>

              <div className="my-4 flex items-center justify-center">
                <svg viewBox="0 0 420 200" className="w-full max-w-md h-48" aria-label={`Digital Twin schematic of ${robot.name}`}>
                  {/* Calibrated workspace floor */}
                  <line x1="20" y1="176" x2="400" y2="176" stroke="rgba(148,163,184,0.25)" strokeWidth="1" />
                  <rect x="130" y="152" width="90" height="24" rx="4" fill="#1E293B" stroke="#475569" strokeWidth="1.5" />

                  {/* Articulated kinematic arm with state-reactive animation */}
                  <g className={robot.status === 'OFFLINE' ? 'opacity-40' : 'animate-[pulse_3.5s_ease-in-out_infinite]'}>
                    <line x1="175" y1="152" x2="145" y2="92" stroke={statusColor} strokeWidth="14" strokeLinecap="round" />
                    <line x1="145" y1="92" x2="245" y2="54" stroke="#E2E8F0" strokeWidth="10" strokeLinecap="round" />
                    <line x1="245" y1="54" x2="310" y2="96" stroke="#94A3B8" strokeWidth="6" strokeLinecap="round" />
                    <circle cx="175" cy="152" r="9" fill="#0F172A" stroke={statusColor} strokeWidth="3" />
                    <circle cx="145" cy="92" r="8" fill="#0F172A" stroke="#38BDF8" strokeWidth="3" />
                    <circle cx="245" cy="54" r="7" fill="#0F172A" stroke="#F8FAFC" strokeWidth="2.5" />
                    <circle cx="310" cy="96" r="14" fill="none" stroke={statusColor} strokeWidth="1.5" strokeDasharray="3 3" />
                    <circle cx="310" cy="96" r="5" fill={statusColor} />
                  </g>

                  {/* Callout Telemetry Labels */}
                  <text x="20" y="34" className="fill-slate-400 text-[11px] font-mono">
                    LOAD: {sensor?.motorLoadPct ?? 55}%
                  </text>
                  <text x="20" y="52" className="fill-slate-400 text-[11px] font-mono">
                    VIB: {sensor?.vibrationMmS ?? 1.4} mm/s
                  </text>
                  <text x="315" y="34" className="fill-slate-400 text-[11px] font-mono">
                    TEMP: {motorTemp}°C
                  </text>
                  <text x="315" y="52" className="fill-slate-400 text-[11px] font-mono">
                    SOC: {robot.batteryLevel}%
                  </text>
                </svg>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400 border-t border-white/10 pt-3">
                <span>
                  {robot.manufacturer} {robot.model} · {robot.zone}
                </span>
                <span className="font-mono tabular-nums">Firmware {robot.firmwareVersion}</span>
              </div>
            </div>

            {/* Right Health, Battery, Thermal & RUL Indicators */}
            <div className="lg:col-span-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-4">
              {/* Animated Battery Charge */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="flex items-center gap-2 font-medium text-slate-700 dark:text-slate-300">
                    <BatteryCharging className="w-4 h-4 text-emerald-500" />
                    Battery State of Charge
                  </span>
                  <span className="font-mono tabular-nums font-bold text-slate-900 dark:text-slate-100">
                    {robot.batteryLevel}%
                  </span>
                </div>
                <div className="h-3 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${
                      robot.batteryLevel < 30
                        ? 'bg-rose-500'
                        : robot.batteryLevel < 60
                          ? 'bg-amber-500'
                          : 'bg-emerald-500'
                    }`}
                    style={{ width: `${robot.batteryLevel}%` }}
                  />
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                  {sensor?.voltageV ?? 48}V DC Bus · {sensor?.currentA ?? 19}A Load
                </p>
              </div>

              {/* Motor Temperature Gauge */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="flex items-center gap-2 font-medium text-slate-700 dark:text-slate-300">
                    <Thermometer className="w-4 h-4 text-amber-500" />
                    Motor Stator Temperature
                  </span>
                  <span className="font-mono tabular-nums font-bold text-slate-900 dark:text-slate-100">
                    {motorTemp}°C
                  </span>
                </div>
                <div className="h-3 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${
                      motorTemp >= 80 ? 'bg-rose-500' : motorTemp >= 68 ? 'bg-amber-500' : 'bg-blue-500'
                    }`}
                    style={{ width: `${tempPct}%` }}
                  />
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Nominal threshold &lt; 72°C · Critical limit 85°C
                </p>
              </div>

              {/* Health & Remaining Useful Life */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 grid grid-cols-2 gap-4">
                <div>
                  <span className="text-xs text-slate-500 dark:text-slate-400">Health Index</span>
                  <p className="mt-1 font-mono tabular-nums text-2xl font-bold text-slate-900 dark:text-slate-100">
                    {robot.healthScore}%
                  </p>
                </div>
                <div>
                  <span className="text-xs text-slate-500 dark:text-slate-400">Remaining Useful Life</span>
                  <p className="mt-1 font-mono tabular-nums text-2xl font-bold text-blue-600 dark:text-blue-400">
                    {latestPrediction ? `${latestPrediction.remainingUsefulLifeDays}d` : '240d'}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* 13-Channel Sensor Telemetry Matrix */}
          {sensor && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  13-Channel Sensor Visualization
                </h2>
                <span className="font-mono tabular-nums text-xs text-slate-500 dark:text-slate-400">
                  Last sample: {new Date(sensor.recordedAt).toLocaleString()}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                {[
                  { label: 'Battery Charge', val: `${sensor.batteryPct}%`, icon: BatteryCharging },
                  { label: 'Motor Temperature', val: `${sensor.motorTempC} °C`, icon: Thermometer },
                  { label: 'CPU Utilization', val: `${sensor.cpuUsagePct}%`, icon: Cpu },
                  { label: 'RAM Utilization', val: `${sensor.ramUsagePct}%`, icon: HardDrive },
                  { label: 'RMS Vibration', val: `${sensor.vibrationMmS} mm/s`, icon: Waves },
                  { label: 'Motor Load', val: `${sensor.motorLoadPct}%`, icon: Activity },
                  { label: 'Bus Voltage', val: `${sensor.voltageV} V`, icon: Zap },
                  { label: 'Current Draw', val: `${sensor.currentA} A`, icon: Zap },
                  { label: 'Ambient Humidity', val: `${sensor.humidityPct}%`, icon: Waves },
                  { label: 'Network Latency', val: `${sensor.networkLatencyMs} ms`, icon: Wifi },
                  { label: 'Signal Strength', val: `${sensor.signalStrengthDbm} dBm`, icon: Wifi },
                  { label: 'Runtime Hours', val: `${sensor.runtimeHours} h`, icon: Clock },
                  { label: 'Sensor Health', val: `${sensor.sensorHealthPct}%`, icon: Activity },
                ].map((item) => {
                  const Icon = item.icon;
                  return (
                    <div
                      key={item.label}
                      className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-3.5 space-y-1.5"
                    >
                      <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                        <span className="truncate">{item.label}</span>
                        <Icon className="w-3.5 h-3.5 shrink-0" />
                      </div>
                      <p className="font-mono tabular-nums text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {item.val}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
