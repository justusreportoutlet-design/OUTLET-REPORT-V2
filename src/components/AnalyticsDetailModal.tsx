import { useEffect, useMemo, useState } from 'react';
import { ExternalLink, X } from 'lucide-react';
import {
  GSI_COLS,
  OUTLETS,
  PC_CATS,
} from '../data/menus';
import type { SubmissionRecord } from '../types/report';
import {
  EYE_REPORT_PERIODS,
  MONTH_NAMES_ID,
  computeAnalytics,
  computeGoogleReviewRating,
  computeGsiScore,
  computeOutletPeriodData,
  computeRecapSubjectSummary,
  formatRupiah,
  formatVarianceRupiah,
  getMonthWeekNumber,
  getMonthWeekRanges,
  getReportPeriodBadgeText,
  matchesReportPeriod,
  parseNumericInput,
  type EyeReportPeriod,
} from '../utils/analytics';
import { useCurrentDayDate } from '../utils/useCurrentDayDate';
import {
  computeLatestActiveMomDelta,
  computeMomDelta,
  formatMomText,
  getMomColorClass,
} from './MomGrowthBadge';

export type AnalyticsDetailScope =
  | 'revenue'
  | 'today'
  | 'mtdRevenue'
  | 'mtdBudget'
  | 'mtdForecast'
  | 'pettyCash'
  | 'gsi'
  | 'googleReview'
  | 'todayTarget';

interface AnalyticsDetailModalProps {
  scope: AnalyticsDetailScope | null;
  records: SubmissionRecord[];
  selectedOutlet: string;
  onClose: () => void;
  onOpenMenuReport: (menuId: string) => void;
}

interface ModalTableCell {
  text: string;
  className?: string;
}

interface ModalTableRow {
  key: string;
  cells: ModalTableCell[];
}

