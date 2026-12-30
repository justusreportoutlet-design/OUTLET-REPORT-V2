import { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, CalendarRange } from 'lucide-react';
import type { SubmissionRecord } from '../types/report';
import {
  MONTH_NAMES_ID,
  formatRupiah,
  parseNumericInput,
} from '../utils/analytics';

interface WeekCompareRow {
  weekNum: number;
  rangeLabel: string;
  prevRangeLabel: string;
  wdCur: number;
  wdCurDays: number;
  wdPrev: number;
  wdPrevDays: number;
  weCur: number;
  weCurDays: number;
  wePrev: number;
  wePrevDays: number;
  totCur: number;
  totPrev: number;
}

interface MonthCompareData {
  year: number;
  monthIdx: number;
  monthLabel: string;
  prevMonthLabel: string;
  weeks: WeekCompareRow[];
  totals: {
    wdCur: number;
    wdCurDays: number;
    wdPrev: number;
    wdPrevDays: number;
    weCur: number;
    weCurDays: number;
    wePrev: number;
    wePrevDays: number;
    totCur: number;
    totPrev: number;
  };
  hasAnyData: boolean;
}

interface WeeklyWeekdayWeekendCompareTableProps {
  mode: 'monthly' | 'yearly';
  records: SubmissionRecord[];
  refDate: Date;
  outletLabel?: string;
}

function getMonthDailyTotalsMap(
  records: SubmissionRecord[],
  year: number,
  monthIdx: number,
): Map<number, number> {
  const days = new Date(year, monthIdx + 1, 0).getDate();
  const prefix = `${year}-${String(monthIdx + 1).padStart(2, '0')}`;
  const map = new Map<number, number>();

  for (const r of records) {
    if (!r.date || !r.date.startsWith(prefix)) continue;
    const dayNum = Number(r.date.slice(8, 10));
    if (!Number.isFinite(dayNum) || dayNum < 1 || dayNum > days) continue;
    const vals = r.vals ?? [];
    const lunch = parseNumericInput(vals[1]);
    const closingRev = parseNumericInput(vals[11]);
    const dinner =
      (vals[4] ?? '').trim() !== ''
        ? parseNumericInput(vals[4])
        : closingRev > 0
          ? Math.max(0, closingRev - lunch)
          : 0;
    const total = closingRev > 0 ? closingRev : lunch + dinner;
    map.set(dayNum, (map.get(dayNum) ?? 0) + total);
  }
  return map;
}

function getWeekRanges(daysInMonth: number): Array<[number, number, number]> {
  return [
    [1, 1, Math.min(7, daysInMonth)],
    [2, 8, Math.min(15, daysInMonth)],
    [3, 16, Math.min(22, daysInMonth)],
    [4, 23, daysInMonth],
  ];
}

function aggregateRangeByWdWe(
  year: number,
  monthIdx: number,
  startDay: number,
  endDay: number,
  byDay: Map<number, number>,
): { wdTotal: number; wdDays: number; weTotal: number; weDays: number } {
  let wdTotal = 0;
  let wdDays = 0;
  let weTotal = 0;
  let weDays = 0;
  for (let d = startDay; d <= endDay; d++) {
    const dow = new Date(year, monthIdx, d).getDay();
    const isWeekend = dow === 0 || dow === 6;
    const rev = byDay.get(d) ?? 0;
    if (isWeekend) {
      weTotal += rev;
      if (rev > 0) weDays += 1;
    } else {
      wdTotal += rev;
      if (rev > 0) wdDays += 1;
    }
  }
  return { wdTotal, wdDays, weTotal, weDays };
}

