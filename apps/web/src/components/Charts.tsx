import { useState, type ReactNode } from 'react';
import { pct, type ChartSlice, type ExpiryBuckets } from '@/lib/analytics';
import { cn } from './ui';

// ---- KPI Card (homepage-matched border-t-4 + solid icon tile) ----

export function KpiCard({
  label,
  value,
  sublabel,
  icon,
  iconBg = 'bg-brand-600 text-white',
  accentBar = 'border-t-brand-600',
  ring,
  footer,
}: {
  label: string;
  value: ReactNode;
  sublabel?: string;
  icon: ReactNode;
  iconBg?: string;
  accentBar?: string;
  ring?: { percent: number; color: string };
  footer?: ReactNode;
}) {
  // Accept legacy `bg-*-500` strings gracefully by mapping to `border-t-*` when needed.
  const borderCls = accentBar.startsWith('border-t-')
    ? accentBar
    : accentBar.replace(/^bg-/, 'border-t-');

  return (
    <div
      className={cn(
        'group flex flex-col justify-between rounded-xl border border-slate-200 border-t-4 bg-white p-5 shadow-xs transition-all hover:-translate-y-0.5 hover:shadow-md',
        borderCls,
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-bold tracking-wider text-slate-500 uppercase">
            {label}
          </p>
          <div className="mt-2 text-2xl font-bold tracking-tight text-slate-900 tabular-nums sm:text-[28px] leading-none">
            {value}
          </div>
          {sublabel && <p className="mt-2 text-xs leading-snug text-slate-600">{sublabel}</p>}
        </div>
        {ring ? (
          <ProgressRing percent={ring.percent} color={ring.color} />
        ) : (
          <span
            className={cn(
              'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl shadow-xs transition-transform group-hover:scale-105',
              iconBg,
            )}
          >
            {icon}
          </span>
        )}
      </div>
      {footer && <div className="mt-3.5 border-t border-slate-100 pt-2.5 text-xs">{footer}</div>}
    </div>
  );
}

// ---- Progress Ring ----

export function ProgressRing({
  percent,
  color = '#107c62',
  size = 50,
}: {
  percent: number;
  color?: string;
  size?: number;
}) {
  const clamped = Math.max(0, Math.min(100, percent));
  const stroke = 5;
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const offset = circ - (clamped / 100) * circ;

  return (
    <div
      className="relative flex shrink-0 items-center justify-center"
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="#e2e8f0"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeDasharray={circ}
          strokeDashoffset={offset}
          strokeLinecap="round"
          className="transition-all duration-500"
        />
      </svg>
      <span className="absolute text-[10px] font-bold text-slate-800 tabular-nums">
        {clamped}%
      </span>
    </div>
  );
}

// ---- Donut Chart ----

export function DonutChart({
  slices,
  centerLabel,
  emptyText = 'No data yet',
}: {
  slices: ChartSlice[];
  centerLabel: string;
  emptyText?: string;
}) {
  const [hovered, setHovered] = useState<string | null>(null);
  const total = slices.reduce((sum, s) => sum + s.value, 0);
  const size = 152;
  const stroke = 21;
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;

  if (total === 0) {
    return (
      <div className="flex h-44 items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/70 text-xs text-slate-500">
        {emptyText}
      </div>
    );
  }

  let acc = 0;
  const activeSlice = hovered ? slices.find((s) => s.key === hovered) : null;

  return (
    <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-center">
      <div className="relative shrink-0" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke="#f1f5f9"
            strokeWidth={stroke}
          />
          {slices
            .filter((s) => s.value > 0)
            .map((slice) => {
              const frac = slice.value / total;
              const dash = frac * circ;
              const dashOffset = -acc * circ;
              acc += frac;
              const isDimmed = hovered !== null && hovered !== slice.key;
              return (
                <circle
                  key={slice.key}
                  cx={size / 2}
                  cy={size / 2}
                  r={r}
                  fill="none"
                  stroke={slice.color}
                  strokeWidth={hovered === slice.key ? stroke + 3 : stroke}
                  strokeDasharray={`${Math.max(dash - 1.5, 1)} ${circ}`}
                  strokeDashoffset={dashOffset}
                  opacity={isDimmed ? 0.35 : 1}
                  className="cursor-pointer transition-all duration-200"
                  onMouseEnter={() => setHovered(slice.key)}
                  onMouseLeave={() => setHovered(null)}
                />
              );
            })}
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="text-2xl font-bold tracking-tight text-slate-900 tabular-nums">
            {activeSlice ? activeSlice.value : total}
          </span>
          <span className="text-[10px] font-bold tracking-wider text-slate-500 uppercase">
            {activeSlice ? activeSlice.label : centerLabel}
          </span>
        </div>
      </div>

      <ul className="w-full min-w-0 flex-1 space-y-2">
        {slices.map((slice) => (
          <li
            key={slice.key}
            onMouseEnter={() => setHovered(slice.key)}
            onMouseLeave={() => setHovered(null)}
            className={cn(
              'flex cursor-default items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-xs transition-colors',
              hovered === slice.key ? 'bg-slate-100' : 'hover:bg-slate-50',
            )}
          >
            <span className="flex items-center gap-2 min-w-0">
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: slice.color }}
              />
              <span className="truncate font-medium text-slate-700">{slice.label}</span>
            </span>
            <span className="flex items-center gap-2 shrink-0 tabular-nums">
              <span className="font-bold text-slate-900">{slice.value}</span>
              <span className="w-9 text-right text-[11px] font-medium text-slate-400">
                {pct(slice.value, total)}%
              </span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

// ---- Horizontal Bar Chart ----

export function HorizontalBarChart({
  items,
  emptyText = 'No records yet',
}: {
  items: ChartSlice[];
  emptyText?: string;
}) {
  const total = items.reduce((s, i) => s + i.value, 0);
  const maxVal = Math.max(1, ...items.map((i) => i.value));

  if (total === 0) {
    return (
      <div className="flex h-44 items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/70 text-xs text-slate-500">
        {emptyText}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {items.map((item) => {
        const widthPct = item.value === 0 ? 0 : Math.max(4, Math.round((item.value / maxVal) * 100));
        return (
          <div key={item.key} className="space-y-1">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-medium text-slate-700">{item.label}</span>
              <span className="tabular-nums text-slate-500">
                <strong className="font-bold text-slate-900">{item.value}</strong> ·{' '}
                {pct(item.value, total)}%
              </span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full transition-all duration-500"
                style={{ width: `${widthPct}%`, backgroundColor: item.color }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ---- Vertical Column Chart ----

export function ColumnBarChart({
  items,
  emptyText = 'No activity yet',
  unitLabel = '',
}: {
  items: ChartSlice[];
  emptyText?: string;
  unitLabel?: string;
}) {
  const [hovered, setHovered] = useState<string | null>(null);
  const hasAny = items.some((i) => i.value > 0);
  const maxVal = Math.max(1, ...items.map((i) => i.value));

  if (items.length === 0 || !hasAny) {
    return (
      <div className="flex h-44 items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 text-center text-xs text-slate-500">
        {emptyText}
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div className="relative flex h-44 items-end gap-2.5 border-b border-slate-200 px-2 pt-7">
        {[25, 50, 75, 100].map((mark) => (
          <div
            key={mark}
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 border-t border-dashed border-slate-100"
            style={{ bottom: `${mark * 0.8}%` }}
          />
        ))}
        {items.map((item) => {
          const hPct = item.value === 0 ? 3 : Math.max(10, Math.round((item.value / maxVal) * 80));
          const active = hovered === item.key;
          return (
            <div
              key={item.key}
              onMouseEnter={() => setHovered(item.key)}
              onMouseLeave={() => setHovered(null)}
              className="relative z-10 flex h-full flex-1 flex-col items-center justify-end"
            >
              <span
                className={cn(
                  'mb-1 rounded px-1.5 py-0.5 text-[10px] font-bold tabular-nums transition-colors',
                  active ? 'bg-slate-900 text-white' : 'text-slate-600',
                )}
              >
                {item.value}
                {unitLabel && active ? ` ${unitLabel}` : ''}
              </span>
              <div
                className={cn(
                  'w-full max-w-[44px] rounded-t-md transition-all duration-300',
                  active ? 'brightness-90 scale-[1.03]' : '',
                )}
                style={{
                  height: `${hPct}%`,
                  backgroundColor: item.value === 0 ? '#e2e8f0' : item.color,
                }}
              />
            </div>
          );
        })}
      </div>
      <div className="flex items-center gap-2.5 px-2">
        {items.map((item) => (
          <span
            key={item.key}
            title={item.label}
            className="flex-1 truncate text-center font-mono text-[10px] font-medium text-slate-500"
          >
            {item.label}
          </span>
        ))}
      </div>
    </div>
  );
}

// ---- Expiry Health Strip ----

export function ExpiryHealthCard({ buckets }: { buckets: ExpiryBuckets }) {
  const total = buckets.expired + buckets.soon30 + buckets.mid90 + buckets.healthy;
  const segments = [
    { label: 'Expired', value: buckets.expired, color: 'bg-red-500', text: 'text-red-700', top: 'border-t-red-500', bg: 'bg-red-50/60 border-red-200' },
    { label: '≤ 30 Days', value: buckets.soon30, color: 'bg-amber-500', text: 'text-amber-800', top: 'border-t-amber-500', bg: 'bg-amber-50/60 border-amber-200' },
    { label: '31–90 Days', value: buckets.mid90, color: 'bg-sky-500', text: 'text-sky-800', top: 'border-t-sky-500', bg: 'bg-sky-50/60 border-sky-200' },
    { label: '> 90 Days', value: buckets.healthy, color: 'bg-emerald-500', text: 'text-emerald-800', top: 'border-t-emerald-500', bg: 'bg-emerald-50/60 border-emerald-200' },
  ];

  return (
    <div className="space-y-4">
      {total > 0 ? (
        <div className="flex h-3.5 w-full overflow-hidden rounded-full bg-slate-100 p-0.5 gap-0.5">
          {segments
            .filter((s) => s.value > 0)
            .map((s) => (
              <div
                key={s.label}
                title={`${s.label}: ${s.value}`}
                className={cn('h-full rounded-full transition-all duration-500', s.color)}
                style={{ width: `${(s.value / total) * 100}%` }}
              />
            ))}
        </div>
      ) : (
        <div className="h-3.5 w-full rounded-full bg-slate-100" />
      )}

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        {segments.map((s) => (
          <div key={s.label} className={cn('rounded-xl border border-t-4 p-3 text-center', s.bg, s.top)}>
            <p className={cn('text-xl font-bold tabular-nums', s.text)}>{s.value}</p>
            <p className="mt-0.5 text-[11px] font-semibold text-slate-600">{s.label}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
