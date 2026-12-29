import { useMemo, useState } from 'react';
import { Minus, TrendingDown, TrendingUp } from 'lucide-react';
import { OUTLETS } from '../data/menus';
import type { SubmissionRecord } from '../types/report';
import {
  formatRupiah,
  formatVarianceRupiah,
  parseNumericInput,
} from '../utils/analytics';

interface DashboardRevenueVsLastMonthChartProps {
  records: SubmissionRecord[];
  selectedOutlet: string;
  refDateISO: string;
}

interface DayPoint {
  day: number;
  currentDaily: number;
  prevDaily: number;
  currentCumulative: number;
  prevCumulative: number;
  hasPrevDate: boolean;
}

interface OutletSeries {
  outlet: string;
  color: string;
  points: DayPoint[];
  currTotal: number;
  prevTotal: number;
  hasData: boolean;
}

const OUTLET_LINE_COLORS = [
  '#6C3BFF', // Violet
  '#0284C7', // Sky Blue
  '#059669', // Emerald
  '#EA580C', // Orange
  '#DC2626', // Crimson
  '#D97706', // Amber
  '#0D9488', // Teal
  '#DB2777', // Pink
  '#4F46E5', // Indigo
  '#65A30D', // Lime
  '#7C3AED', // Purple
  '#0891B2', // Cyan
];

function formatCompactRupiah(val: number): string {
  const abs = Math.abs(val);
  const sign = val < 0 ? '-' : '';
  if (abs >= 1_000_000_000) {
    const num = abs / 1_000_000_000;
    return `${sign}Rp ${num.toFixed(num >= 10 ? 0 : 1).replace('.', ',')}M`;
  }
  if (abs >= 1_000_000) {
    const num = abs / 1_000_000;
    return `${sign}Rp ${num.toFixed(num >= 10 ? 0 : 1).replace('.', ',')}jt`;
  }
  if (abs >= 1_000) {
    return `${sign}Rp ${Math.round(abs / 1_000)}rb`;
  }
  return `${sign}Rp ${Math.round(abs)}`;
}

function extractDailyRevenueTotal(rec: SubmissionRecord): number {
  const vals = rec.vals ?? [];
  const lunch = parseNumericInput(vals[1]);
  const closingRev = parseNumericInput(vals[11]);
  const dinner =
    (vals[4] ?? '').trim() !== ''
      ? parseNumericInput(vals[4])
      : closingRev > 0
        ? Math.max(0, closingRev - lunch)
        : 0;
  return closingRev > 0 ? closingRev : lunch + dinner;
}