function buildMonthCompareData(
  records: SubmissionRecord[],
  year: number,
  monthIdx: number,
): MonthCompareData {
  const prevYear = monthIdx === 0 ? year - 1 : year;
  const prevMonthIdx = monthIdx === 0 ? 11 : monthIdx - 1;
  const curDays = new Date(year, monthIdx + 1, 0).getDate();
  const prevDays = new Date(prevYear, prevMonthIdx + 1, 0).getDate();

  const curMap = getMonthDailyTotalsMap(records, year, monthIdx);
  const prevMap = getMonthDailyTotalsMap(records, prevYear, prevMonthIdx);

  const curRanges = getWeekRanges(curDays);
  const prevRanges = getWeekRanges(prevDays);

  let wdCurSum = 0;
  let wdCurDaysSum = 0;
  let wdPrevSum = 0;
  let wdPrevDaysSum = 0;
  let weCurSum = 0;
  let weCurDaysSum = 0;
  let wePrevSum = 0;
  let wePrevDaysSum = 0;

  const weeks: WeekCompareRow[] = curRanges.map(([wNum, cs, ce], idx) => {
    const [, ps, pe] = prevRanges[idx];
    const curAgg = aggregateRangeByWdWe(year, monthIdx, cs, ce, curMap);
    const prevAgg = aggregateRangeByWdWe(prevYear, prevMonthIdx, ps, pe, prevMap);
    wdCurSum += curAgg.wdTotal;
    wdCurDaysSum += curAgg.wdDays;
    wdPrevSum += prevAgg.wdTotal;
    wdPrevDaysSum += prevAgg.wdDays;
    weCurSum += curAgg.weTotal;
    weCurDaysSum += curAgg.weDays;
    wePrevSum += prevAgg.weTotal;
    wePrevDaysSum += prevAgg.weDays;

    return {
      weekNum: wNum,
      rangeLabel: `${cs}–${ce}`,
      prevRangeLabel: `${ps}–${pe}`,
      wdCur: curAgg.wdTotal,
      wdCurDays: curAgg.wdDays,
      wdPrev: prevAgg.wdTotal,
      wdPrevDays: prevAgg.wdDays,
      weCur: curAgg.weTotal,
      weCurDays: curAgg.weDays,
      wePrev: prevAgg.weTotal,
      wePrevDays: prevAgg.weDays,
      totCur: curAgg.wdTotal + curAgg.weTotal,
      totPrev: prevAgg.wdTotal + prevAgg.weTotal,
    };
  });

  const totCur = wdCurSum + weCurSum;
  const totPrev = wdPrevSum + wePrevSum;

  return {
    year,
    monthIdx,
    monthLabel: `${MONTH_NAMES_ID[monthIdx]} ${year}`,
    prevMonthLabel: `${MONTH_NAMES_ID[prevMonthIdx]} ${prevYear}`,
    weeks,
    totals: {
      wdCur: wdCurSum,
      wdCurDays: wdCurDaysSum,
      wdPrev: wdPrevSum,
      wdPrevDays: wdPrevDaysSum,
      weCur: weCurSum,
      weCurDays: weCurDaysSum,
      wePrev: wePrevSum,
      wePrevDays: wePrevDaysSum,
      totCur,
      totPrev,
    },
    hasAnyData: totCur > 0 || totPrev > 0,
  };
}

function VarianceCell({ current, previous }: { current: number; previous: number }) {
  const diff = current - previous;
  const pct =
    previous > 0 ? ((diff / previous) * 100).toFixed(1) : current > 0 ? 'Baru' : '0.0';
  const isUp = diff > 0;
  const isDown = diff < 0;
  const toneCls = isUp
    ? 'text-emerald-700'
    : isDown
      ? 'text-rose-700'
      : 'text-slate-500';
  if (current === 0 && previous === 0) {
    return <span className="font-mono text-[11px] text-slate-400">-</span>;
  }
  return (
    <div className={`flex flex-col items-end leading-tight tabular-nums ${toneCls}`}>
      <span className="font-mono text-[11px] font-extrabold whitespace-nowrap">
        {diff >= 0 ? '+' : '-'}
        {formatRupiah(Math.abs(diff))}
      </span>
      <span className="text-[10px] font-bold whitespace-nowrap">
        {pct === 'Baru' ? 'Baru' : `${diff >= 0 ? '+' : ''}${pct}%`}
      </span>
    </div>
  );
}

