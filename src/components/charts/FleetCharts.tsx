import { useState } from 'react';
import type {
  CategorySlice,
  DepartmentComparisonPoint,
  MaintenanceTask,
  TimeSeriesPoint,
} from '../../types/fleet.types';

export function AreaTrendChart({
  data,
  unit = '%',
  strokeColor = '#2563EB',
  secondaryStrokeColor = '#0EA5E9',
  primaryLabel = 'Value',
  secondaryLabel,
  height = 200,
}: {
  data: TimeSeriesPoint[];
  unit?: string;
  strokeColor?: string;
  secondaryStrokeColor?: string;
  primaryLabel?: string;
  secondaryLabel?: string;
  height?: number;
}) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  if (data.length === 0) {
    return (
      <div className="h-44 flex items-center justify-center text-xs text-slate-500 dark:text-slate-400">
        No time-series samples recorded yet
      </div>
    );
  }

  const width = 560;
  const padX = 36;
  const padY = 20;
  const plotW = width - padX * 2;
  const plotH = height - padY * 2;

  const allVals = data.flatMap((d) =>
    d.secondaryValue !== undefined ? [d.value, d.secondaryValue] : [d.value]
  );
  const rawMin = Math.min(...allVals);
  const rawMax = Math.max(...allVals);
  const minVal = Math.max(0, Math.floor(rawMin - (rawMax - rawMin) * 0.15));
  const maxVal = Math.ceil(rawMax + Math.max(4, (rawMax - rawMin) * 0.15));
  const span = Math.max(1, maxVal - minVal);

  const xFor = (i: number) =>
    data.length === 1 ? padX + plotW / 2 : padX + (i / (data.length - 1)) * plotW;
  const yFor = (val: number) => padY + plotH - ((val - minVal) / span) * plotH;

  const primaryPoints = data.map((d, i) => `${xFor(i)},${yFor(d.value)}`).join(' ');
  const areaPath = `M ${xFor(0)},${padY + plotH} L ${data
    .map((d, i) => `${xFor(i)},${yFor(d.value)}`)
    .join(' L ')} L ${xFor(data.length - 1)},${padY + plotH} Z`;

  const hasSecondary = Boolean(secondaryLabel) && data.some((d) => d.secondaryValue !== undefined);
  const secondaryPoints = hasSecondary
    ? data.map((d, i) => `${xFor(i)},${yFor(d.secondaryValue ?? 0)}`).join(' ')
    : '';

  const gradId = `area-grad-${primaryLabel.replace(/[^a-zA-Z0-9]/g, '')}`;
  const hovered = hoverIdx !== null ? data[hoverIdx] : null;

  return (
    <div className="relative space-y-2">
      <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 min-h-[20px]">
        {hovered ? (
          <div className="flex items-center gap-3 font-mono tabular-nums text-slate-900 dark:text-slate-100">
            <span>{hovered.label}</span>
            <span style={{ color: strokeColor }}>
              {primaryLabel}: {hovered.value}
              {unit}
            </span>
            {hasSecondary && hovered.secondaryValue !== undefined && (
              <span style={{ color: secondaryStrokeColor }}>
                {secondaryLabel}: {hovered.secondaryValue}
              </span>
            )}
          </div>
        ) : (
          <span>Hover chart points to inspect telemetry</span>
        )}
        {hasSecondary && (
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-0.5 rounded" style={{ backgroundColor: strokeColor }} />
              {primaryLabel}
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-0.5 rounded" style={{ backgroundColor: secondaryStrokeColor }} />
              {secondaryLabel}
            </span>
          </div>
        )}
      </div>

      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-48 overflow-visible" role="img" aria-label={primaryLabel}>
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={strokeColor} stopOpacity="0.28" />
            <stop offset="100%" stopColor={strokeColor} stopOpacity="0.0" />
          </linearGradient>
        </defs>

        {/* Horizontal gridlines */}
        {[0, 0.5, 1].map((t) => {
          const y = padY + plotH * t;
          const labelVal = Math.round(maxVal - span * t);
          return (
            <g key={t}>
              <line
                x1={padX}
                y1={y}
                x2={width - padX}
                y2={y}
                className="stroke-slate-200 dark:stroke-slate-800"
                strokeDasharray="3 3"
              />
              <text
                x={padX - 6}
                y={y + 3}
                textAnchor="end"
                className="fill-slate-400 text-[10px] font-mono tabular-nums"
              >
                {labelVal}
              </text>
            </g>
          );
        })}

        <path d={areaPath} fill={`url(#${gradId})`} />
        <polyline
          fill="none"
          stroke={strokeColor}
          strokeWidth="2.2"
          strokeLinejoin="round"
          strokeLinecap="round"
          points={primaryPoints}
        />

        {hasSecondary && (
          <polyline
            fill="none"
            stroke={secondaryStrokeColor}
            strokeWidth="1.8"
            strokeDasharray="4 3"
            strokeLinejoin="round"
            points={secondaryPoints}
          />
        )}

        {hoverIdx !== null && (
          <line
            x1={xFor(hoverIdx)}
            y1={padY}
            x2={xFor(hoverIdx)}
            y2={padY + plotH}
            className="stroke-slate-400/60"
            strokeWidth="1"
          />
        )}

        {data.map((d, i) => (
          <g key={`${d.label}-${i}`}>
            <circle
              cx={xFor(i)}
              cy={yFor(d.value)}
              r={hoverIdx === i ? 4.5 : 2.8}
              fill={strokeColor}
              className="transition-all duration-100"
            />
            <rect
              x={xFor(i) - 16}
              y={padY}
              width="32"
              height={plotH}
              fill="transparent"
              onMouseEnter={() => setHoverIdx(i)}
              onMouseLeave={() => setHoverIdx(null)}
            />
            {(i === 0 || i === data.length - 1 || i % Math.max(1, Math.floor(data.length / 4)) === 0) && (
              <text
                x={xFor(i)}
                y={height - 2}
                textAnchor="middle"
                className="fill-slate-400 text-[10px] font-mono"
              >
                {d.label}
              </text>
            )}
          </g>
        ))}
      </svg>
    </div>
  );
}