export function DashboardRevenueVsLastMonthChart({
  records,
  selectedOutlet,
  refDateISO,
}: DashboardRevenueVsLastMonthChartProps) {
  const [chartMode, setChartMode] = useState<'harian' | 'kumulatif'>('harian');
  const [showPrevLine, setShowPrevLine] = useState<boolean>(true);
  const [hoveredDay, setHoveredDay] = useState<number | null>(null);
  const [focusedOutlet, setFocusedOutlet] = useState<string | null>(null);

  const isAllOutlets = !selectedOutlet || selectedOutlet === 'ALL';

  const data = useMemo(() => {
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec((refDateISO ?? '').trim());
    const refDate = match
      ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
      : new Date();

    const currYear = refDate.getFullYear();
    const currMonthIdx = refDate.getMonth();
    const cutoffDay = refDate.getDate();
    const currPrefix = `${currYear}-${String(currMonthIdx + 1).padStart(2, '0')}`;

    const prevDate = new Date(currYear, currMonthIdx - 1, 1);
    const prevYear = prevDate.getFullYear();
    const prevMonthIdx = prevDate.getMonth();
    const prevDaysInMonth = new Date(prevYear, prevMonthIdx + 1, 0).getDate();
    const prevPrefix = `${prevYear}-${String(prevMonthIdx + 1).padStart(2, '0')}`;

    const targetNorm = selectedOutlet.trim().toLowerCase();

    // Determine ordered outlet list
    const outletNames: string[] = [];
    const seenNorm = new Set<string>();
    const pushOutlet = (raw: string) => {
      const clean = raw.trim();
      if (!clean) return;
      const norm = clean.toLowerCase();
      if (seenNorm.has(norm)) return;
      seenNorm.add(norm);
      outletNames.push(clean);
    };

    if (isAllOutlets) {
      OUTLETS.forEach(pushOutlet);
      for (const r of records) {
        if (r.menu === 'dailyRevenue' && r.outlet) {
          pushOutlet(r.outlet);
        }
      }
    } else {
      pushOutlet(selectedOutlet);
    }

    const currByOutletDay = new Map<string, Map<number, number>>();
    const prevByOutletDay = new Map<string, Map<number, number>>();
    const totalCurrByDay = new Map<number, number>();
    const totalPrevByDay = new Map<number, number>();
    let prevFullMonthTotal = 0;

    for (const r of records) {
      if (r.menu !== 'dailyRevenue') continue;
      const recOutlet = (r.outlet ?? '').trim();
      const recNorm = recOutlet.toLowerCase();
      if (!isAllOutlets && recNorm !== targetNorm) continue;

      const dStr = (r.date ?? '').trim();
      if (!dStr) continue;
      const dayNum = Number(dStr.slice(8, 10));
      if (!Number.isFinite(dayNum) || dayNum < 1 || dayNum > 31) continue;

      const rev = extractDailyRevenueTotal(r);
      if (rev <= 0) continue;

      if (dStr.startsWith(currPrefix)) {
        if (dayNum <= cutoffDay) {
          totalCurrByDay.set(dayNum, (totalCurrByDay.get(dayNum) ?? 0) + rev);
          let om = currByOutletDay.get(recNorm);
          if (!om) {
            om = new Map<number, number>();
            currByOutletDay.set(recNorm, om);
          }
          om.set(dayNum, (om.get(dayNum) ?? 0) + rev);
        }
      } else if (dStr.startsWith(prevPrefix)) {
        prevFullMonthTotal += rev;
        totalPrevByDay.set(dayNum, (totalPrevByDay.get(dayNum) ?? 0) + rev);
        let om = prevByOutletDay.get(recNorm);
        if (!om) {
          om = new Map<number, number>();
          prevByOutletDay.set(recNorm, om);
        }
        om.set(dayNum, (om.get(dayNum) ?? 0) + rev);
      }
    }

    // Build per-outlet series
    const seriesList: OutletSeries[] = outletNames.map((outletName, idx) => {
      const norm = outletName.toLowerCase();
      const cMap = currByOutletDay.get(norm);
      const pMap = prevByOutletDay.get(norm);
      const points: DayPoint[] = [];
      let currCum = 0;
      let prevCum = 0;
      for (let d = 1; d <= cutoffDay; d++) {
        const cVal = cMap?.get(d) ?? 0;
        const pVal = d <= prevDaysInMonth ? (pMap?.get(d) ?? 0) : 0;
        currCum += cVal;
        prevCum += pVal;
        points.push({
          day: d,
          currentDaily: cVal,
          prevDaily: pVal,
          currentCumulative: currCum,
          prevCumulative: prevCum,
          hasPrevDate: d <= prevDaysInMonth,
        });
      }
      return {
        outlet: outletName,
        color: OUTLET_LINE_COLORS[idx % OUTLET_LINE_COLORS.length],
        points,
        currTotal: currCum,
        prevTotal: prevCum,
        hasData: currCum > 0 || prevCum > 0,
      };
    });

    // Build aggregate totals series for KPI strip & single-outlet readout
    let totalCurrCum = 0;
    let totalPrevCum = 0;
    const totalPoints: DayPoint[] = [];
    for (let d = 1; d <= cutoffDay; d++) {
      const cVal = totalCurrByDay.get(d) ?? 0;
      const pVal = d <= prevDaysInMonth ? (totalPrevByDay.get(d) ?? 0) : 0;
      totalCurrCum += cVal;
      totalPrevCum += pVal;
      totalPoints.push({
        day: d,
        currentDaily: cVal,
        prevDaily: pVal,
        currentCumulative: totalCurrCum,
        prevCumulative: totalPrevCum,
        hasPrevDate: d <= prevDaysInMonth,
      });
    }

    const diff = totalCurrCum - totalPrevCum;
    const growthPct = totalPrevCum > 0 ? (diff / totalPrevCum) * 100 : null;

    return {
      seriesList,
      totalPoints,
      cutoffDay,
      currTotal: totalCurrCum,
      prevTotal: totalPrevCum,
      prevFullMonthTotal,
      diff,
      growthPct,
      currMonthLabel: refDate.toLocaleDateString('id-ID', {
        month: 'long',
        year: 'numeric',
      }),
      prevMonthLabel: prevDate.toLocaleDateString('id-ID', {
        month: 'long',
        year: 'numeric',
      }),
      currMonthShort: refDate.toLocaleDateString('id-ID', { month: 'short' }),
      prevMonthShort: prevDate.toLocaleDateString('id-ID', { month: 'short' }),
      hasAnyData: totalCurrCum > 0 || totalPrevCum > 0,
    };
  }, [records, selectedOutlet, refDateISO, isAllOutlets]);

  const effectiveFocus =
    isAllOutlets &&
    focusedOutlet &&
    data.seriesList.some((s) => s.outlet === focusedOutlet)
      ? focusedOutlet
      : null;

  const activeDay = hoveredDay ?? data.cutoffDay;
  const activeDayIdx = Math.max(
    0,
    Math.min(data.cutoffDay - 1, activeDay - 1),
  );

  // Calculate Y-axis max based on visible lines
  const yMaxRaw = useMemo(() => {
    let maxVal = 0;
    const activeSeries = effectiveFocus
      ? data.seriesList.filter((s) => s.outlet === effectiveFocus)
      : data.seriesList;

    for (const s of activeSeries) {
      for (const p of s.points) {
        const cv =
          chartMode === 'harian' ? p.currentDaily : p.currentCumulative;
        if (cv > maxVal) maxVal = cv;
        if (showPrevLine) {
          const pv = chartMode === 'harian' ? p.prevDaily : p.prevCumulative;
          if (pv > maxVal) maxVal = pv;
        }
      }
    }
    return maxVal;
  }, [data.seriesList, effectiveFocus, chartMode, showPrevLine]);

  const yMax = yMaxRaw > 0 ? yMaxRaw * 1.1 : 1;
  const yTicks = [1, 0.75, 0.5, 0.25, 0];

  // SVG dimensions
  const svgWidth = Math.max(720, data.cutoffDay * 30 + 86);
  const svgHeight = 290;
  const padLeft = 68;
  const padRight = 22;
  const padTop = 18;
  const padBottom = 34;
  const plotW = svgWidth - padLeft - padRight;
  const plotH = svgHeight - padTop - padBottom;

  const getX = (dayIdx: number) => {
    if (data.cutoffDay <= 1) return padLeft + plotW / 2;
    return padLeft + (dayIdx / (data.cutoffDay - 1)) * plotW;
  };
  const getY = (val: number) => padTop + plotH - (val / yMax) * plotH;

  const activeTotalPoint = data.totalPoints[activeDayIdx] ?? null;
  const activeTotalCurr = activeTotalPoint
    ? chartMode === 'harian'
      ? activeTotalPoint.currentDaily
      : activeTotalPoint.currentCumulative
    : 0;
  const activeTotalPrev = activeTotalPoint
    ? chartMode === 'harian'
      ? activeTotalPoint.prevDaily
      : activeTotalPoint.prevCumulative
    : 0;
  const activeTotalDiff = activeTotalCurr - activeTotalPrev;
  const activeTotalPct =
    activeTotalPrev > 0
      ? ((activeTotalDiff / activeTotalPrev) * 100).toFixed(1)
      : null;

  return (
    <section className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs sm:p-5">
      {/* Header & Controls */}
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-[#6C3BFF]" />
            <h2 className="text-sm font-extrabold text-slate-900 sm:text-base">
              Grafik Pendapatan Revenue vs Bulan Lalu (Hari Berjalan)
            </h2>
          </div>
          <p className="mt-0.5 text-xs font-medium text-slate-500">
            Grafik garis Tgl 1 s/d {data.cutoffDay} ({data.currMonthLabel} vs{' '}
            {data.prevMonthLabel}) ·{' '}
            {isAllOutlets
              ? `Semua Outlet (${data.seriesList.length} garis berwarna)`
              : selectedOutlet}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-600 select-none hover:bg-slate-100">
            <input
              type="checkbox"
              checked={showPrevLine}
              onChange={(e) => setShowPrevLine(e.target.checked)}
              className="h-3.5 w-3.5 rounded accent-[#6C3BFF]"
            />
            <span>Garis Bulan Lalu (Putus-putus)</span>
          </label>

          <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1">
            <button
              type="button"
              onClick={() => setChartMode('harian')}
              className={`cursor-pointer rounded-lg px-3 py-1 text-xs font-bold transition ${
                chartMode === 'harian'
                  ? 'bg-[#6C3BFF] text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Harian
            </button>
            <button
              type="button"
              onClick={() => setChartMode('kumulatif')}
              className={`cursor-pointer rounded-lg px-3 py-1 text-xs font-bold transition ${
                chartMode === 'kumulatif'
                  ? 'bg-[#1E2A8A] text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Kumulatif
            </button>
          </div>
        </div>
      </div>

      {/* KPI Summary Row */}
      <div className="mb-4 grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        <div className="rounded-xl border border-[#6C3BFF]/20 bg-[#F5F2FF] px-3 py-2.5">
          <p className="text-[10px] font-extrabold tracking-wider text-[#6C3BFF] uppercase">
            Bulan Ini (1–{data.cutoffDay} {data.currMonthShort})
          </p>
          <p className="mt-0.5 font-mono text-base font-extrabold text-[#1E2A8A] tabular-nums sm:text-lg">
            {formatRupiah(data.currTotal)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5">
          <p className="text-[10px] font-extrabold tracking-wider text-slate-500 uppercase">
            Bulan Lalu (1–{data.cutoffDay} {data.prevMonthShort})
          </p>
          <p className="mt-0.5 font-mono text-base font-extrabold text-slate-700 tabular-nums sm:text-lg">
            {formatRupiah(data.prevTotal)}
          </p>
          <p className="font-mono text-[10px] font-medium text-slate-400 tabular-nums">
            Full {data.prevMonthShort}: {formatRupiah(data.prevFullMonthTotal)}
          </p>
        </div>
        <div
          className={`rounded-xl border px-3 py-2.5 ${
            !data.hasAnyData
              ? 'border-slate-200 bg-slate-50'
              : data.diff >= 0
                ? 'border-emerald-200 bg-emerald-50/70'
                : 'border-rose-200 bg-rose-50/70'
          }`}
        >
          <p
            className={`text-[10px] font-extrabold tracking-wider uppercase ${
              !data.hasAnyData
                ? 'text-slate-500'
                : data.diff >= 0
                  ? 'text-emerald-700'
                  : 'text-rose-700'
            }`}
          >
            Selisih Hari Berjalan
          </p>
          <p
            className={`mt-0.5 font-mono text-base font-extrabold tabular-nums sm:text-lg ${
              !data.hasAnyData
                ? 'text-slate-700'
                : data.diff >= 0
                  ? 'text-emerald-800'
                  : 'text-rose-800'
            }`}
          >
            {data.hasAnyData ? formatVarianceRupiah(data.diff) : 'Rp 0'}
          </p>
        </div>
        <div
          className={`rounded-xl border px-3 py-2.5 ${
            data.growthPct === null
              ? 'border-slate-200 bg-slate-50'
              : data.growthPct >= 0
                ? 'border-emerald-200 bg-emerald-50/70'
                : 'border-rose-200 bg-rose-50/70'
          }`}
        >
          <p
            className={`text-[10px] font-extrabold tracking-wider uppercase ${
              data.growthPct === null
                ? 'text-slate-500'
                : data.growthPct >= 0
                  ? 'text-emerald-700'
                  : 'text-rose-700'
            }`}
          >
            Pertumbuhan MoM
          </p>
          <div
            className={`mt-0.5 flex items-center gap-1.5 font-mono text-base font-extrabold tabular-nums sm:text-lg ${
              data.growthPct === null
                ? 'text-slate-500'
                : data.growthPct >= 0
                  ? 'text-emerald-800'
                  : 'text-rose-800'
            }`}
          >
            {data.growthPct === null ? (
              <>
                <Minus className="h-4 w-4" />
                <span>-</span>
              </>
            ) : data.growthPct >= 0 ? (
              <>
                <TrendingUp className="h-4 w-4" />
                <span>+{data.growthPct.toFixed(1)}%</span>
              </>
            ) : (
              <>
                <TrendingDown className="h-4 w-4" />
                <span>{data.growthPct.toFixed(1)}%</span>
              </>
            )}
          </div>
          <p className="text-[10px] font-medium text-slate-500">
            {data.growthPct === null
              ? 'Belum ada pembanding bulan lalu'
              : data.growthPct >= 0
                ? 'Naik dari bulan lalu'
                : 'Turun dari bulan lalu'}
          </p>
        </div>
      </div>

      {/* Legend Bar (interactive color chips when Semua Outlet is selected) */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50/80 px-3 py-2 text-xs">
        {isAllOutlets ? (
          <div className="flex flex-wrap items-center gap-1.5">
            {effectiveFocus && (
              <button
                type="button"
                onClick={() => setFocusedOutlet(null)}
                className="cursor-pointer rounded-lg border border-slate-300 bg-white px-2 py-0.5 text-[10px] font-bold text-slate-700 hover:bg-slate-100"
              >
                Tampilkan Semua
              </button>
            )}
            {data.seriesList.map((s) => {
              const isSelected = effectiveFocus === s.outlet;
              const isDimmed = effectiveFocus !== null && !isSelected;
              return (
                <button
                  key={`legend-${s.outlet}`}
                  type="button"
                  onClick={() =>
                    setFocusedOutlet((prev) =>
                      prev === s.outlet ? null : s.outlet,
                    )
                  }
                  title={`Klik untuk fokus ke ${s.outlet}`}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2 py-0.5 text-[11px] font-bold transition ${
                    isSelected
                      ? 'border-slate-400 bg-white text-slate-900 shadow-xs'
                      : isDimmed
                        ? 'border-transparent bg-transparent text-slate-400 opacity-50'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                  }`}
                >
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: s.color }}
                  />
                  <span>{s.outlet}</span>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-4">
            <span className="inline-flex items-center gap-1.5 font-bold text-slate-700">
              <span
                className="h-0.5 w-5 rounded-full"
                style={{ backgroundColor: data.seriesList[0]?.color ?? '#6C3BFF' }}
              />
              <span>{data.currMonthLabel}</span>
            </span>
            {showPrevLine && (
              <span className="inline-flex items-center gap-1.5 font-bold text-slate-500">
                <span className="w-5 border-t-2 border-dashed border-slate-500" />
                <span>{data.prevMonthLabel}</span>
              </span>
            )}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2 text-[10px] font-semibold text-slate-500">
          <span className="inline-flex items-center gap-1">
            <span className="h-0.5 w-4 bg-slate-700" />
            <span>{data.currMonthShort}</span>
          </span>
          {showPrevLine && (
            <span className="inline-flex items-center gap-1">
              <span className="w-4 border-t-2 border-dashed border-slate-400" />
              <span>{data.prevMonthShort}</span>
            </span>
          )}
        </div>
      </div>

      {/* Combined Line Chart */}
      <div className="overflow-x-auto rounded-xl bg-[#F4F5F9]/70 p-3 sm:p-4">
        {!data.hasAnyData ? (
          <div className="flex h-52 items-center justify-center text-center text-xs font-medium text-slate-500">
            Belum ada data Daily Revenue untuk {data.currMonthLabel} atau{' '}
            {data.prevMonthLabel}.
          </div>
        ) : (
          <svg
            viewBox={`0 0 ${svgWidth} ${svgHeight}`}
            className="h-72 w-full"
            style={{ minWidth: `${Math.max(620, data.cutoffDay * 28)}px` }}
            role="img"
            aria-label="Grafik Garis Revenue vs Bulan Lalu"
          >
            {/* Horizontal gridlines + Y labels */}
            {yTicks.map((ratio) => {
              const y = padTop + plotH - ratio * plotH;
              return (
                <g key={`ytick-${ratio}`}>
                  <line
                    x1={padLeft}
                    y1={y}
                    x2={svgWidth - padRight}
                    y2={y}
                    stroke="#CBD5E1"
                    strokeDasharray="4 4"
                    strokeWidth="1"
                  />
                  <text
                    x={padLeft - 8}
                    y={y + 3.5}
                    textAnchor="end"
                    fill="#64748B"
                    fontSize="10"
                    fontWeight="600"
                    fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                  >
                    {formatCompactRupiah(yMax * ratio)}
                  </text>
                </g>
              );
            })}

            {/* Soft area fill when viewing a single outlet */}
            {!isAllOutlets && data.seriesList[0] && (
              <path
                d={
                  `M ${getX(0).toFixed(1)},${(padTop + plotH).toFixed(1)} ` +
                  data.seriesList[0].points
                    .map((p, idx) => {
                      const val =
                        chartMode === 'harian'
                          ? p.currentDaily
                          : p.currentCumulative;
                      return `L ${getX(idx).toFixed(1)},${getY(val).toFixed(1)}`;
                    })
                    .join(' ') +
                  ` L ${getX(data.cutoffDay - 1).toFixed(1)},${(padTop + plotH).toFixed(1)} Z`
                }
                fill={data.seriesList[0].color}
                fillOpacity="0.10"
              />
            )}

            {/* Vertical hover crosshair */}
            <line
              x1={getX(activeDayIdx)}
              y1={padTop}
              x2={getX(activeDayIdx)}
              y2={padTop + plotH}
              stroke="#1E2A8A"
              strokeOpacity="0.25"
              strokeWidth="1.5"
              strokeDasharray="3 3"
            />

            {/* Outlet Lines */}
            {data.seriesList.map((series) => {
              const isFocused = effectiveFocus === series.outlet;
              const isDimmed = effectiveFocus !== null && !isFocused;
              const currStrokeOpacity = isDimmed ? 0.14 : 1;
              const prevStrokeOpacity = isDimmed ? 0.08 : isAllOutlets ? 0.45 : 0.85;
              const prevStrokeColor = isAllOutlets ? series.color : '#64748B';

              const currPointsStr = series.points
                .map((p, idx) => {
                  const val =
                    chartMode === 'harian'
                      ? p.currentDaily
                      : p.currentCumulative;
                  return `${getX(idx).toFixed(1)},${getY(val).toFixed(1)}`;
                })
                .join(' ');

              const prevPointsStr = series.points
                .map((p, idx) => {
                  const val =
                    chartMode === 'harian' ? p.prevDaily : p.prevCumulative;
                  return `${getX(idx).toFixed(1)},${getY(val).toFixed(1)}`;
                })
                .join(' ');

              const actPt = series.points[activeDayIdx];
              const actCurrVal = actPt
                ? chartMode === 'harian'
                  ? actPt.currentDaily
                  : actPt.currentCumulative
                : 0;
              const actPrevVal = actPt
                ? chartMode === 'harian'
                  ? actPt.prevDaily
                  : actPt.prevCumulative
                : 0;

              return (
                <g key={`series-${series.outlet}`}>
                  {showPrevLine && (
                    <polyline
                      fill="none"
                      stroke={prevStrokeColor}
                      strokeOpacity={prevStrokeOpacity}
                      strokeWidth={isFocused ? 2.2 : isAllOutlets ? 1.5 : 2.2}
                      strokeDasharray="5 4"
                      strokeLinejoin="round"
                      strokeLinecap="round"
                      points={prevPointsStr}
                    />
                  )}
                  <polyline
                    fill="none"
                    stroke={series.color}
                    strokeOpacity={currStrokeOpacity}
                    strokeWidth={isFocused ? 3.2 : isAllOutlets ? 2.2 : 2.8}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                    points={currPointsStr}
                  />
                  {!isDimmed && (
                    <>
                      {showPrevLine && actPt?.hasPrevDate && (
                        <circle
                          cx={getX(activeDayIdx)}
                          cy={getY(actPrevVal)}
                          r={isAllOutlets ? 3.2 : 4.2}
                          fill="#FFFFFF"
                          stroke={prevStrokeColor}
                          strokeWidth="1.8"
                        />
                      )}
                      <circle
                        cx={getX(activeDayIdx)}
                        cy={getY(actCurrVal)}
                        r={isFocused || !isAllOutlets ? 5 : 4}
                        fill={series.color}
                        stroke="#FFFFFF"
                        strokeWidth="1.8"
                      />
                    </>
                  )}
                </g>
              );
            })}

            {/* Interactive Day Hit Columns & X-axis Labels */}
            {data.totalPoints.map((pt, idx) => {
              const x = getX(idx);
              const isActive = activeDay === pt.day;
              const colW =
                data.cutoffDay > 1 ? plotW / (data.cutoffDay - 1) : plotW;
              return (
                <g
                  key={`day-hit-${pt.day}`}
                  onMouseEnter={() => setHoveredDay(pt.day)}
                  onMouseLeave={() => setHoveredDay(null)}
                  onClick={() => setHoveredDay(pt.day)}
                  className="cursor-pointer"
                >
                  <rect
                    x={x - colW / 2}
                    y={padTop}
                    width={Math.max(10, colW)}
                    height={plotH + padBottom}
                    fill="transparent"
                  />
                  <text
                    x={x}
                    y={svgHeight - 12}
                    textAnchor="middle"
                    fill={isActive ? '#1E2A8A' : '#64748B'}
                    fontSize="10"
                    fontWeight={isActive ? '800' : '600'}
                    fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                  >
                    {pt.day}
                  </text>
                </g>
              );
            })}
          </svg>
        )}
      </div>

      {/* Active Day Breakdown Strip */}
      {data.hasAnyData && activeTotalPoint && (
        <div className="mt-3 rounded-xl border border-slate-200/80 bg-slate-50/70 px-3 py-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-extrabold text-[#1E2A8A]">
              Detail {chartMode === 'harian' ? `Tanggal ${activeTotalPoint.day}` : `s/d Tanggal ${activeTotalPoint.day}`}
              {isAllOutlets ? ' · Total Gabungan' : ` · ${selectedOutlet}`}
            </span>
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 font-mono text-[11px] tabular-nums">
              <span className="font-bold text-[#6C3BFF]">
                {data.currMonthShort}: {formatRupiah(activeTotalCurr)}
              </span>
              <span className="text-slate-400">vs</span>
              <span className="font-bold text-slate-600">
                {activeTotalPoint.hasPrevDate
                  ? `${data.prevMonthShort}: ${formatRupiah(activeTotalPrev)}`
                  : `${data.prevMonthShort}: (t/a)`}
              </span>
              {(activeTotalCurr > 0 || activeTotalPrev > 0) && (
                <span
                  className={`font-extrabold ${
                    activeTotalDiff >= 0 ? 'text-emerald-700' : 'text-rose-700'
                  }`}
                >
                  ({formatVarianceRupiah(activeTotalDiff)}
                  {activeTotalPct !== null
                    ? ` · ${activeTotalDiff >= 0 ? '+' : ''}${activeTotalPct}%`
                    : ''}
                  )
                </span>
              )}
            </div>
          </div>

          {isAllOutlets && (
            <div className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-2 lg:grid-cols-4">
              {data.seriesList
                .filter((s) => !effectiveFocus || s.outlet === effectiveFocus)
                .map((s) => {
                  const p = s.points[activeDayIdx];
                  const cVal = p
                    ? chartMode === 'harian'
                      ? p.currentDaily
                      : p.currentCumulative
                    : 0;
                  const pVal = p
                    ? chartMode === 'harian'
                      ? p.prevDaily
                      : p.prevCumulative
                    : 0;
                  const diff = cVal - pVal;
                  return (
                    <div
                      key={`detail-out-${s.outlet}`}
                      className="flex items-center justify-between gap-2 rounded-lg border border-slate-200/70 bg-white px-2.5 py-1.5 text-[11px]"
                    >
                      <span className="inline-flex min-w-0 items-center gap-1.5 font-bold text-slate-800">
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: s.color }}
                        />
                        <span className="truncate">{s.outlet}</span>
                      </span>
                      <div className="shrink-0 text-right font-mono tabular-nums">
                        <div className="font-bold text-slate-900">
                          {formatCompactRupiah(cVal)}
                        </div>
                        <div
                          className={`text-[9.5px] font-semibold ${
                            cVal === 0 && pVal === 0
                              ? 'text-slate-400'
                              : diff >= 0
                                ? 'text-emerald-700'
                                : 'text-rose-700'
                          }`}
                        >
                          {p?.hasPrevDate
                            ? `vs ${formatCompactRupiah(pVal)}`
                            : 'bln lalu t/a'}
                        </div>
                      </div>
                    </div>
                  );
                })}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
