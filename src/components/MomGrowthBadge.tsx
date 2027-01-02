import type { ReactNode } from 'react';

export interface MomDeltaResult {
  current: number;
  previous: number | null;
  diff: number;
  pct: number | null;
  direction: 'up' | 'down' | 'flat' | 'new' | 'none';
}

export interface MomComputeOptions {
  /** 'percent' shows % change vs prev; 'points' shows absolute diff (e.g. score/rating) */
  mode?: 'percent' | 'points';
  /** If true (e.g. future month in active year with 0), suppress misleading -100% drop */
  isFutureEmpty?: boolean;
}

export function computeMomDelta(
  current: number,
  previous: number | null,
  options: MomComputeOptions = {},
): MomDeltaResult {
  const { mode = 'percent', isFutureEmpty = false } = options;

  if (previous === null || isFutureEmpty) {
    return {
      current,
      previous,
      diff: 0,
      pct: null,
      direction: 'none',
    };
  }

  if (current === 0 && previous === 0) {
    return {
      current,
      previous,
      diff: 0,
      pct: null,
      direction: 'none',
    };
  }

  if (mode === 'points') {
    const diff = current - previous;
    const epsilon = 0.005;
    if (Math.abs(diff) < epsilon) {
      return { current, previous, diff: 0, pct: 0, direction: 'flat' };
    }
    return {
      current,
      previous,
      diff,
      pct: null,
      direction: diff > 0 ? 'up' : 'down',
    };
  }

  if (previous <= 0 && current > 0) {
    return {
      current,
      previous,
      diff: current,
      pct: null,
      direction: 'new',
    };
  }

  if (previous > 0) {
    const diff = current - previous;
    const pct = (diff / previous) * 100;
    if (Math.abs(pct) < 0.05) {
      return { current, previous, diff: 0, pct: 0, direction: 'flat' };
    }
    return {
      current,
      previous,
      diff,
      pct,
      direction: diff > 0 ? 'up' : 'down',
    };
  }

  return { current, previous, diff: 0, pct: null, direction: 'none' };
}

export function formatMomText(
  delta: MomDeltaResult,
  options: {
    mode?: 'percent' | 'points';
    unit?: string;
    decimals?: number;
  } = {},
): string {
  const { mode = 'percent', unit = '', decimals } = options;
  if (delta.direction === 'none') return '-';
  if (delta.direction === 'new') return '▲ Baru';
  if (delta.direction === 'flat') {
    if (mode === 'points') {
      const dec = decimals ?? 1;
      const zeroStr = (0).toLocaleString('id-ID', {
        minimumFractionDigits: dec,
        maximumFractionDigits: dec,
      });
      return `▬ ${zeroStr}${unit}`;
    }
    return '▬ 0,0%';
  }

  const arrow = delta.direction === 'up' ? '▲' : '▼';
  const sign = delta.diff > 0 ? '+' : '';
  if (mode === 'points') {
    const dec = decimals ?? 1;
    const valStr = delta.diff.toLocaleString('id-ID', {
      minimumFractionDigits: dec,
      maximumFractionDigits: dec,
    });
    return `${arrow} ${sign}${valStr}${unit}`;
  }
  const pctVal = delta.pct ?? 0;
  const pctStr = pctVal.toLocaleString('id-ID', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
  return `${arrow} ${sign}${pctStr}%`;
}

export function getMomColorClass(
  delta: MomDeltaResult,
  invertColor = false,
): string {
  if (delta.direction === 'none') return 'text-slate-400';
  if (delta.direction === 'flat') return 'text-slate-600';
  if (delta.direction === 'new') {
    return invertColor ? 'text-amber-700' : 'text-sky-700';
  }
  const isPositiveOutcome = invertColor
    ? delta.direction === 'down'
    : delta.direction === 'up';
  return isPositiveOutcome ? 'text-emerald-700' : 'text-rose-700';
}

export interface MomGrowthBadgeProps {
  current: number;
  previous: number | null;
  mode?: 'percent' | 'points';
  unit?: string;
  decimals?: number;
  /** True for cost/expense/issue/discount where going down is favorable */
  invertColor?: boolean;
  isFutureEmpty?: boolean;
  prevLabel?: string;
  currentLabel?: string;
}

export function MomGrowthBadge({
  current,
  previous,
  mode = 'percent',
  unit = '',
  decimals,
  invertColor = false,
  isFutureEmpty = false,
  prevLabel,
}: MomGrowthBadgeProps): ReactNode {
  const delta = computeMomDelta(current, previous, { mode, isFutureEmpty });
  const text = formatMomText(delta, { mode, unit, decimals });
  const colorClass = getMomColorClass(delta, invertColor);

  if (delta.direction === 'none') {
    return <span className="text-slate-400">-</span>;
  }

  const title =
    prevLabel && previous !== null
      ? `Dibanding ${prevLabel}: ${previous.toLocaleString('id-ID', {
          maximumFractionDigits: mode === 'points' ? (decimals ?? 1) : 0,
        })}${unit}`
      : undefined;

  return (
    <span
      className={`inline-flex items-center gap-0.5 font-mono text-[11px] font-bold whitespace-nowrap ${colorClass}`}
      title={title}
    >
      {text}
    </span>
  );
}

/**
 * Helper to compute the active-month MoM trend for table footers
 * (compares the latest populated month in the year against the month before it).
 */
export function computeLatestActiveMomDelta(
  monthlyValues: ReadonlyArray<number | null>,
  options: {
    mode?: 'percent' | 'points';
    prevYearDec?: number | null;
    maxMonthIdx?: number;
  } = {},
): {
  delta: MomDeltaResult;
  label: string;
} {
  const { mode = 'percent', prevYearDec = null, maxMonthIdx = 11 } = options;
  let lastIdx = -1;
  for (let i = Math.min(maxMonthIdx, monthlyValues.length - 1); i >= 0; i--) {
    const val = monthlyValues[i];
    if (val !== null && val > 0) {
      lastIdx = i;
      break;
    }
  }
  if (lastIdx < 0) {
    return {
      delta: { current: 0, previous: null, diff: 0, pct: null, direction: 'none' },
      label: '-',
    };
  }
  const curVal = monthlyValues[lastIdx] ?? 0;
  const prevVal = lastIdx === 0 ? prevYearDec : (monthlyValues[lastIdx - 1] ?? null);
  const delta = computeMomDelta(curVal, prevVal, { mode });
  return { delta, label: formatMomText(delta, { mode }) };
}