function WeekCompareInnerTable({ data }: { data: MonthCompareData }) {
  const shortCur = MONTH_NAMES_ID[data.monthIdx].slice(0, 3);
  const prevIdx = data.monthIdx === 0 ? 11 : data.monthIdx - 1;
  const shortPrev = MONTH_NAMES_ID[prevIdx].slice(0, 3);

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[920px] border-collapse text-right text-[11px]">
        <thead>
          <tr className="bg-[#1E2A8A] text-[10px] font-extrabold tracking-wide text-white uppercase">
            <th
              rowSpan={2}
              className="border-r border-white/15 px-3 py-2 text-left whitespace-nowrap"
            >
              Minggu
            </th>
            <th
              colSpan={3}
              className="border-r border-white/15 bg-[#1D4ED8] px-3 py-1.5 text-center"
            >
              Weekday (Senin – Jumat)
            </th>
            <th
              colSpan={3}
              className="border-r border-white/15 bg-[#6C3BFF] px-3 py-1.5 text-center"
            >
              Weekend (Sabtu – Minggu)
            </th>
            <th colSpan={3} className="bg-[#0F172A] px-3 py-1.5 text-center">
              Total Mingguan
            </th>
          </tr>
          <tr className="bg-slate-100 text-[10px] font-extrabold text-slate-700 uppercase">
            <th className="px-2.5 py-2 whitespace-nowrap">{shortCur}</th>
            <th className="px-2.5 py-2 whitespace-nowrap">{shortPrev} (Lalu)</th>
            <th className="border-r border-slate-200 px-2.5 py-2 whitespace-nowrap">
              Selisih / %
            </th>
            <th className="px-2.5 py-2 whitespace-nowrap">{shortCur}</th>
            <th className="px-2.5 py-2 whitespace-nowrap">{shortPrev} (Lalu)</th>
            <th className="border-r border-slate-200 px-2.5 py-2 whitespace-nowrap">
              Selisih / %
            </th>
            <th className="px-2.5 py-2 whitespace-nowrap">{shortCur}</th>
            <th className="px-2.5 py-2 whitespace-nowrap">{shortPrev} (Lalu)</th>
            <th className="px-2.5 py-2 whitespace-nowrap">Selisih / %</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-200/80 bg-white">
          {data.weeks.map((w) => (
            <tr key={`${data.monthLabel}-w${w.weekNum}`} className="hover:bg-slate-50/80">
              <td className="border-r border-slate-100 px-3 py-2 text-left whitespace-nowrap">
                <div className="font-extrabold text-[#1E2A8A]">
                  Week {w.weekNum}{' '}
                  <span className="font-mono text-[10px] font-semibold text-slate-500">
                    ({w.rangeLabel} {shortCur})
                  </span>
                </div>
                <div className="text-[9.5px] font-medium text-slate-400">
                  vs {w.prevRangeLabel} {shortPrev}
                </div>
              </td>

              {/* Weekday */}
              <td className="px-2.5 py-2 tabular-nums">
                <div className="font-mono font-bold text-slate-900 whitespace-nowrap">
                  {w.wdCur > 0 ? formatRupiah(w.wdCur) : '-'}
                </div>
                {w.wdCurDays > 0 && (
                  <div className="text-[9.5px] text-slate-500 whitespace-nowrap">
                    {w.wdCurDays} hr · avg {formatRupiah(Math.round(w.wdCur / w.wdCurDays))}
                  </div>
                )}
              </td>
              <td className="px-2.5 py-2 tabular-nums">
                <div className="font-mono font-semibold text-slate-600 whitespace-nowrap">
                  {w.wdPrev > 0 ? formatRupiah(w.wdPrev) : '-'}
                </div>
                {w.wdPrevDays > 0 && (
                  <div className="text-[9.5px] text-slate-400 whitespace-nowrap">
                    {w.wdPrevDays} hr · avg {formatRupiah(Math.round(w.wdPrev / w.wdPrevDays))}
                  </div>
                )}
              </td>
              <td className="border-r border-slate-100 px-2.5 py-2">
                <VarianceCell current={w.wdCur} previous={w.wdPrev} />
              </td>

              {/* Weekend */}
              <td className="px-2.5 py-2 tabular-nums">
                <div className="font-mono font-bold text-slate-900 whitespace-nowrap">
                  {w.weCur > 0 ? formatRupiah(w.weCur) : '-'}
                </div>
                {w.weCurDays > 0 && (
                  <div className="text-[9.5px] text-slate-500 whitespace-nowrap">
                    {w.weCurDays} hr · avg {formatRupiah(Math.round(w.weCur / w.weCurDays))}
                  </div>
                )}
              </td>
              <td className="px-2.5 py-2 tabular-nums">
                <div className="font-mono font-semibold text-slate-600 whitespace-nowrap">
                  {w.wePrev > 0 ? formatRupiah(w.wePrev) : '-'}
                </div>
                {w.wePrevDays > 0 && (
                  <div className="text-[9.5px] text-slate-400 whitespace-nowrap">
                    {w.wePrevDays} hr · avg {formatRupiah(Math.round(w.wePrev / w.wePrevDays))}
                  </div>
                )}
              </td>
              <td className="border-r border-slate-100 px-2.5 py-2">
                <VarianceCell current={w.weCur} previous={w.wePrev} />
              </td>

              {/* Total Week */}
              <td className="px-2.5 py-2 font-mono font-extrabold text-[#1E2A8A] tabular-nums whitespace-nowrap">
                {w.totCur > 0 ? formatRupiah(w.totCur) : '-'}
              </td>
              <td className="px-2.5 py-2 font-mono font-semibold text-slate-600 tabular-nums whitespace-nowrap">
                {w.totPrev > 0 ? formatRupiah(w.totPrev) : '-'}
              </td>
              <td className="px-2.5 py-2">
                <VarianceCell current={w.totCur} previous={w.totPrev} />
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="border-t-2 border-[#1E2A8A]/20 bg-indigo-50/75 font-extrabold text-[#1E2A8A]">
            <td className="border-r border-indigo-200/60 px-3 py-2.5 text-left uppercase whitespace-nowrap">
              TOTAL {shortCur}
            </td>
            <td className="px-2.5 py-2.5 font-mono tabular-nums whitespace-nowrap">
              {formatRupiah(data.totals.wdCur)}
            </td>
            <td className="px-2.5 py-2.5 font-mono text-slate-700 tabular-nums whitespace-nowrap">
              {formatRupiah(data.totals.wdPrev)}
            </td>
            <td className="border-r border-indigo-200/60 px-2.5 py-2.5">
              <VarianceCell
                current={data.totals.wdCur}
                previous={data.totals.wdPrev}
              />
            </td>
            <td className="px-2.5 py-2.5 font-mono tabular-nums whitespace-nowrap">
              {formatRupiah(data.totals.weCur)}
            </td>
            <td className="px-2.5 py-2.5 font-mono text-slate-700 tabular-nums whitespace-nowrap">
              {formatRupiah(data.totals.wePrev)}
            </td>
            <td className="border-r border-indigo-200/60 px-2.5 py-2.5">
              <VarianceCell
                current={data.totals.weCur}
                previous={data.totals.wePrev}
              />
            </td>
            <td className="px-2.5 py-2.5 font-mono tabular-nums whitespace-nowrap">
              {formatRupiah(data.totals.totCur)}
            </td>
            <td className="px-2.5 py-2.5 font-mono text-slate-700 tabular-nums whitespace-nowrap">
              {formatRupiah(data.totals.totPrev)}
            </td>
            <td className="px-2.5 py-2.5">
              <VarianceCell
                current={data.totals.totCur}
                previous={data.totals.totPrev}
              />
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

export function WeeklyWeekdayWeekendCompareTable({
  mode,
  records,
  refDate,
  outletLabel,
}: WeeklyWeekdayWeekendCompareTableProps) {
  const year = refDate.getFullYear();
  const monthIdx = refDate.getMonth();

  const [monthlyOpen, setMonthlyOpen] = useState(true);
  const [expandedMonths, setExpandedMonths] = useState<Set<number>>(
    () => new Set([monthIdx]),
  );

  const monthlyData = useMemo(
    () => (mode === 'monthly' ? buildMonthCompareData(records, year, monthIdx) : null),
    [mode, records, year, monthIdx],
  );

  const yearlyMonths = useMemo(() => {
    if (mode !== 'yearly') return [];
    return Array.from({ length: 12 }, (_, idx) =>
      buildMonthCompareData(records, year, idx),
    );
  }, [mode, records, year]);

  const yearlyTotals = useMemo(() => {
    return yearlyMonths.reduce(
      (acc, m) => ({
        wdCur: acc.wdCur + m.totals.wdCur,
        wdPrev: acc.wdPrev + m.totals.wdPrev,
        weCur: acc.weCur + m.totals.weCur,
        wePrev: acc.wePrev + m.totals.wePrev,
        totCur: acc.totCur + m.totals.totCur,
        totPrev: acc.totPrev + m.totals.totPrev,
      }),
      { wdCur: 0, wdPrev: 0, weCur: 0, wePrev: 0, totCur: 0, totPrev: 0 },
    );
  }, [yearlyMonths]);

  const toggleMonth = (idx: number) => {
    setExpandedMonths((prev) => {
      const next = new Set(prev);
      if (next.has(idx)) next.delete(idx);
      else next.add(idx);
      return next;
    });
  };

  if (mode === 'monthly' && monthlyData) {
    return (
      <div className="overflow-hidden rounded-[18px] border border-slate-200/90 bg-white shadow-xs">
        <button
          type="button"
          onClick={() => setMonthlyOpen((o) => !o)}
          aria-expanded={monthlyOpen}
          className="flex w-full items-center justify-between gap-3 bg-[#1E2A8A] px-4 py-3 text-left text-white transition-colors hover:bg-[#2434A3]"
        >
          <div className="flex min-w-0 items-center gap-2.5">
            {monthlyOpen ? (
              <ChevronDown className="h-4 w-4 shrink-0 text-[#FBBF24]" />
            ) : (
              <ChevronRight className="h-4 w-4 shrink-0 text-[#FBBF24]" />
            )}
            <CalendarRange className="h-4 w-4 shrink-0 text-[#FBBF24]" />
            <div className="min-w-0">
              <div className="truncate text-xs font-extrabold tracking-wide uppercase">
                Weekly Revenue Weekday &amp; Weekend vs Bulan Sebelumnya
              </div>
              <div className="truncate text-[10.5px] font-medium text-indigo-200">
                {monthlyData.monthLabel} dibandingkan dengan{' '}
                {monthlyData.prevMonthLabel}
                {outletLabel ? ` · ${outletLabel}` : ''}
              </div>
            </div>
          </div>
          <span className="shrink-0 rounded-lg bg-white/15 px-2.5 py-1 text-[10px] font-bold text-white">
            {monthlyOpen ? 'Tutup' : 'Buka'}
          </span>
        </button>
        {monthlyOpen && <WeekCompareInnerTable data={monthlyData} />}
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-[18px] border border-slate-200/90 bg-white shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 bg-[#1E2A8A] px-4 py-3 text-white">
        <div className="flex min-w-0 items-center gap-2.5">
          <CalendarRange className="h-4 w-4 shrink-0 text-[#FBBF24]" />
          <div className="min-w-0">
            <h3 className="truncate text-xs font-extrabold tracking-wide uppercase">
              Weekly Revenue Weekday &amp; Weekend Tahunan ({year}) — Compare Bulan Sebelumnya
            </h3>
            <p className="truncate text-[10.5px] font-medium text-indigo-200">
              Klik tanda panah pada setiap bulan untuk membuka / menutup rincian Week 1 – Week 4
              {outletLabel ? ` · ${outletLabel}` : ''}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() =>
              setExpandedMonths(new Set(Array.from({ length: 12 }, (_, i) => i)))
            }
            className="rounded-lg border border-white/25 bg-white/10 px-2.5 py-1 text-[10.5px] font-bold text-white transition-colors hover:bg-white/20"
          >
            Buka Semua
          </button>
          <button
            type="button"
            onClick={() => setExpandedMonths(new Set())}
            className="rounded-lg border border-white/25 bg-white/10 px-2.5 py-1 text-[10.5px] font-bold text-white transition-colors hover:bg-white/20"
          >
            Tutup Semua
          </button>
        </div>
      </div>

      {/* Column legend row */}
      <div className="hidden grid-cols-[minmax(190px,1.5fr)_1fr_1fr_1fr_0.9fr] items-center gap-2 border-b border-slate-200 bg-slate-50 px-4 py-2 text-[10px] font-extrabold tracking-wide text-slate-600 uppercase md:grid">
        <span>Bulan</span>
        <span className="text-right">Weekday vs Lalu</span>
        <span className="text-right">Weekend vs Lalu</span>
        <span className="text-right">Total vs Lalu</span>
        <span className="text-right">Rincian</span>
      </div>

      <div className="divide-y divide-slate-200">
        {yearlyMonths.map((m) => {
          const isOpen = expandedMonths.has(m.monthIdx);
          return (
            <div key={`yr-wdwe-${m.year}-${m.monthIdx}`}>
              <button
                type="button"
                onClick={() => toggleMonth(m.monthIdx)}
                aria-expanded={isOpen}
                className={`grid w-full grid-cols-1 items-center gap-2 px-4 py-2.5 text-left transition-colors md:grid-cols-[minmax(190px,1.5fr)_1fr_1fr_1fr_0.9fr] ${
                  isOpen
                    ? 'bg-indigo-50/75 hover:bg-indigo-50'
                    : m.hasAnyData
                      ? 'bg-white hover:bg-slate-50'
                      : 'bg-slate-50/40 text-slate-400 hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center gap-2">
                  <span
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border transition-colors ${
                      isOpen
                        ? 'border-[#1E2A8A] bg-[#1E2A8A] text-white'
                        : 'border-slate-300 bg-white text-slate-700'
                    }`}
                  >
                    {isOpen ? (
                      <ChevronDown className="h-3.5 w-3.5" />
                    ) : (
                      <ChevronRight className="h-3.5 w-3.5" />
                    )}
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold text-slate-900">
                      {m.monthLabel}
                    </div>
                    <div className="text-[10px] font-medium text-slate-500">
                      vs {m.prevMonthLabel}
                    </div>
                  </div>
                </div>

                {/* Weekday Summary */}
                <div className="flex items-center justify-between md:flex-col md:items-end md:justify-center">
                  <span className="text-[10px] font-bold text-slate-500 md:hidden">
                    Weekday
                  </span>
                  <div className="text-right tabular-nums">
                    <div className="font-mono text-[11px] font-bold text-slate-900">
                      {m.totals.wdCur > 0 ? formatRupiah(m.totals.wdCur) : '-'}
                    </div>
                    <VarianceCell
                      current={m.totals.wdCur}
                      previous={m.totals.wdPrev}
                    />
                  </div>
                </div>

                {/* Weekend Summary */}
                <div className="flex items-center justify-between md:flex-col md:items-end md:justify-center">
                  <span className="text-[10px] font-bold text-slate-500 md:hidden">
                    Weekend
                  </span>
                  <div className="text-right tabular-nums">
                    <div className="font-mono text-[11px] font-bold text-slate-900">
                      {m.totals.weCur > 0 ? formatRupiah(m.totals.weCur) : '-'}
                    </div>
                    <VarianceCell
                      current={m.totals.weCur}
                      previous={m.totals.wePrev}
                    />
                  </div>
                </div>

                {/* Total Summary */}
                <div className="flex items-center justify-between md:flex-col md:items-end md:justify-center">
                  <span className="text-[10px] font-bold text-slate-500 md:hidden">
                    Total
                  </span>
                  <div className="text-right tabular-nums">
                    <div className="font-mono text-[11px] font-extrabold text-[#1E2A8A]">
                      {m.totals.totCur > 0 ? formatRupiah(m.totals.totCur) : '-'}
                    </div>
                    <VarianceCell
                      current={m.totals.totCur}
                      previous={m.totals.totPrev}
                    />
                  </div>
                </div>

                <div className="flex justify-end">
                  <span
                    className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${
                      isOpen
                        ? 'bg-[#1E2A8A] text-white'
                        : 'border border-slate-200 bg-white text-slate-600'
                    }`}
                  >
                    {isOpen ? 'Tutup Week' : 'Lihat Week'}
                  </span>
                </div>
              </button>

              {isOpen && (
                <div className="border-t border-indigo-200/70 bg-slate-50/40 p-2 sm:p-3">
                  <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
                    <WeekCompareInnerTable data={m} />
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Yearly Grand Total Footer */}
      <div className="grid grid-cols-1 gap-2 border-t-2 border-[#1E2A8A]/25 bg-indigo-50 px-4 py-3 text-right md:grid-cols-[minmax(190px,1.5fr)_1fr_1fr_1fr_0.9fr]">
        <div className="text-left text-xs font-black tracking-wide text-[#1E2A8A] uppercase">
          TOTAL TAHUN {year}
        </div>
        <div>
          <div className="font-mono text-[11px] font-extrabold text-slate-900 tabular-nums">
            {formatRupiah(yearlyTotals.wdCur)}
          </div>
          <div className="text-[9.5px] font-semibold text-slate-500">
            Total Weekday
          </div>
        </div>
        <div>
          <div className="font-mono text-[11px] font-extrabold text-slate-900 tabular-nums">
            {formatRupiah(yearlyTotals.weCur)}
          </div>
          <div className="text-[9.5px] font-semibold text-slate-500">
            Total Weekend
          </div>
        </div>
        <div>
          <div className="font-mono text-[11px] font-black text-[#1E2A8A] tabular-nums">
            {formatRupiah(yearlyTotals.totCur)}
          </div>
          <div className="text-[9.5px] font-semibold text-slate-500">
            Total Revenue
          </div>
        </div>
        <div className="hidden md:block" />
      </div>
    </div>
  );
}