function ModalCategoryTable({
  title,
  columns,
  rows,
  totalRow,
}: {
  title: string;
  columns: string[];
  rows: ModalTableRow[];
  totalRow: ModalTableCell[];
}) {
  return (
    <div className="space-y-1.5">
      <h3 className="text-xs font-extrabold tracking-wide text-[#1E2A8A] uppercase">
        {title}
      </h3>
      <div className="overflow-x-auto rounded-xl border border-slate-200">
        <table className="w-full min-w-[540px] border-collapse text-right text-xs">
          <thead>
            <tr className="bg-[#1E2A8A] text-[11px] font-bold tracking-wider text-white uppercase">
              {columns.map((col, idx) => (
                <th
                  key={col}
                  className={`px-3 py-2 whitespace-nowrap ${
                    idx === 0 ? 'text-left' : 'text-right'
                  }`}
                >
                  {col}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="font-mono tabular-nums text-slate-800">
            {rows.map((row) => (
              <tr
                key={row.key}
                className="border-b border-slate-100 even:bg-[#F4F5F9] last:border-b-0"
              >
                {row.cells.map((cell, idx) => (
                  <td
                    key={`${row.key}-${idx}`}
                    className={`px-3 py-2 whitespace-nowrap ${
                      idx === 0
                        ? 'text-left font-sans font-bold text-[#1E2A8A]'
                        : ''
                    } ${cell.className ?? ''}`}
                  >
                    {cell.text}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
          <tfoot className="font-mono tabular-nums">
            <tr className="bg-[#EEF2FF] font-extrabold text-[#1E2A8A]">
              {totalRow.map((cell, idx) => (
                <td
                  key={`total-${idx}`}
                  className={`px-3 py-2 whitespace-nowrap ${
                    idx === 0 ? 'text-left font-sans' : ''
                  } ${cell.className ?? ''}`}
                >
                  {cell.text}
                </td>
              ))}
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
}

const SCOPE_META: Record<
  AnalyticsDetailScope,
  { title: string; targetMenuId: string; targetLabel: string }
> = {
  revenue: {
    title: 'Detail Laporan Analitik Revenue',
    targetMenuId: 'dailyRevenue',
    targetLabel: 'Buka Laporan Daily Revenue',
  },
  today: {
    title: 'Detail Today Revenue',
    targetMenuId: 'dailyRevenue',
    targetLabel: 'Buka Laporan Daily Revenue',
  },
  mtdRevenue: {
    title: 'Detail MTD Revenue',
    targetMenuId: 'dailyRevenue',
    targetLabel: 'Buka Laporan Daily Revenue',
  },
  mtdBudget: {
    title: 'Detail MTD Budget & Target',
    targetMenuId: 'dailyRevenue',
    targetLabel: 'Buka Laporan Daily Revenue',
  },
  mtdForecast: {
    title: 'Detail MTD Forecast Revenue',
    targetMenuId: 'dailyRevenue',
    targetLabel: 'Buka Laporan Daily Revenue',
  },
  pettyCash: {
    title: 'Detail Patty Cash Expenses',
    targetMenuId: 'pettyCash',
    targetLabel: 'Buka Laporan Patty Cash',
  },
  gsi: {
    title: 'Detail GSI Review',
    targetMenuId: 'gsi',
    targetLabel: 'Buka Laporan GSI',
  },
  googleReview: {
    title: 'Detail Google Review',
    targetMenuId: 'googleReview',
    targetLabel: 'Buka Laporan Google Review',
  },
  todayTarget: {
    title: 'Detail Today Target vs Revenue',
    targetMenuId: 'dailyRevenue',
    targetLabel: 'Buka Laporan Daily Revenue',
  },
};

export function AnalyticsDetailModal({
  scope,
  records,
  selectedOutlet,
  onClose,
  onOpenMenuReport,
}: AnalyticsDetailModalProps) {
  const [period, setPeriod] = useState<EyeReportPeriod>('bulanan');

  useEffect(() => {
    if (!scope) return;
    if (scope === 'today' || scope === 'todayTarget') {
      setPeriod('harian');
    } else {
      setPeriod('bulanan');
    }
  }, [scope]);

  const now = useCurrentDayDate();
  const summary = useMemo(
    () => computeAnalytics(records, selectedOutlet, now),
    [records, selectedOutlet, now],
  );

  const targetOutlets = useMemo(() => {
    if (selectedOutlet !== 'ALL') return [selectedOutlet];
    return Array.from(new Set<string>([...OUTLETS, ...summary.outlets]));
  }, [selectedOutlet, summary.outlets]);

  const outletPeriodData = useMemo(
    () =>
      computeOutletPeriodData(
        records,
        targetOutlets,
        period,
        now,
        summary.budgetPattyCash,
      ),
    [records, targetOutlets, period, now, summary.budgetPattyCash],
  );

  const subjectSummary = useMemo(
    () => computeRecapSubjectSummary(records, selectedOutlet, period, now),
    [records, selectedOutlet, period, now],
  );

  if (!scope) return null;

  const meta = SCOPE_META[scope];
  const periodBadge = getReportPeriodBadgeText(period, now);
  const pTag = period.toUpperCase();

  const scoped =
    selectedOutlet === 'ALL'
      ? records
      : records.filter((r) => r.outlet?.trim() === selectedOutlet);
  const periodRecords = scoped.filter((r) =>
    matchesReportPeriod(r.date, period, now),
  );

  const sortByDateAsc = (a: SubmissionRecord, b: SubmissionRecord) =>
    (a.date || '').localeCompare(b.date || '') || a.ts - b.ts;

  const dailyRecords = periodRecords
    .filter((r) => r.menu === 'dailyRevenue')
    .slice()
    .sort(sortByDateAsc);

  const pettyRecords = periodRecords
    .filter((r) => r.menu === 'pettyCash')
    .slice()
    .sort(sortByDateAsc);

  const gsiRecords = periodRecords
    .filter((r) => r.menu === 'gsi')
    .slice()
    .sort(sortByDateAsc);

  const grRecords = periodRecords
    .filter((r) => r.menu === 'googleReview')
    .slice()
    .sort(sortByDateAsc);

  const periodPattyTotal = pettyRecords.reduce(
    (s, d) => s + parseNumericInput(d.vals?.[2]),
    0,
  );
  const periodGsiSummary = computeGsiScore(gsiRecords);
  const periodGrSummary = computeGoogleReviewRating(grRecords);

  const dailyTotals = dailyRecords.reduce(
    (acc, item) => {
      const vals = item.vals ?? [];
      const target = parseNumericInput(vals[0]);
      const closingRev = parseNumericInput(vals[11]);
      const closingPax = parseNumericInput(vals[12]);
      const rev =
        closingRev > 0
          ? closingRev
          : parseNumericInput(vals[1]) + parseNumericInput(vals[4]);
      const pax =
        closingPax > 0
          ? closingPax
          : parseNumericInput(vals[2]) + parseNumericInput(vals[5]);
      return {
        target: acc.target + target,
        rev: acc.rev + rev,
        pax: acc.pax + pax,
      };
    },
    { target: 0, rev: 0, pax: 0 },
  );

  const mtdForecastProj = summary.mtdForecastProjection;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <button
        type="button"
        aria-label="Tutup detail laporan"
        onClick={onClose}
        className="fixed inset-0 bg-slate-900/45 backdrop-blur-xs"
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="detail-modal-title"
        className="relative z-10 flex max-h-[88vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
      >
        <div className="flex items-center justify-between gap-4 border-b border-slate-100 px-5 py-4">
          <div>
            <h2
              id="detail-modal-title"
              className="text-base font-extrabold text-slate-900 sm:text-lg"
            >
              {meta.title}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              {selectedOutlet === 'ALL' ? 'Semua Outlet' : selectedOutlet} · {periodBadge}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal"
            className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Pilihan Harian / Mingguan / Bulanan / Tahunan di dalam tanda mata */}
        <div className="border-b border-slate-100 bg-[#F4F5F9]/60 px-5 py-2.5">
          <div className="grid grid-cols-4 gap-1.5">
            {EYE_REPORT_PERIODS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setPeriod(p.id)}
                className={`min-h-[34px] rounded-xl px-2 py-1.5 text-[11px] font-extrabold tracking-wide transition-colors ${
                  period === p.id
                    ? 'bg-[#1E2A8A] text-white shadow-xs'
                    : 'border border-slate-200 bg-white text-[#1E2A8A] hover:bg-[#EEF2FF]'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {scope === 'pettyCash' ? (
            <div className="space-y-4">
              <div className="rounded-xl bg-[#1E2A8A] p-4 text-white">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wide text-slate-200">
                    Total Patty Cash Expenses ({pTag})
                  </span>
                  <span className="font-mono text-base font-extrabold tabular-nums">
                    {formatRupiah(periodPattyTotal)}
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-300 tabular-nums">
                  {pettyRecords.length} transaksi · Sisa Budget MTD:{' '}
                  {formatRupiah(summary.remainingPattyBudget)} dari{' '}
                  {formatRupiah(summary.budgetPattyCash)}
                </p>
              </div>

              <ModalCategoryTable
                title={`PATTY CASH PER OUTLET · ${pTag}`}
                columns={[
                  'OUTLET',
                  'PATTY CASH',
                  'BUDGET',
                  'TODAY EXPENSE',
                  `EXPENSES (${pTag})`,
                  'REMAINING BUDGET',
                ]}
                rows={outletPeriodData.cards.map((row) => ({
                  key: `pc-${period}-${row.name}`,
                  cells: [
                    { text: row.name },
                    { text: formatRupiah(row.pattyCash) },
                    {
                      text:
                        row.pattyCashPercent !== null
                          ? `${formatRupiah(row.pattyBudget)} (${row.pattyCashPercent}%)`
                          : formatRupiah(row.pattyBudget),
                    },
                    { text: formatRupiah(row.pattyTodayExp) },
                    { text: formatRupiah(row.pattyMtdExp) },
                    {
                      text: formatRupiah(row.pattyRemaining),
                      className: `font-extrabold ${
                        row.pattyRemaining < 0 ? 'text-[#DC2626]' : 'text-[#16A34A]'
                      }`,
                    },
                  ],
                }))}
                totalRow={[
                  { text: 'TOTAL' },
                  { text: formatRupiah(outletPeriodData.totals.totalPattyCash) },
                  { text: formatRupiah(outletPeriodData.totals.totalPattyBudget) },
                  { text: formatRupiah(outletPeriodData.totals.totalPattyTodayExp) },
                  { text: formatRupiah(outletPeriodData.totals.totalPattyMtdExp) },
                  {
                    text: formatRupiah(outletPeriodData.totals.totalPattyRemaining),
                    className:
                      outletPeriodData.totals.totalPattyRemaining < 0
                        ? 'text-[#DC2626]'
                        : 'text-[#16A34A]',
                  },
                ]}
              />

              <ModalCategoryTable
                title={`PENGELUARAN PER KATEGORI · ${pTag}`}
                columns={['KATEGORI', 'JUMLAH ITEM', 'TOTAL NOMINAL']}
                rows={PC_CATS.map((cat) => {
                  const items = pettyRecords.filter((d) => (d.vals?.[0] ?? '') === cat);
                  const total = items.reduce(
                    (s, d) => s + parseNumericInput(d.vals?.[2]),
                    0,
                  );
                  return {
                    key: `cat-${cat}`,
                    cells: [
                      { text: cat },
                      { text: items.length.toLocaleString('id-ID') },
                      { text: formatRupiah(total), className: 'font-bold' },
                    ],
                  };
                })}
                totalRow={[
                  { text: 'TOTAL' },
                  { text: pettyRecords.length.toLocaleString('id-ID') },
                  { text: formatRupiah(periodPattyTotal) },
                ]}
              />

              {period === 'mingguan' && (
                <ModalCategoryTable
                  title="REKAP PATTY CASH PER MINGGU (WEEK 1 – WEEK 4)"
                  columns={['MINGGU', 'JUMLAH ITEM', 'TOTAL NOMINAL']}
                  rows={getMonthWeekRanges(now).map((wk) => {
                    const wkItems = pettyRecords.filter(
                      (r) => getMonthWeekNumber(r.date) === wk.weekNum,
                    );
                    const total = wkItems.reduce(
                      (s, d) => s + parseNumericInput(d.vals?.[2]),
                      0,
                    );
                    return {
                      key: `pc-wk-${wk.weekNum}`,
                      cells: [
                        { text: `${wk.label} (${wk.rangeLabel})` },
                        { text: wkItems.length.toLocaleString('id-ID') },
                        { text: formatRupiah(total), className: 'font-bold' },
                      ],
                    };
                  })}
                  totalRow={[
                    { text: 'TOTAL MINGGUAN' },
                    { text: pettyRecords.length.toLocaleString('id-ID') },
                    { text: formatRupiah(periodPattyTotal) },
                  ]}
                />
              )}

              {period === 'tahunan' && (() => {
                const yr = now.getFullYear();
                const prevDecPrefix = `${yr - 1}-12`;
                const prevDecTotal = scoped
                  .filter((r) => r.menu === 'pettyCash' && r.date?.startsWith(prevDecPrefix))
                  .reduce((s, d) => s + parseNumericInput(d.vals?.[2]), 0);
                const monthly = MONTH_NAMES_ID.map((monthName, mIdx) => {
                  const prefix = `${yr}-${String(mIdx + 1).padStart(2, '0')}`;
                  const moItems = pettyRecords.filter((r) => r.date?.startsWith(prefix));
                  const total = moItems.reduce(
                    (s, d) => s + parseNumericInput(d.vals?.[2]),
                    0,
                  );
                  return { monthName, count: moItems.length, total };
                });
                const latestMom = computeLatestActiveMomDelta(
                  monthly.map((m) => m.total),
                  {
                    prevYearDec: prevDecTotal > 0 ? prevDecTotal : null,
                    maxMonthIdx: now.getMonth(),
                  },
                );
                return (
                  <ModalCategoryTable
                    title={`REKAP PATTY CASH TAHUNAN (JANUARI – DESEMBER ${yr})`}
                    columns={['BULAN', 'JUMLAH ITEM', 'TOTAL NOMINAL', 'VS BULAN LALU']}
                    rows={monthly.map((mo, mIdx) => {
                      const prevVal =
                        mIdx === 0
                          ? prevDecTotal > 0
                            ? prevDecTotal
                            : null
                          : monthly[mIdx - 1].total;
                      const delta = computeMomDelta(mo.total, prevVal, {
                        isFutureEmpty: mIdx > now.getMonth() && mo.total === 0,
                      });
                      return {
                        key: `pc-yr-${mo.monthName}`,
                        cells: [
                          { text: mo.monthName },
                          { text: mo.count.toLocaleString('id-ID') },
                          { text: formatRupiah(mo.total), className: 'font-bold' },
                          {
                            text: formatMomText(delta),
                            className: `font-bold ${getMomColorClass(delta, true)}`,
                          },
                        ],
                      };
                    })}
                    totalRow={[
                      { text: `TOTAL ${yr}` },
                      { text: pettyRecords.length.toLocaleString('id-ID') },
                      { text: formatRupiah(periodPattyTotal) },
                      {
                        text: latestMom.label,
                        className: getMomColorClass(latestMom.delta, true),
                      },
                    ]}
                  />
                );
              })()}

              {pettyRecords.length > 0 && (
                <div className="space-y-1.5">
                  <h3 className="text-xs font-extrabold tracking-wide text-[#1E2A8A] uppercase">
                    DETAIL TRANSAKSI PATTY CASH · {pTag}
                  </h3>
                  <div className="overflow-x-auto rounded-xl border border-slate-200">
                    <table className="w-full border-collapse text-xs">
                      <thead>
                        <tr className="bg-[#F4F5F9] font-bold text-slate-700 uppercase">
                          <th className="border-b border-slate-200 px-3 py-2 text-left whitespace-nowrap">
                            Tanggal / Outlet
                          </th>
                          <th className="border-b border-slate-200 px-3 py-2 text-left whitespace-nowrap">
                            Diinput Oleh
                          </th>
                          <th className="border-b border-slate-200 px-3 py-2 text-left whitespace-nowrap">
                            Kategori
                          </th>
                          <th className="border-b border-slate-200 px-3 py-2 text-left whitespace-nowrap">
                            Keterangan
                          </th>
                          <th className="border-b border-slate-200 px-3 py-2 text-right whitespace-nowrap">
                            Nominal
                          </th>
                        </tr>
                      </thead>
                      <tbody className="font-mono tabular-nums text-slate-800">
                        {pettyRecords.map((item) => (
                          <tr
                            key={item.ts}
                            className="border-b border-slate-100 last:border-b-0"
                          >
                            <td className="px-3 py-2 text-left font-sans">
                              <span className="block font-bold text-[#1E2A8A]">
                                {item.outlet}
                              </span>
                              <span className="font-mono text-[11px] text-slate-500">
                                {item.date}
                              </span>
                            </td>
                            <td className="px-3 py-2 text-left font-sans font-semibold text-slate-700 whitespace-nowrap">
                              {item.submittedByName?.trim() || '-'}
                            </td>
                            <td className="px-3 py-2 text-left font-sans font-semibold">
                              {item.vals?.[0] || '-'}
                            </td>
                            <td className="px-3 py-2 text-left font-sans text-slate-600">
                              {item.vals?.[1] || '-'}
                            </td>
                            <td className="px-3 py-2 text-right font-bold">
                              {formatRupiah(parseNumericInput(item.vals?.[2]))}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          ) : scope === 'gsi' ? (
            <div className="space-y-4">
              <div className="rounded-xl bg-[#EEF2FF] p-3.5 text-xs text-[#1E2A8A]">
                <div className="flex items-center justify-between font-extrabold">
                  <span>RINGKASAN GSI ({pTag})</span>
                  <span className="font-mono text-sm tabular-nums">
                    {periodGsiSummary.score !== null
                      ? `${periodGsiSummary.score.toFixed(1)}% (${periodGsiSummary.responses} resp)`
                      : '- (0 resp)'}
                  </span>
                </div>
              </div>

              <ModalCategoryTable
                title={`REKAP GSI PER OUTLET · ${pTag}`}
                columns={[
                  'OUTLET',
                  'TODAY SCORE',
                  'TODAY RESP',
                  `SCORE (${pTag})`,
                  `RESP (${pTag})`,
                ]}
                rows={outletPeriodData.cards.map((row) => ({
                  key: `gsi-outlet-${period}-${row.name}`,
                  cells: [
                    { text: row.name },
                    {
                      text:
                        row.gsiTodayScore !== null
                          ? `${row.gsiTodayScore.toFixed(1)}%`
                          : '-',
                    },
                    { text: row.gsiTodayResp.toLocaleString('id-ID') },
                    {
                      text:
                        row.gsiMtdScore !== null
                          ? `${row.gsiMtdScore.toFixed(1)}%`
                          : '-',
                      className: 'font-extrabold text-[#16A34A]',
                    },
                    { text: row.gsiMtdResp.toLocaleString('id-ID') },
                  ],
                }))}
                totalRow={[
                  { text: 'TOTAL' },
                  {
                    text:
                      outletPeriodData.totals.totalGsiTodayScore !== null
                        ? `${outletPeriodData.totals.totalGsiTodayScore.toFixed(1)}%`
                        : '-',
                  },
                  {
                    text: outletPeriodData.totals.totalGsiTodayResp.toLocaleString('id-ID'),
                  },
                  {
                    text:
                      outletPeriodData.totals.totalGsiMtdScore !== null
                        ? `${outletPeriodData.totals.totalGsiMtdScore.toFixed(1)}%`
                        : '-',
                  },
                  {
                    text: outletPeriodData.totals.totalGsiMtdResp.toLocaleString('id-ID'),
                  },
                ]}
              />

              <ModalCategoryTable
                title={`REKAP GSI PER SUBJECT · ${pTag}`}
                columns={['SUBJECT', ...GSI_COLS, 'RESP', 'SCORE']}
                rows={subjectSummary.gsiRows.map((row) => ({
                  key: `gsi-subj-${period}-${row.subject}`,
                  cells: [
                    { text: row.subject },
                    ...row.cols.map((cnt) => ({
                      text: cnt.toLocaleString('id-ID'),
                    })),
                    {
                      text: row.resp.toLocaleString('id-ID'),
                      className: 'font-bold',
                    },
                    {
                      text: row.score !== null ? `${row.score.toFixed(1)}%` : '-',
                      className: 'font-extrabold text-[#16A34A]',
                    },
                  ],
                }))}
                totalRow={[
                  { text: 'TOTAL' },
                  ...subjectSummary.gsiColTotals.map((cnt) => ({
                    text: cnt.toLocaleString('id-ID'),
                  })),
                  { text: subjectSummary.gsiGrandResp.toLocaleString('id-ID') },
                  {
                    text:
                      subjectSummary.gsiGrandScore !== null
                        ? `${subjectSummary.gsiGrandScore.toFixed(1)}%`
                        : '-',
                  },
                ]}
              />

              {gsiRecords.length === 0 ? (
                <p className="rounded-xl bg-[#F4F5F9] p-5 text-center text-sm text-slate-500">
                  Belum ada data GSI pada periode {periodBadge}.
                </p>
              ) : (
                <div className="space-y-3">
                  <h3 className="text-xs font-extrabold tracking-wide text-[#1E2A8A] uppercase">
                    DETAIL INPUT MATRIX GSI · {pTag}
                  </h3>
                  {gsiRecords.map((item) => (
                    <div
                      key={item.ts}
                      className="rounded-xl border border-slate-200/80 bg-[#F4F5F9]/50 p-3.5"
                    >
                      <div className="mb-2 flex items-center justify-between text-xs font-bold text-[#1E2A8A]">
                        <span>{item.outlet}</span>
                        <span className="font-mono tabular-nums text-slate-500">
                          {item.date} · Oleh: {item.submittedByName?.trim() || '-'}
                        </span>
                      </div>
                      {item.matrix && (
                        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
                          <table className="w-full border-collapse text-xs">
                            <thead>
                              <tr className="bg-[#F4F5F9] font-bold text-slate-700">
                                <th className="border-b border-r border-slate-200 px-2.5 py-1.5 text-left">
                                  SUBJECT
                                </th>
                                {item.matrix.cols.map((col) => (
                                  <th
                                    key={col}
                                    className="border-b border-r border-slate-200 px-2 py-1.5 text-center last:border-r-0"
                                  >
                                    {col}
                                  </th>
                                ))}
                              </tr>
                            </thead>
                            <tbody>
                              {item.matrix.rows.map((rowLabel, ri) => (
                                <tr
                                  key={rowLabel}
                                  className="border-b border-slate-200 last:border-b-0"
                                >
                                  <td className="border-r border-slate-200 px-2.5 py-1.5 text-left font-semibold text-slate-800 whitespace-nowrap">
                                    {rowLabel}
                                  </td>
                                  {item.matrix!.cols.map((col, ci) => (
                                    <td
                                      key={`${rowLabel}-${col}`}
                                      className="border-r border-slate-200 px-2 py-1.5 text-center font-mono tabular-nums last:border-r-0"
                                    >
                                      {item.matrix!.values[ri]?.[ci] ?? 0}
                                    </td>
                                  ))}
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : scope === 'googleReview' ? (
            <div className="space-y-4">
              <div className="rounded-xl bg-[#EEF2FF] p-3.5 text-xs text-[#1E2A8A]">
                <div className="flex items-center justify-between font-extrabold">
                  <span>RINGKASAN GOOGLE REVIEW ({pTag})</span>
                  <span className="font-mono text-sm tabular-nums">
                    {periodGrSummary.rating !== null
                      ? `★ ${periodGrSummary.rating.toFixed(1)} (${periodGrSummary.count} ulasan)`
                      : '★ - (0 ulasan)'}
                  </span>
                </div>
              </div>

              <ModalCategoryTable
                title={`REKAP GOOGLE REVIEW PER OUTLET · ${pTag}`}
                columns={[
                  'OUTLET',
                  'TODAY RATING',
                  'TODAY COUNT',
                  `RATING (${pTag})`,
                  `COUNT (${pTag})`,
                ]}
                rows={outletPeriodData.cards.map((row) => ({
                  key: `gr-outlet-${period}-${row.name}`,
                  cells: [
                    { text: row.name },
                    {
                      text:
                        row.grTodayRating !== null
                          ? `★ ${row.grTodayRating.toFixed(1)}`
                          : '-',
                    },
                    { text: row.grTodayCount.toLocaleString('id-ID') },
                    {
                      text:
                        row.grMtdRating !== null
                          ? `★ ${row.grMtdRating.toFixed(1)}`
                          : '-',
                      className: 'font-extrabold text-[#1E2A8A]',
                    },
                    { text: row.grMtdCount.toLocaleString('id-ID') },
                  ],
                }))}
                totalRow={[
                  { text: 'TOTAL' },
                  {
                    text:
                      outletPeriodData.totals.totalGrTodayRating !== null
                        ? `★ ${outletPeriodData.totals.totalGrTodayRating.toFixed(1)}`
                        : '-',
                  },
                  {
                    text: outletPeriodData.totals.totalGrTodayCount.toLocaleString('id-ID'),
                  },
                  {
                    text:
                      outletPeriodData.totals.totalGrMtdRating !== null
                        ? `★ ${outletPeriodData.totals.totalGrMtdRating.toFixed(1)}`
                        : '-',
                  },
                  {
                    text: outletPeriodData.totals.totalGrMtdCount.toLocaleString('id-ID'),
                  },
                ]}
              />

              {grRecords.length === 0 ? (
                <p className="rounded-xl bg-[#F4F5F9] p-5 text-center text-sm text-slate-500">
                  Belum ada data Google Review pada periode {periodBadge}.
                </p>
              ) : (
                <div className="space-y-3">
                  <h3 className="text-xs font-extrabold tracking-wide text-[#1E2A8A] uppercase">
                    DETAIL INPUT GOOGLE REVIEW · {pTag}
                  </h3>
                  {grRecords.map((item) => {
                    const values = item.matrix?.values ?? [];
                    const overallIdx = item.matrix?.rows?.indexOf('OVERALL') ?? -1;
                    const s5 =
                      overallIdx >= 0
                        ? values[overallIdx]?.[0] ?? 0
                        : values.reduce((sum, row) => sum + (row[0] ?? 0), 0);
                    const s4 =
                      overallIdx >= 0
                        ? values[overallIdx]?.[1] ?? 0
                        : values.reduce((sum, row) => sum + (row[1] ?? 0), 0);
                    const s3 =
                      overallIdx >= 0
                        ? values[overallIdx]?.[2] ?? 0
                        : values.reduce((sum, row) => sum + (row[2] ?? 0), 0);
                    const s2 =
                      overallIdx >= 0
                        ? values[overallIdx]?.[3] ?? 0
                        : values.reduce((sum, row) => sum + (row[3] ?? 0), 0);
                    const s1 =
                      overallIdx >= 0
                        ? values[overallIdx]?.[4] ?? 0
                        : values.reduce((sum, row) => sum + (row[4] ?? 0), 0);
                    const total = s5 + s4 + s3 + s2 + s1;
                    const pts = s5 * 5 + s4 * 4 + s3 * 3 + s2 * 2 + s1;
                    const rating = total > 0 ? (pts / total).toFixed(2) : '-';

                    return (
                      <div
                        key={item.ts}
                        className="rounded-xl border border-slate-200/80 bg-[#F4F5F9]/50 p-3.5"
                      >
                        <div className="mb-2 flex items-center justify-between text-xs font-bold text-[#1E2A8A]">
                          <span>{item.outlet}</span>
                          <span className="font-mono tabular-nums text-slate-500">
                            {item.date} · Oleh: {item.submittedByName?.trim() || '-'}
                          </span>
                        </div>
                        {item.matrix && (
                          <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
                            <table className="w-full border-collapse text-xs">
                              <thead>
                                <tr className="bg-[#F4F5F9] font-bold text-slate-700">
                                  <th className="border-b border-r border-slate-200 px-2 py-1.5 text-center">
                                    5 ★
                                  </th>
                                  <th className="border-b border-r border-slate-200 px-2 py-1.5 text-center">
                                    4 ★
                                  </th>
                                  <th className="border-b border-r border-slate-200 px-2 py-1.5 text-center">
                                    3 ★
                                  </th>
                                  <th className="border-b border-r border-slate-200 px-2 py-1.5 text-center">
                                    2 ★
                                  </th>
                                  <th className="border-b border-r border-slate-200 px-2 py-1.5 text-center">
                                    1 ★
                                  </th>
                                  <th className="border-b border-r border-slate-200 px-2 py-1.5 text-center">
                                    TOTAL
                                  </th>
                                  <th className="border-b border-slate-200 px-2 py-1.5 text-center">
                                    RATING
                                  </th>
                                </tr>
                              </thead>
                              <tbody>
                                <tr>
                                  <td className="border-r border-slate-200 px-2 py-1.5 text-center font-mono tabular-nums">
                                    {s5}
                                  </td>
                                  <td className="border-r border-slate-200 px-2 py-1.5 text-center font-mono tabular-nums">
                                    {s4}
                                  </td>
                                  <td className="border-r border-slate-200 px-2 py-1.5 text-center font-mono tabular-nums">
                                    {s3}
                                  </td>
                                  <td className="border-r border-slate-200 px-2 py-1.5 text-center font-mono tabular-nums">
                                    {s2}
                                  </td>
                                  <td className="border-r border-slate-200 px-2 py-1.5 text-center font-mono tabular-nums">
                                    {s1}
                                  </td>
                                  <td className="border-r border-slate-200 px-2 py-1.5 text-center font-mono font-bold tabular-nums">
                                    {total}
                                  </td>
                                  <td className="px-2 py-1.5 text-center font-mono font-bold text-[#1E2A8A] tabular-nums">
                                    {rating}
                                  </td>
                                </tr>
                              </tbody>
                            </table>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {scope === 'mtdForecast' && (
                <div className="rounded-xl bg-[#F4F5F9] p-4 space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span className="text-slate-600">MTD Revenue Terkumpul</span>
                    <b className="font-mono tabular-nums text-slate-900">
                      {formatRupiah(summary.mtdRevenue)}
                    </b>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">
                      Periode {mtdForecastProj.monthLong} {mtdForecastProj.year}
                    </span>
                    <b className="font-mono tabular-nums text-slate-900">
                      {mtdForecastProj.daysInMonth} hari ({mtdForecastProj.monthWeekdayCount} WD + {mtdForecastProj.monthWeekendCount} WE)
                    </b>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">
                      Sisa Weekday ({mtdForecastProj.weekdaySisa} hari × rata-rata {mtdForecastProj.weekdayCount} WD terlewati)
                    </span>
                    <b className="font-mono tabular-nums text-slate-900">
                      {formatRupiah(mtdForecastProj.avgWeekday)} → {formatRupiah(mtdForecastProj.forecastWeekday)}
                    </b>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">
                      Sisa Weekend ({mtdForecastProj.weekendSisa} hari × rata-rata {mtdForecastProj.weekendCount} WE terlewati)
                    </span>
                    <b className="font-mono tabular-nums text-slate-900">
                      {formatRupiah(mtdForecastProj.avgWeekend)} → {formatRupiah(mtdForecastProj.forecastWeekend)}
                    </b>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">
                      Estimasi Revenue Sisa Hari ({mtdForecastProj.sisaHari} hari)
                    </span>
                    <b className="font-mono tabular-nums text-slate-900">
                      +{formatRupiah(mtdForecastProj.forecastRemaining)}
                    </b>
                  </div>
                  <div className="flex justify-between border-t border-slate-200 pt-2">
                    <span className="font-bold text-slate-800">MTD Forecast Revenue (MTD + Sisa Hari)</span>
                    <b className="font-mono tabular-nums text-[#6C3BFF]">
                      {formatRupiah(summary.mtdForecastRevenue)}
                    </b>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">Forecast vs MTD Budget</span>
                    <b className="font-mono tabular-nums text-slate-900">
                      {summary.mtdForecastPerformance.toFixed(1)}%
                    </b>
                  </div>
                </div>
              )}

              <ModalCategoryTable
                title={`REVENUE PER OUTLET · ${pTag}`}
                columns={[
                  'OUTLET',
                  `BUDGET (${pTag})`,
                  'TODAY TARGET',
                  `REVENUE (${pTag})`,
                  'PERFORMANCE',
                ]}
                rows={outletPeriodData.cards.map((row) => ({
                  key: `rev-${period}-${row.name}`,
                  cells: [
                    { text: row.name },
                    { text: formatRupiah(row.periodBudget) },
                    { text: formatRupiah(row.todayTarget) },
                    { text: formatRupiah(row.mtdRev) },
                    {
                      text: `${row.perf}%`,
                      className: `font-extrabold ${
                        row.perf >= 100 ? 'text-[#16A34A]' : 'text-[#DC2626]'
                      }`,
                    },
                  ],
                }))}
                totalRow={[
                  { text: 'TOTAL' },
                  { text: formatRupiah(outletPeriodData.totals.totalBudget) },
                  { text: formatRupiah(outletPeriodData.totals.totalTarget) },
                  { text: formatRupiah(outletPeriodData.totals.totalRev) },
                  {
                    text: `${outletPeriodData.totals.totalPerf}%`,
                    className:
                      outletPeriodData.totals.totalPerf >= 100
                        ? 'text-[#16A34A]'
                        : 'text-[#DC2626]',
                  },
                ]}
              />

              <ModalCategoryTable
                title={`COVER / PAX PER OUTLET · ${pTag}`}
                columns={[
                  'OUTLET',
                  'LUNCH COVER',
                  'DINNER COVER',
                  'TOTAL COVER',
                  'AVERAGE CHECK',
                ]}
                rows={outletPeriodData.cards.map((row) => ({
                  key: `cov-${period}-${row.name}`,
                  cells: [
                    { text: row.name },
                    { text: row.lunchCover.toLocaleString('id-ID') },
                    { text: row.dinnerCover.toLocaleString('id-ID') },
                    { text: row.totalCover.toLocaleString('id-ID') },
                    { text: formatRupiah(row.avgCheck) },
                  ],
                }))}
                totalRow={[
                  { text: 'TOTAL' },
                  { text: outletPeriodData.totals.totalLunchCover.toLocaleString('id-ID') },
                  { text: outletPeriodData.totals.totalDinnerCover.toLocaleString('id-ID') },
                  { text: outletPeriodData.totals.totalCover.toLocaleString('id-ID') },
                  { text: formatRupiah(outletPeriodData.totals.totalAvgCheck) },
                ]}
              />

              {(() => {
                const investorDiscountNames: string[] = [];
                const seenInvestorLower = new Set<string>();
                const bankDiscountNames: string[] = [];
                const seenBankLower = new Set<string>();
                const customDiscountNames: string[] = [];
                const seenLower = new Set<string>();
                const normalizeKey = (val: string) =>
                  val.trim().replace(/\s+/g, ' ').toLowerCase();
                for (const card of outletPeriodData.cards) {
                  for (const invItem of card.investorBreakdown) {
                    const key = normalizeKey(invItem.name);
                    if (!seenInvestorLower.has(key)) {
                      seenInvestorLower.add(key);
                      investorDiscountNames.push(invItem.name);
                    }
                  }
                  for (const bItem of card.bankBreakdown) {
                    const key = normalizeKey(bItem.name);
                    if (!seenBankLower.has(key)) {
                      seenBankLower.add(key);
                      bankDiscountNames.push(bItem.name);
                    }
                  }
                  for (const item of card.backupBreakdown) {
                    const key = normalizeKey(item.name);
                    if (!seenLower.has(key)) {
                      seenLower.add(key);
                      customDiscountNames.push(item.name);
                    }
                  }
                }
                const findCustomAmount = (
                  list: Array<{ name: string; amount: number }>,
                  targetName: string,
                ) => {
                  const targetKey = normalizeKey(targetName);
                  return list
                    .filter((b) => normalizeKey(b.name) === targetKey)
                    .reduce((s, b) => s + b.amount, 0);
                };

                return (
                  <>
                    <ModalCategoryTable
                      title={`DISCOUNT PER OUTLET · ${pTag}`}
                      columns={[
                        'OUTLET',
                        'CEO',
                        ...(investorDiscountNames.length > 0
                          ? investorDiscountNames.map((n) => `INVESTOR · ${n.toUpperCase()}`)
                          : ['INVESTOR']),
                        'BANK MEGA',
                        'DBS',
                        'MEMBERSHIP',
                        'SATISFACTION',
                        ...bankDiscountNames.map((n) => n.toUpperCase()),
                        ...customDiscountNames.map((n) => n.toUpperCase()),
                        'TOTAL',
                      ]}
                      rows={outletPeriodData.cards.map((row) => ({
                        key: `disc-${period}-${row.name}`,
                        cells: [
                          { text: row.name },
                          { text: formatRupiah(row.discCeo) },
                          ...(investorDiscountNames.length > 0
                            ? investorDiscountNames.map((invName) => ({
                                text: formatRupiah(
                                  findCustomAmount(row.investorBreakdown, invName),
                                ),
                              }))
                            : [{ text: formatRupiah(row.discInvestor) }]),
                          { text: formatRupiah(row.discMega) },
                          { text: formatRupiah(row.discDBS) },
                          { text: formatRupiah(row.discMember) },
                          { text: formatRupiah(row.discSatisfaction) },
                          ...bankDiscountNames.map((bName) => ({
                            text: formatRupiah(findCustomAmount(row.bankBreakdown, bName)),
                          })),
                          ...customDiscountNames.map((dName) => ({
                            text: formatRupiah(findCustomAmount(row.backupBreakdown, dName)),
                          })),
                          {
                            text: formatRupiah(row.discTotal),
                            className: 'font-extrabold text-[#DC2626]',
                          },
                        ],
                      }))}
                      totalRow={[
                        { text: 'TOTAL' },
                        { text: formatRupiah(outletPeriodData.totals.totalDiscCeo) },
                        ...(investorDiscountNames.length > 0
                          ? investorDiscountNames.map((invName) => ({
                              text: formatRupiah(
                                outletPeriodData.cards.reduce(
                                  (sum, c) =>
                                    sum + findCustomAmount(c.investorBreakdown, invName),
                                  0,
                                ),
                              ),
                            }))
                          : [{ text: formatRupiah(outletPeriodData.totals.totalDiscInvestor) }]),
                        { text: formatRupiah(outletPeriodData.totals.totalDiscMega) },
                        { text: formatRupiah(outletPeriodData.totals.totalDiscDBS) },
                        { text: formatRupiah(outletPeriodData.totals.totalDiscMember) },
                        { text: formatRupiah(outletPeriodData.totals.totalDiscSatisfaction) },
                        ...bankDiscountNames.map((bName) => ({
                          text: formatRupiah(
                            outletPeriodData.cards.reduce(
                              (sum, c) => sum + findCustomAmount(c.bankBreakdown, bName),
                              0,
                            ),
                          ),
                        })),
                        ...customDiscountNames.map((dName) => ({
                          text: formatRupiah(
                            outletPeriodData.cards.reduce(
                              (sum, c) => sum + findCustomAmount(c.backupBreakdown, dName),
                              0,
                            ),
                          ),
                        })),
                        {
                          text: formatRupiah(outletPeriodData.totals.totalDiscAll),
                          className: 'text-[#DC2626]',
                        },
                      ]}
                    />

                    {investorDiscountNames.length > 0 && (
                      <ModalCategoryTable
                        title={`RINCIAN DISCOUNT INVESTOR · ${pTag}`}
                        columns={['OUTLET', 'NAMA INVESTOR', 'NOMINAL']}
                        rows={outletPeriodData.cards.flatMap((row) =>
                          row.investorBreakdown.map((item, iIdx) => ({
                            key: `disc-inv-${period}-${row.name}-${iIdx}-${item.name}`,
                            cells: [
                              { text: row.name },
                              { text: item.name },
                              {
                                text: formatRupiah(item.amount),
                                className: 'font-bold text-[#DC2626]',
                              },
                            ],
                          })),
                        )}
                        totalRow={[
                          { text: 'TOTAL DISCOUNT INVESTOR' },
                          { text: '-' },
                          {
                            text: formatRupiah(outletPeriodData.totals.totalDiscInvestor),
                            className: 'text-[#DC2626]',
                          },
                        ]}
                      />
                    )}

                    {bankDiscountNames.length > 0 && (
                      <ModalCategoryTable
                        title={`RINCIAN DISCOUNT BANK · ${pTag}`}
                        columns={['OUTLET', 'NAMA BANK', 'COVER (PAX)', 'NOMINAL']}
                        rows={outletPeriodData.cards.flatMap((row) =>
                          row.bankBreakdown.map((item, bIdx) => ({
                            key: `disc-bank-${period}-${row.name}-${bIdx}-${item.name}`,
                            cells: [
                              { text: row.name },
                              { text: item.name },
                              { text: item.cover.toLocaleString('id-ID') },
                              {
                                text: formatRupiah(item.amount),
                                className: 'font-bold text-[#DC2626]',
                              },
                            ],
                          })),
                        )}
                        totalRow={[
                          { text: 'TOTAL DISCOUNT BANK' },
                          { text: '-' },
                          {
                            text: outletPeriodData.cards
                              .reduce(
                                (sum, c) =>
                                  sum + c.bankBreakdown.reduce((s, b) => s + b.cover, 0),
                                0,
                              )
                              .toLocaleString('id-ID'),
                          },
                          {
                            text: formatRupiah(outletPeriodData.totals.totalDiscBank),
                            className: 'text-[#DC2626]',
                          },
                        ]}
                      />
                    )}

                    {customDiscountNames.length > 0 && (
                      <ModalCategoryTable
                        title={`RINCIAN DISCOUNT TAMBAHAN · ${pTag}`}
                        columns={['OUTLET', 'NAMA DISCOUNT', 'NOMINAL']}
                        rows={outletPeriodData.cards.flatMap((row) =>
                          row.backupBreakdown.map((item, bIdx) => ({
                            key: `disc-custom-${period}-${row.name}-${bIdx}-${item.name}`,
                            cells: [
                              { text: row.name },
                              { text: item.name },
                              {
                                text: formatRupiah(item.amount),
                                className: 'font-bold text-[#DC2626]',
                              },
                            ],
                          })),
                        )}
                        totalRow={[
                          { text: 'TOTAL DISCOUNT TAMBAHAN' },
                          { text: '-' },
                          {
                            text: formatRupiah(outletPeriodData.totals.totalDiscBackup),
                            className: 'text-[#DC2626]',
                          },
                        ]}
                      />
                    )}
                  </>
                );
              })()}

              <ModalCategoryTable
                title={`ONLINE & TAKE AWAY PER OUTLET · ${pTag}`}
                columns={['OUTLET', 'GRAB FOOD', 'GO FOOD', 'TAKE AWAY', 'TOTAL']}
                rows={outletPeriodData.cards.map((row) => ({
                  key: `onl-${period}-${row.name}`,
                  cells: [
                    { text: row.name },
                    { text: formatRupiah(row.grab) },
                    { text: formatRupiah(row.gofood) },
                    { text: formatRupiah(row.takeaway) },
                    {
                      text: formatRupiah(row.onlineTotal),
                      className: 'font-extrabold text-[#1E2A8A]',
                    },
                  ],
                }))}
                totalRow={[
                  { text: 'TOTAL' },
                  { text: formatRupiah(outletPeriodData.totals.totalGrab) },
                  { text: formatRupiah(outletPeriodData.totals.totalGofood) },
                  { text: formatRupiah(outletPeriodData.totals.totalTakeaway) },
                  { text: formatRupiah(outletPeriodData.totals.totalOnlineAll) },
                ]}
              />

              {period === 'mingguan' && (
                <ModalCategoryTable
                  title="REKAP REVENUE PER MINGGU (WEEK 1 – WEEK 4)"
                  columns={['MINGGU', 'HARI', 'REVENUE', 'PAX', 'TARGET']}
                  rows={getMonthWeekRanges(now).map((wk) => {
                    const wkRecs = dailyRecords.filter(
                      (r) => getMonthWeekNumber(r.date) === wk.weekNum,
                    );
                    let rev = 0;
                    let pax = 0;
                    let tgt = 0;
                    for (const item of wkRecs) {
                      const vals = item.vals ?? [];
                      tgt += parseNumericInput(vals[0]);
                      const cRev = parseNumericInput(vals[11]);
                      const cPax = parseNumericInput(vals[12]);
                      rev += cRev > 0 ? cRev : parseNumericInput(vals[1]) + parseNumericInput(vals[4]);
                      pax += cPax > 0 ? cPax : parseNumericInput(vals[2]) + parseNumericInput(vals[5]);
                    }
                    return {
                      key: `dr-modal-wk-${wk.weekNum}`,
                      cells: [
                        { text: `${wk.label} (${wk.rangeLabel})` },
                        { text: wkRecs.length.toLocaleString('id-ID') },
                        { text: formatRupiah(rev), className: 'font-bold' },
                        { text: pax.toLocaleString('id-ID') },
                        { text: formatRupiah(tgt) },
                      ],
                    };
                  })}
                  totalRow={[
                    { text: 'TOTAL MINGGUAN' },
                    { text: dailyRecords.length.toLocaleString('id-ID') },
                    { text: formatRupiah(dailyTotals.rev) },
                    { text: dailyTotals.pax.toLocaleString('id-ID') },
                    { text: formatRupiah(dailyTotals.target) },
                  ]}
                />
              )}

              {period === 'tahunan' && (() => {
                const yr = now.getFullYear();
                const prevDecPrefix = `${yr - 1}-12`;
                const prevDecRev = scoped
                  .filter((r) => r.menu === 'dailyRevenue' && r.date?.startsWith(prevDecPrefix))
                  .reduce((s, item) => {
                    const vals = item.vals ?? [];
                    const cRev = parseNumericInput(vals[11]);
                    return s + (cRev > 0 ? cRev : parseNumericInput(vals[1]) + parseNumericInput(vals[4]));
                  }, 0);
                const monthly = MONTH_NAMES_ID.map((monthName, mIdx) => {
                  const prefix = `${yr}-${String(mIdx + 1).padStart(2, '0')}`;
                  const moRecs = dailyRecords.filter((r) => r.date?.startsWith(prefix));
                  let rev = 0;
                  let pax = 0;
                  let tgt = 0;
                  for (const item of moRecs) {
                    const vals = item.vals ?? [];
                    tgt += parseNumericInput(vals[0]);
                    const cRev = parseNumericInput(vals[11]);
                    const cPax = parseNumericInput(vals[12]);
                    rev += cRev > 0 ? cRev : parseNumericInput(vals[1]) + parseNumericInput(vals[4]);
                    pax += cPax > 0 ? cPax : parseNumericInput(vals[2]) + parseNumericInput(vals[5]);
                  }
                  return { monthName, count: moRecs.length, rev, pax, tgt };
                });
                const latestMom = computeLatestActiveMomDelta(
                  monthly.map((m) => m.rev),
                  {
                    prevYearDec: prevDecRev > 0 ? prevDecRev : null,
                    maxMonthIdx: now.getMonth(),
                  },
                );
                return (
                  <ModalCategoryTable
                    title={`REKAP REVENUE TAHUNAN (JANUARI – DESEMBER ${yr})`}
                    columns={['BULAN', 'HARI', 'REVENUE', 'VS BULAN LALU', 'PAX', 'TARGET']}
                    rows={monthly.map((mo, mIdx) => {
                      const prevVal =
                        mIdx === 0
                          ? prevDecRev > 0
                            ? prevDecRev
                            : null
                          : monthly[mIdx - 1].rev;
                      const delta = computeMomDelta(mo.rev, prevVal, {
                        isFutureEmpty: mIdx > now.getMonth() && mo.rev === 0,
                      });
                      return {
                        key: `dr-modal-yr-${mo.monthName}`,
                        cells: [
                          { text: mo.monthName },
                          { text: mo.count.toLocaleString('id-ID') },
                          { text: formatRupiah(mo.rev), className: 'font-bold' },
                          {
                            text: formatMomText(delta),
                            className: `font-bold ${getMomColorClass(delta)}`,
                          },
                          { text: mo.pax.toLocaleString('id-ID') },
                          { text: formatRupiah(mo.tgt) },
                        ],
                      };
                    })}
                    totalRow={[
                      { text: `TOTAL ${yr}` },
                      { text: dailyRecords.length.toLocaleString('id-ID') },
                      { text: formatRupiah(dailyTotals.rev) },
                      {
                        text: latestMom.label,
                        className: getMomColorClass(latestMom.delta),
                      },
                      { text: dailyTotals.pax.toLocaleString('id-ID') },
                      { text: formatRupiah(dailyTotals.target) },
                    ]}
                  />
                );
              })()}

              {dailyRecords.length === 0 ? (
                <p className="rounded-xl bg-[#F4F5F9] p-5 text-center text-sm text-slate-500">
                  Belum ada data transaksi Daily Revenue pada periode {periodBadge}.
                </p>
              ) : (
                <div className="space-y-1.5">
                  <h3 className="text-xs font-extrabold tracking-wide text-[#1E2A8A] uppercase">
                    DETAIL TRANSAKSI DAILY REVENUE · {pTag}
                  </h3>
                  <div className="overflow-x-auto rounded-xl border border-slate-200">
                    <table className="w-full border-collapse text-xs">
                      <thead>
                        <tr className="bg-[#1E2A8A] font-bold text-white uppercase">
                          <th className="px-3 py-2 text-left whitespace-nowrap">
                            Tanggal / Outlet
                          </th>
                          <th className="px-3 py-2 text-left whitespace-nowrap">
                            Diinput Oleh
                          </th>
                          <th className="px-3 py-2 text-right whitespace-nowrap">
                            Target
                          </th>
                          <th className="px-3 py-2 text-right whitespace-nowrap">
                            Revenue
                          </th>
                          <th className="px-3 py-2 text-right whitespace-nowrap">
                            Pax
                          </th>
                          <th className="px-3 py-2 text-right whitespace-nowrap">
                            Variance
                          </th>
                        </tr>
                      </thead>
                      <tbody className="font-mono tabular-nums text-slate-800">
                        {dailyRecords.map((item) => {
                          const vals = item.vals ?? [];
                          const target = parseNumericInput(vals[0]);
                          const closingRev = parseNumericInput(vals[11]);
                          const closingPax = parseNumericInput(vals[12]);
                          const rev =
                            closingRev > 0
                              ? closingRev
                              : parseNumericInput(vals[1]) + parseNumericInput(vals[4]);
                          const pax =
                            closingPax > 0
                              ? closingPax
                              : parseNumericInput(vals[2]) + parseNumericInput(vals[5]);
                          const variance = rev - target;

                          return (
                            <tr
                              key={item.ts}
                              className="border-b border-slate-100 even:bg-[#F4F5F9] last:border-b-0"
                            >
                              <td className="px-3 py-2 text-left font-sans">
                                <span className="block font-bold text-[#1E2A8A]">
                                  {item.outlet}
                                </span>
                                <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                                  {item.date}
                                </span>
                              </td>
                              <td className="px-3 py-2 text-left font-sans font-semibold text-slate-700 whitespace-nowrap">
                                {item.submittedByName?.trim() || '-'}
                              </td>
                              <td className="px-3 py-2 text-right">
                                {formatRupiah(target)}
                              </td>
                              <td className="px-3 py-2 text-right font-bold text-slate-900">
                                {formatRupiah(rev)}
                              </td>
                              <td className="px-3 py-2 text-right">
                                {pax.toLocaleString('id-ID')}
                              </td>
                              <td
                                className={`px-3 py-2 text-right font-bold ${
                                  variance > 0
                                    ? 'text-emerald-600'
                                    : variance < 0
                                      ? 'text-red-600'
                                      : 'text-slate-600'
                                }`}
                              >
                                {formatVarianceRupiah(variance)}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                      <tfoot className="font-mono tabular-nums">
                        <tr className="bg-[#EEF2FF] font-extrabold text-[#1E2A8A]">
                          <td className="px-3 py-2.5 text-left font-sans">
                            TOTAL ({pTag})
                          </td>
                          <td className="px-3 py-2.5" />
                          <td className="px-3 py-2.5 text-right">
                            {formatRupiah(dailyTotals.target)}
                          </td>
                          <td className="px-3 py-2.5 text-right">
                            {formatRupiah(dailyTotals.rev)}
                          </td>
                          <td className="px-3 py-2.5 text-right">
                            {dailyTotals.pax.toLocaleString('id-ID')}
                          </td>
                          <td
                            className={`px-3 py-2.5 text-right ${
                              dailyTotals.rev - dailyTotals.target >= 0
                                ? 'text-[#16A34A]'
                                : 'text-[#DC2626]'
                            }`}
                          >
                            {formatVarianceRupiah(dailyTotals.rev - dailyTotals.target)}
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 bg-[#F4F5F9]/60 px-5 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100"
          >
            Tutup
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenMenuReport(meta.targetMenuId);
            }}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#6C3BFF] px-4 py-2 text-xs font-bold text-white hover:bg-[#5B2BE8]"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            {meta.targetLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