export function DonutDistributionChart({ slices }: { slices: CategorySlice[] }) {
  const [activeIdx, setActiveIdx] = useState<number | null>(null);
  const total = slices.reduce((acc, s) => acc + s.value, 0);

  if (total === 0) {
    return (
      <div className="h-44 flex items-center justify-center text-xs text-slate-500 dark:text-slate-400">
        No records available
      </div>
    );
  }

  const radius = 54;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;

  const activeSlice = activeIdx !== null ? slices[activeIdx] : null;

  return (
    <div className="flex flex-col sm:flex-row items-center gap-6">
      <div className="relative w-36 h-36 shrink-0">
        <svg viewBox="0 0 140 140" className="w-full h-full -rotate-90">
          {slices.map((s, idx) => {
            const pct = s.value / total;
            const dash = pct * circumference;
            const currentOffset = offset;
            offset += dash;
            return (
              <circle
                key={s.label}
                cx="70"
                cy="70"
                r={radius}
                fill="none"
                stroke={s.color}
                strokeWidth={activeIdx === idx ? 18 : 14}
                strokeDasharray={`${dash} ${circumference - dash}`}
                strokeDashoffset={-currentOffset}
                className="transition-all duration-150 cursor-pointer"
                onMouseEnter={() => setActiveIdx(idx)}
                onMouseLeave={() => setActiveIdx(null)}
              />
            );
          })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
          <span className="font-mono tabular-nums text-xl font-bold text-slate-900 dark:text-slate-100">
            {activeSlice ? activeSlice.value : total}
          </span>
          <span className="text-[11px] text-slate-500 dark:text-slate-400 max-w-[80px] truncate">
            {activeSlice ? activeSlice.label : 'Total'}
          </span>
        </div>
      </div>

      <div className="flex-1 w-full space-y-2">
        {slices.map((s, idx) => {
          const pct = Math.round((s.value / total) * 100);
          return (
            <div
              key={s.label}
              onMouseEnter={() => setActiveIdx(idx)}
              onMouseLeave={() => setActiveIdx(null)}
              className="flex items-center justify-between text-xs py-1 px-2 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800/50 transition-colors cursor-default"
            >
              <span className="flex items-center gap-2 text-slate-700 dark:text-slate-300 truncate">
                <span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ backgroundColor: s.color }} />
                <span className="truncate">{s.label}</span>
              </span>
              <span className="font-mono tabular-nums text-slate-900 dark:text-slate-100 font-medium shrink-0">
                {s.value} ({pct}%)
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function DepartmentBarChart({ data }: { data: DepartmentComparisonPoint[] }) {
  if (data.length === 0) {
    return (
      <div className="h-44 flex items-center justify-center text-xs text-slate-500 dark:text-slate-400">
        No department records available
      </div>
    );
  }

  return (
    <div className="space-y-3.5">
      {data.map((d) => (
        <div key={d.department} className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
              {d.department}{' '}
              <span className="text-slate-400 font-normal tabular-nums">({d.robotCount} units)</span>
            </span>
            <div className="flex items-center gap-3 font-mono tabular-nums text-slate-600 dark:text-slate-300 shrink-0">
              <span>Health {d.healthScore}%</span>
              <span className="text-slate-400">·</span>
              <span>Batt {d.batteryAvg}%</span>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full rounded-full bg-blue-600 transition-all duration-300"
                style={{ width: `${Math.min(100, d.healthScore)}%` }}
              />
            </div>
            <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                style={{ width: `${Math.min(100, d.batteryAvg)}%` }}
              />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

export function MaintenanceTimelineChart({ tasks }: { tasks: MaintenanceTask[] }) {
  if (tasks.length === 0) {
    return (
      <div className="h-44 flex items-center justify-center text-xs text-slate-500 dark:text-slate-400">
        No maintenance tasks scheduled
      </div>
    );
  }

  return (
    <div className="space-y-2.5">
      {tasks.slice(0, 6).map((t) => {
        const statusColor =
          t.status === 'OVERDUE'
            ? 'text-rose-600 dark:text-rose-400'
            : t.status === 'IN_PROGRESS'
              ? 'text-amber-600 dark:text-amber-400'
              : t.status === 'COMPLETED'
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-blue-600 dark:text-blue-400';

        const barColor =
          t.status === 'OVERDUE'
            ? 'bg-rose-500'
            : t.status === 'IN_PROGRESS'
              ? 'bg-amber-500'
              : t.status === 'COMPLETED'
                ? 'bg-emerald-500'
                : 'bg-blue-500';

        const widthPct =
          t.status === 'COMPLETED' ? 100 : t.status === 'IN_PROGRESS' ? 68 : t.status === 'OVERDUE' ? 92 : 35;

        return (
          <div key={t.id} className="space-y-1">
            <div className="flex items-center justify-between gap-3 text-xs">
              <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                {t.robotName || t.robotId} — {t.title}
              </span>
              <span className={`font-mono tabular-nums shrink-0 font-medium ${statusColor}`}>
                {t.scheduledDate} · {t.status}
              </span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div className={`h-full rounded-full ${barColor}`} style={{ width: `${widthPct}%` }} />
            </div>
          </div>
        );
      })}
    </div>
  );
}
