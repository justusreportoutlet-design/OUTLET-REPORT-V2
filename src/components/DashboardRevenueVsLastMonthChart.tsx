import { useMemo, useState } from 'react';
import { BarChart3, LineChart, Minus, TrendingDown, TrendingUp } from 'lucide-react';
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

interface DayComparisonPoint {
  day: number;
  currentDaily: number;
  prevDaily: number;
  currentCumulative: number;
  prevCumulative: number;
  hasPrevDate: boolean;
}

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
  const [hoveredDay, setHoveredDay] = useState<number | null>(null);

  const comparison = useMemo(() => {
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

    const isAllOutlets = !selectedOutlet || selectedOutlet === 'ALL';
    const targetNorm = selectedOutlet.trim().toLowerCase();

    const currByDay = new Map<number, number>();
    const prevByDay = new Map<number, number>();
    let prevFullMonthTotal = 0;

    for (const r of records) {
      if (r.menu !== 'dailyRevenue') continue;
      if (!isAllOutlets && (r.outlet ?? '').trim().toLowerCase() !== targetNorm) {
        continue;
      }
      const dStr = (r.date ?? '').trim();
      if (!dStr) continue;
      const dayNum = Number(dStr.slice(8, 10));
      if (!Number.isFinite(dayNum) || dayNum < 1 || dayNum > 31) continue;

      const rev = extractDailyRevenueTotal(r);
      if (rev <= 0) continue;

      if (dStr.startsWith(currPrefix)) {
        if (dayNum <= cutoffDay) {
          currByDay.set(dayNum, (currByDay.get(dayNum) ?? 0) + rev);
        }
      } else if (dStr.startsWith(prevPrefix)) {
        prevFullMonthTotal += rev;
        prevByDay.set(dayNum, (prevByDay.get(dayNum) ?? 0) + rev);
      }
    }

    const points: DayComparisonPoint[] = [];
    let currCum = 0;
    let prevCum = 0;
    let maxDaily = 0;

    for (let d = 1; d <= cutoffDay; d++) {
      const cVal = currByDay.get(d) ?? 0;
      const pVal = d <= prevDaysInMonth ? (prevByDay.get(d) ?? 0) : 0;
      currCum += cVal;
      prevCum += pVal;
      if (cVal > maxDaily) maxDaily = cVal;
      if (pVal > maxDaily) maxDaily = pVal;
      points.push({
        day: d,
        currentDaily: cVal,
        prevDaily: pVal,
        currentCumulative: currCum,
        prevCumulative: prevCum,
        hasPrevDate: d <= prevDaysInMonth,
      });
    }

    const diff = currCum - prevCum;
    const growthPct = prevCum > 0 ? (diff / prevCum) * 100 : null;
    const currMonthLabel = refDate.toLocaleDateString('id-ID', {
      month: 'long',
      year: 'numeric',
    });
    const prevMonthLabel = prevDate.toLocaleDateString('id-ID', {
      month: 'long',
      year: 'numeric',
    });
    const currMonthShort = refDate.toLocaleDateString('id-ID', {
      month: 'short',
    });
    const prevMonthShort = prevDate.toLocaleDateString('id-ID', {
      month: 'short',
    });

    return {
      points,
      cutoffDay,
      currTotal: currCum,
      prevTotal: prevCum,
      prevFullMonthTotal,
      diff,
      growthPct,
      maxDaily,
      maxCumulative: Math.max(currCum, prevCum),
      currMonthLabel,
      prevMonthLabel,
      currMonthShort,
      prevMonthShort,
      hasAnyData: currCum > 0 || prevCum > 0,
    };
  }, [records, selectedOutlet, refDateISO]);

  const activePoint =
    hoveredDay !== null
      ? comparison.points.find((p) => p.day === hoveredDay) ?? null
      : comparison.points[comparison.points.length - 1] ?? null;

  const activeCurrVal = activePoint
    ? chartMode === 'harian'
      ? activePoint.currentDaily
      : activePoint.currentCumulative
    : 0;
  const activePrevVal = activePoint
    ? chartMode === 'harian'
      ? activePoint.prevDaily
      : activePoint.prevCumulative
    : 0;
  const activeDiff = activeCurrVal - activePrevVal;
  const activePct =
    activePrevVal > 0 ? ((activeDiff / activePrevVal) * 100).toFixed(1) : null;

  const yMaxRaw =
    chartMode === 'harian' ? comparison.maxDaily : comparison.maxCumulative;
  const yMax = yMaxRaw > 0 ? yMaxRaw * 1.1 : 1;
  const yTicks = [1, 0.75, 0.5, 0.25, 0];

  // SVG dimensions for Cumulative dual-line chart
  const svgWidth = Math.max(680, comparison.cutoffDay * 28 + 80);
  const svgHeight = 250;
  const padLeft = 66;
  const padRight = 22;
  const padTop = 18;
  const padBottom = 34;
  const plotW = svgWidth - padLeft - padRight;
  const plotH = svgHeight - padTop - padBottom;

  const getX = (dayIdx: number) => {
    if (comparison.points.length <= 1) return padLeft + plotW / 2;
    return padLeft + (dayIdx / (comparison.points.length - 1)) * plotW;
  };
  const getY = (val: number) => padTop + plotH - (val / yMax) * plotH;

  const currLinePoints = comparison.points
    .map((p, idx) => `${getX(idx).toFixed(1)},${getY(p.currentCumulative).toFixed(1)}`)
    .join(' ');
  const prevLinePoints = comparison.points
    .map((p, idx) => `${getX(idx).toFixed(1)},${getY(p.prevCumulative).toFixed(1)}`)
    .join(' ');
  const currAreaPath =
    comparison.points.length > 0
      ? `M ${getX(0).toFixed(1)},${(padTop + plotH).toFixed(1)} ` +
        comparison.points
          .map(
            (p, idx) =>
              `L ${getX(idx).toFixed(1)},${getY(p.currentCumulative).toFixed(1)}`,
          )
          .join(' ') +
        ` L ${getX(comparison.points.length - 1).toFixed(1)},${(padTop + plotH).toFixed(1)} Z`
      : '';

  return (
    <section className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs sm:p-5">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-[#6C3BFF]" />
            <h2 className="text-sm font-extrabold text-slate-900 sm:text-base">
              Grafik Pendapatan Revenue vs Bulan Lalu (Hari Berjalan)
            </h2>
          </div>
          <p className="mt-0.5 text-xs font-medium text-slate-500">
            Perbandingan apple-to-apple Tgl 1 s/d {comparison.cutoffDay}{' '}
            ({comparison.currMonthLabel} vs {comparison.prevMonthLabel}) ·{' '}
            {selectedOutlet === 'ALL' ? 'Semua Outlet' : selectedOutlet}
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1">
          <button
            type="button"
            onClick={() => setChartMode('harian')}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
              chartMode === 'harian'
                ? 'bg-[#6C3BFF] text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <BarChart3 className="h-3.5 w-3.5" />
            <span>Harian</span>
          </button>
          <button
            type="button"
            onClick={() => setChartMode('kumulatif')}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
              chartMode === 'kumulatif'
                ? 'bg-[#1E2A8A] text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <LineChart className="h-3.5 w-3.5" />
            <span>Kumulatif</span>
          </button>
        </div>
      </div>

      {/* KPI Summary Row */}
      <div className="mb-4 grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        <div className="rounded-xl border border-[#6C3BFF]/20 bg-[#F5F2FF] px-3 py-2.5">
          <p className="text-[10px] font-extrabold tracking-wider text-[#6C3BFF] uppercase">
            Bulan Ini (1–{comparison.cutoffDay} {comparison.currMonthShort})
          </p>
          <p className="mt-0.5 font-mono text-base font-extrabold text-[#1E2A8A] tabular-nums sm:text-lg">
            {formatRupiah(comparison.currTotal)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5">
          <p className="text-[10px] font-extrabold tracking-wider text-slate-500 uppercase">
            Bulan Lalu (1–{comparison.cutoffDay} {comparison.prevMonthShort})
          </p>
          <p className="mt-0.5 font-mono text-base font-extrabold text-slate-700 tabular-nums sm:text-lg">
            {formatRupiah(comparison.prevTotal)}
          </p>
          <p className="font-mono text-[10px] font-medium text-slate-400 tabular-nums">
            Full {comparison.prevMonthShort}: {formatRupiah(comparison.prevFullMonthTotal)}
          </p>
        </div>
        <div
          className={`rounded-xl border px-3 py-2.5 ${
            !comparison.hasAnyData
              ? 'border-slate-200 bg-slate-50'
              : comparison.diff >= 0
                ? 'border-emerald-200 bg-emerald-50/70'
                : 'border-rose-200 bg-rose-50/70'
          }`}
        >
          <p
            className={`text-[10px] font-extrabold tracking-wider uppercase ${
              !comparison.hasAnyData
                ? 'text-slate-500'
                : comparison.diff >= 0
                  ? 'text-emerald-700'
                  : 'text-rose-700'
            }`}
          >
            Selisih Hari Berjalan
          </p>
          <p
            className={`mt-0.5 font-mono text-base font-extrabold tabular-nums sm:text-lg ${
              !comparison.hasAnyData
                ? 'text-slate-700'
                : comparison.diff >= 0
                  ? 'text-emerald-800'
                  : 'text-rose-800'
            }`}
          >
            {comparison.hasAnyData
              ? formatVarianceRupiah(comparison.diff)
              : 'Rp 0'}
          </p>
        </div>
        <div
          className={`rounded-xl border px-3 py-2.5 ${
            comparison.growthPct === null
              ? 'border-slate-200 bg-slate-50'
              : comparison.growthPct >= 0
                ? 'border-emerald-200 bg-emerald-50/70'
                : 'border-rose-200 bg-rose-50/70'
          }`}
        >
          <p
            className={`text-[10px] font-extrabold tracking-wider uppercase ${
              comparison.growthPct === null
                ? 'text-slate-500'
                : comparison.growthPct >= 0
                  ? 'text-emerald-700'
                  : 'text-rose-700'
            }`}
          >
            Pertumbuhan MoM
          </p>
          <div
            className={`mt-0.5 flex items-center gap-1.5 font-mono text-base font-extrabold tabular-nums sm:text-lg ${
              comparison.growthPct === null
                ? 'text-slate-500'
                : comparison.growthPct >= 0
                  ? 'text-emerald-800'
                  : 'text-rose-800'
            }`}
          >
            {comparison.growthPct === null ? (
              <>
                <Minus className="h-4 w-4" />
                <span>-</span>
              </>
            ) : comparison.growthPct >= 0 ? (
              <>
                <TrendingUp className="h-4 w-4" />
                <span>+{comparison.growthPct.toFixed(1)}%</span>
              </>
            ) : (
              <>
                <TrendingDown className="h-4 w-4" />
                <span>{comparison.growthPct.toFixed(1)}%</span>
              </>
            )}
          </div>
          <p className="text-[10px] font-medium text-slate-500">
            {comparison.growthPct === null
              ? 'Belum ada pembanding bulan lalu'
              : comparison.growthPct >= 0
                ? 'Naik dari bulan lalu'
                : 'Turun dari bulan lalu'}
          </p>
        </div>
      </div>

      {/* Legend + Active Day Readout */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50/80 px-3 py-2 text-xs">
        <div className="flex flex-wrap items-center gap-4">
          <span className="inline-flex items-center gap-1.5 font-bold text-slate-700">
            <span className="h-2.5 w-2.5 rounded-xs bg-[#6C3BFF]" />
            <span>{comparison.currMonthLabel}</span>
          </span>
          <span className="inline-flex items-center gap-1.5 font-bold text-slate-500">
            <span
              className={`h-2.5 w-2.5 rounded-xs ${
                chartMode === 'harian' ? 'bg-slate-300' : 'border-t-2 border-dashed border-slate-500 bg-transparent'
              }`}
            />
            <span>{comparison.prevMonthLabel}</span>
          </span>
        </div>

        {activePoint && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px] tabular-nums">
            <span className="font-sans font-extrabold text-[#1E2A8A]">
              {chartMode === 'harian' ? `Tgl ${activePoint.day}` : `s/d Tgl ${activePoint.day}`}:
            </span>
            <span className="font-bold text-[#6C3BFF]">
              {comparison.currMonthShort} {formatRupiah(activeCurrVal)}
            </span>
            <span className="text-slate-400">vs</span>
            <span className="font-bold text-slate-600">
              {activePoint.hasPrevDate
                ? `${comparison.prevMonthShort} ${formatRupiah(activePrevVal)}`
                : `${comparison.prevMonthShort} (t/a)`}
            </span>
            {(activeCurrVal > 0 || activePrevVal > 0) && (
              <span
                className={`font-extrabold ${
                  activeDiff >= 0 ? 'text-emerald-700' : 'text-rose-700'
                }`}
              >
                ({formatVarianceRupiah(activeDiff)}
                {activePct !== null ? ` · ${activeDiff >= 0 ? '+' : ''}${activePct}%` : ''})
              </span>
            )}
          </div>
        )}
      </div>

      {/* Chart Area */}
      <div className="overflow-x-auto rounded-xl bg-[#F4F5F9]/70 p-3 sm:p-4">
        {!comparison.hasAnyData ? (
          <div className="flex h-48 items-center justify-center text-center text-xs font-medium text-slate-500">
            Belum ada data Daily Revenue untuk {comparison.currMonthLabel} atau{' '}
            {comparison.prevMonthLabel}.
          </div>
        ) : chartMode === 'harian' ? (
          <div
            className="relative"
            style={{ minWidth: `${Math.max(600, comparison.cutoffDay * 32)}px` }}
          >
            {/* Horizontal gridlines + Y labels */}
            <div className="relative h-56 pl-16">
              {yTicks.map((ratio) => (
                <div
                  key={`ytick-bar-${ratio}`}
                  className="pointer-events-none absolute right-0 left-0 flex items-center"
                  style={{ bottom: `${ratio * 100}%` }}
                >
                  <span className="w-14 pr-2 text-right font-mono text-[10px] font-semibold text-slate-400 tabular-nums">
                    {formatCompactRupiah(yMax * ratio)}
                  </span>
                  <div className="flex-1 border-t border-dashed border-slate-200/90" />
                </div>
              ))}

              {/* Bars */}
              <div className="relative z-10 flex h-full items-end gap-1 pl-1">
                {comparison.points.map((pt) => {
                  const currH =
                    pt.currentDaily > 0
                      ? Math.max(2, (pt.currentDaily / yMax) * 100)
                      : 0;
                  const prevH =
                    pt.prevDaily > 0
                      ? Math.max(2, (pt.prevDaily / yMax) * 100)
                      : 0;
                  const isActive = activePoint?.day === pt.day;
                  return (
                    <div
                      key={`rev-cmp-bar-${pt.day}`}
                      onMouseEnter={() => setHoveredDay(pt.day)}
                      onMouseLeave={() => setHoveredDay(null)}
                      onClick={() => setHoveredDay(pt.day)}
                      className={`group flex h-full flex-1 cursor-pointer flex-col items-center justify-end rounded-t-md px-0.5 transition-colors ${
                        isActive ? 'bg-[#6C3BFF]/8' : 'hover:bg-slate-200/40'
                      }`}
                    >
                      <div className="flex h-full w-full items-end justify-center gap-0.5">
                        <div
                          title={`Tgl ${pt.day} ${comparison.prevMonthShort}: ${formatRupiah(pt.prevDaily)}`}
                          className={`w-[44%] rounded-t-xs transition-all duration-200 ${
                            isActive ? 'bg-slate-400' : 'bg-slate-300'
                          }`}
                          style={{ height: `${prevH}%` }}
                        />
                        <div
                          title={`Tgl ${pt.day} ${comparison.currMonthShort}: ${formatRupiah(pt.currentDaily)}`}
                          className={`w-[44%] rounded-t-xs transition-all duration-200 ${
                            isActive ? 'bg-[#1E2A8A]' : 'bg-[#6C3BFF]'
                          }`}
                          style={{ height: `${currH}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* X-axis day numbers */}
            <div className="mt-1.5 flex gap-1 pl-17">
              {comparison.points.map((pt) => {
                const isActive = activePoint?.day === pt.day;
                return (
                  <div
                    key={`rev-cmp-xlbl-${pt.day}`}
                    onMouseEnter={() => setHoveredDay(pt.day)}
                    onClick={() => setHoveredDay(pt.day)}
                    className={`flex-1 cursor-pointer text-center font-mono text-[10px] tabular-nums ${
                      isActive
                        ? 'font-extrabold text-[#1E2A8A]'
                        : 'font-semibold text-slate-500'
                    }`}
                  >
                    {pt.day}
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <svg
            viewBox={`0 0 ${svgWidth} ${svgHeight}`}
            className="h-64 w-full"
            style={{ minWidth: `${Math.max(600, comparison.cutoffDay * 26)}px` }}
            role="img"
            aria-label="Grafik Kumulatif Revenue Bulan Ini vs Bulan Lalu"
          >
            {/* Gridlines */}
            {yTicks.map((ratio) => {
              const y = padTop + plotH - ratio * plotH;
              return (
                <g key={`ytick-line-${ratio}`}>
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

            {/* Current month soft area fill */}
            {currAreaPath && (
              <path d={currAreaPath} fill="#6C3BFF" fillOpacity="0.10" />
            )}

            {/* Previous month dashed line */}
            {prevLinePoints && (
              <polyline
                fill="none"
                stroke="#64748B"
                strokeWidth="2.2"
                strokeDasharray="6 4"
                strokeLinejoin="round"
                strokeLinecap="round"
                points={prevLinePoints}
              />
            )}

            {/* Current month solid line */}
            {currLinePoints && (
              <polyline
                fill="none"
                stroke="#6C3BFF"
                strokeWidth="2.8"
                strokeLinejoin="round"
                strokeLinecap="round"
                points={currLinePoints}
              />
            )}

            {/* Hover crosshair & dots */}
            {comparison.points.map((pt, idx) => {
              const x = getX(idx);
              const yc = getY(pt.currentCumulative);
              const yp = getY(pt.prevCumulative);
              const isActive = activePoint?.day === pt.day;
              const colW =
                comparison.points.length > 1
                  ? plotW / (comparison.points.length - 1)
                  : plotW;
              return (
                <g
                  key={`line-pt-${pt.day}`}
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
                  {isActive && (
                    <line
                      x1={x}
                      y1={padTop}
                      x2={x}
                      y2={padTop + plotH}
                      stroke="#6C3BFF"
                      strokeOpacity="0.35"
                      strokeWidth="1.5"
                    />
                  )}
                  <circle
                    cx={x}
                    cy={yp}
                    r={isActive ? 4.5 : 2.5}
                    fill="#64748B"
                    stroke="#FFFFFF"
                    strokeWidth="1.5"
                  />
                  <circle
                    cx={x}
                    cy={yc}
                    r={isActive ? 5.2 : 3}
                    fill="#6C3BFF"
                    stroke="#FFFFFF"
                    strokeWidth="1.5"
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
    </section>
  );
}
