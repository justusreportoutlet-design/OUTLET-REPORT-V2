import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  BarChart3,
  Bike,
  Eye,
  FilePlus2,
  Gem,
  Landmark,
  Lock,
  Pencil,
  ShoppingBag,
  Smile,
  Tag,
  Trash2,
  User,
  Users,
} from 'lucide-react';
import {
  OUTLETS,
  PC_CATS,
  type MenuDefinition,
} from '../data/menus';
import type { SubmissionRecord } from '../types/report';
import {
  BACKUP_DISCOUNT_VAL_INDEX,
  EYE_REPORT_PERIODS,
  MONTH_NAMES_ID,
  REPORT_FILTER_EVENT,
  buildWaClosingText,
  buildWaLunchText,
  computeAnalytics,
  computeBackupDiscountTotals,
  computeOutletPeriodData,
  formatDateRangeLabelID,
  formatRupiah,
  formatWaLunchDateStr,
  getCustomerSatisfactionBillTotals,
  getMonthWeekNumber,
  getMonthWeekRanges,
  getReportDateFilter,
  getReportPeriodBadgeText,
  getTodayDateISO,
  getTodayInvestorTx,
  loadAllSubmissions,
  matchesReportDateRange,
  matchesReportPeriod,
  parseNumericInput,
  setReportDateFilter,
  type EyeReportPeriod,
  type ReportDateRange,
} from '../utils/analytics';
import {
  CLOUD_DATA_UPDATED_EVENT,
  syncLocalArrayStoreToCloud,
} from '../utils/cloudSync';
import {
  getDailyTargetForDate,
  loadMtdBudgetForDailyRevenue,
  loadMtdBudgetPeriod,
} from '../utils/mtdBudgetPeriod';
import { GsiRegionalReportBox } from './GsiRegionalReportBox';
import { MenuIcon } from './MenuIcon';
import { ManpowerTableSection } from './ManpowerTableSection';
import { PettyCashDailyTableBox } from './PettyCashDailyTableBox';
import { ReportDateFilterBar } from './ReportDateFilterBar';
import {
  DailySpecialRecapEyeTable,
  isSpecialRecapMenuId,
} from './SpecialMenuRecapSection';
import { WeeklyOvertimeSection } from './WeeklyOvertimeSection';

interface ReportViewProps {
  menu: MenuDefinition;
  defaultOutlet?: string;
  onBack: () => void;
  onOpenInput: () => void;
  onEditRecord?: (record: SubmissionRecord) => void;
  onDataChange?: () => void;
}

function loadReportsForMenu(menuId: string): SubmissionRecord[] {
  try {
    const raw = localStorage.getItem('v2_data');
    if (!raw) return [];
    const parsed = JSON.parse(raw) as SubmissionRecord[];
    return parsed
      .filter((item) => item.menu === menuId)
      .sort((a, b) => (a.date || '').localeCompare(b.date || '') || a.ts - b.ts);
  } catch {
    return [];
  }
}

function readSavedViewOutlet(): string {
  try {
    const saved = localStorage.getItem('viewOutlet');
    if (saved && OUTLETS.includes(saved as (typeof OUTLETS)[number])) {
      return saved;
    }
  } catch {
    // Ignore storage read errors
  }
  return '';
}

function ReportPeriodTable({
  title,
  headers,
  rows,
  footer,
}: {
  title: string;
  headers: Array<{ label: string; align?: 'left' | 'right' | 'center' }>;
  rows: Array<{ key: string; cells: Array<string | number>; highlightFirst?: boolean }>;
  footer: Array<string | number>;
}) {
  return (
    <div className="overflow-x-auto rounded-[18px] border border-slate-200/80 bg-white p-3.5 shadow-xs">
      <h4 className="mb-2.5 text-xs font-extrabold tracking-wide text-[#1E2A8A] uppercase">
        {title}
      </h4>
      <table className="w-full min-w-[540px] border-collapse text-[11px]">
        <thead>
          <tr className="bg-[#1E2A8A] text-[10px] font-bold tracking-wider text-white">
            {headers.map((h) => (
              <th
                key={h.label}
                className={`px-2.5 py-2 whitespace-nowrap ${
                  h.align === 'left'
                    ? 'text-left'
                    : h.align === 'center'
                      ? 'text-center'
                      : 'text-right'
                }`}
              >
                {h.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="font-mono tabular-nums text-slate-900">
          {rows.map((row, idx) => (
            <tr
              key={row.key}
              className={`${idx % 2 === 1 ? 'bg-[#F4F5F9]' : 'bg-white'} border-b border-slate-100`}
            >
              {row.cells.map((cell, ci) => {
                const align = headers[ci]?.align;
                const alignCls =
                  align === 'left'
                    ? 'text-left font-sans'
                    : align === 'center'
                      ? 'text-center'
                      : 'text-right';
                return (
                  <td
                    key={`${row.key}-${ci}`}
                    className={`px-2.5 py-2 whitespace-nowrap ${alignCls} ${
                      ci === 0 && row.highlightFirst !== false
                        ? 'font-bold text-[#1E2A8A]'
                        : ''
                    }`}
                  >
                    {cell}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
        <tfoot className="font-mono tabular-nums text-[#1E2A8A]">
          <tr className="border-t border-indigo-200/80 bg-[#EEF2FF] font-extrabold">
            {footer.map((cell, ci) => {
              const align = headers[ci]?.align;
              const alignCls =
                align === 'left'
                  ? 'text-left font-sans'
                  : align === 'center'
                    ? 'text-center'
                    : 'text-right';
              return (
                <td
                  key={`footer-${ci}`}
                  className={`px-2.5 py-2 whitespace-nowrap ${alignCls}`}
                >
                  {cell}
                </td>
              );
            })}
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

export function ReportView({
  menu,
  defaultOutlet = '',
  onBack,
  onOpenInput,
  onEditRecord,
  onDataChange,
}: ReportViewProps) {
  const [records, setRecords] = useState<SubmissionRecord[]>(() =>
    loadReportsForMenu(menu.id),
  );
  const [outletFilter, setOutletFilter] = useState<string>(() => readSavedViewOutlet());
  const [dateFilter, setDateFilter] = useState('');
  const [period, setPeriod] = useState<EyeReportPeriod>('bulanan');
  const [copiedWaLunch, setCopiedWaLunch] = useState(false);
  const [copiedWaClosing, setCopiedWaClosing] = useState(false);
  const [revenueExtraTab, setRevenueExtraTab] = useState<
    'all' | 'kontribusi' | 'ratarata' | 'forecast'
  >('all');
  const [dateRange, setDateRange] = useState<ReportDateRange | null>(() =>
    getReportDateFilter(),
  );
  const now = useMemo(() => new Date(), []);

  useEffect(() => {
    const handler = () => setDateRange(getReportDateFilter());
    const onCloudUpdated = () => setRecords(loadReportsForMenu(menu.id));
    window.addEventListener(REPORT_FILTER_EVENT, handler);
    window.addEventListener(CLOUD_DATA_UPDATED_EVENT, onCloudUpdated);
    return () => {
      window.removeEventListener(REPORT_FILTER_EVENT, handler);
      window.removeEventListener(CLOUD_DATA_UPDATED_EVENT, onCloudUpdated);
    };
  }, [menu.id]);

  const isSpecialMenu = isSpecialRecapMenuId(menu.id);
  const isPattyCash = menu.id === 'pettyCash';
  const isDailyRevenue = menu.id === 'dailyRevenue';
  const isGsi = menu.id === 'gsi';
  const isGoogleReview = menu.id === 'googleReview';
  const isManPower = menu.id === 'manPower';
  const isOvertime = menu.id === 'overtime';

  const filteredRecords = useMemo(() => {
    return records
      .filter((r) => {
        const matchOutlet = !outletFilter || r.outlet === outletFilter;
        const matchDate = dateRange
          ? matchesReportDateRange(r.date, dateRange)
          : dateFilter
            ? r.date === dateFilter
            : isSpecialMenu
              ? true
              : matchesReportPeriod(r.date, period, now);
        return matchOutlet && matchDate;
      })
      .slice()
      .sort((a, b) => (a.date || '').localeCompare(b.date || '') || a.ts - b.ts);
  }, [records, outletFilter, dateFilter, dateRange, isSpecialMenu, period, now]);

  const allRecordsForPeriod = useMemo(() => {
    void records;
    return loadAllSubmissions();
  }, [records]);

  const effectivePeriodRecords = useMemo(() => {
    if (dateRange) {
      return allRecordsForPeriod.filter((r) =>
        matchesReportDateRange(r.date, dateRange),
      );
    }
    if (!dateFilter) return allRecordsForPeriod;
    return allRecordsForPeriod.filter((r) => r.date === dateFilter);
  }, [allRecordsForPeriod, dateFilter, dateRange]);

  const activePeriodForCalc: EyeReportPeriod =
    dateRange || dateFilter ? 'tahunan' : period;
  const targetOutlets = useMemo(
    () => (outletFilter ? [outletFilter] : [...OUTLETS]),
    [outletFilter],
  );

  const pattyCashCap = useMemo(
    () =>
      computeAnalytics(allRecordsForPeriod, outletFilter || 'ALL', now, dateRange)
        .budgetPattyCash,
    [allRecordsForPeriod, outletFilter, now, dateRange],
  );

  const periodData = useMemo(
    () =>
      computeOutletPeriodData(
        effectivePeriodRecords,
        targetOutlets,
        activePeriodForCalc,
        now,
        pattyCashCap,
        dateRange,
      ),
    [effectivePeriodRecords, targetOutlets, activePeriodForCalc, now, pattyCashCap, dateRange],
  );

  const handleDelete = (ts: number) => {
    try {
      const raw = localStorage.getItem('v2_data');
      const all: SubmissionRecord[] = raw ? JSON.parse(raw) : [];
      const targetItem = all.find((item) => item.menu === menu.id && item.ts === ts);
      const updatedAll = all.filter((item) => !(item.menu === menu.id && item.ts === ts));
      localStorage.setItem('v2_data', JSON.stringify(updatedAll));
      setRecords(
        updatedAll
          .filter((item) => item.menu === menu.id)
          .sort((a, b) => (a.date || '').localeCompare(b.date || '') || a.ts - b.ts),
      );
      void syncLocalArrayStoreToCloud(
        'v2_data',
        targetItem?.outlet || outletFilter || defaultOutlet,
      );
      onDataChange?.();
    } catch {
      // Ignore storage write errors
    }
  };

  const pattyGrandTotal = useMemo(() => {
    if (!isPattyCash) return 0;
    return filteredRecords.reduce(
      (sum, item) => sum + parseNumericInput(item.vals?.[2]),
      0,
    );
  }, [isPattyCash, filteredRecords]);
  const dailyReportSummary = useMemo(() => {
    if (!isDailyRevenue) return null;
    const sorted = [...filteredRecords].sort(
      (a, b) => (a.date || '').localeCompare(b.date || '') || a.ts - b.ts,
    );
    const totals = {
      lc: 0,
      lr: 0,
      ld: 0,
      dc: 0,
      dr: 0,
      dd: 0,
      tc: 0,
      tr: 0,
      td: 0,
    };

    const rows = sorted.map((r) => {
      const vals = r.vals ?? [];
      const lc = parseNumericInput(vals[2]);
      const lr = parseNumericInput(vals[1]);
      const ld = parseNumericInput(vals[3]);

      const closingC = parseNumericInput(vals[12]);
      const closingR = parseNumericInput(vals[11]);
      const closingD = parseNumericInput(vals[13]);

      const dc =
        (vals[5] ?? '').trim() !== ''
          ? parseNumericInput(vals[5])
          : closingC > 0
            ? Math.max(0, closingC - lc)
            : 0;
      const dr =
        (vals[4] ?? '').trim() !== ''
          ? parseNumericInput(vals[4])
          : closingR > 0
            ? Math.max(0, closingR - lr)
            : 0;
      const dd =
        (vals[6] ?? '').trim() !== ''
          ? parseNumericInput(vals[6])
          : closingD > 0
            ? Math.max(0, closingD - ld)
            : 0;

      const tc = closingC > 0 ? closingC : lc + dc;
      const tr = closingR > 0 ? closingR : lr + dr;
      const td = closingD > 0 ? closingD : ld + dd;

      const lac = lc ? Math.round(lr / lc) : 0;
      const dac = dc ? Math.round(dr / dc) : 0;
      const tac = tc ? Math.round(tr / tc) : 0;

      totals.lc += lc;
      totals.lr += lr;
      totals.ld += ld;
      totals.dc += dc;
      totals.dr += dr;
      totals.dd += dd;
      totals.tc += tc;
      totals.tr += tr;
      totals.td += td;

      return {
        key: `${r.menu}-${r.ts}`,
        record: r,
        date: r.date || '',
        outlet: r.outlet || '',
        submittedByName: r.submittedByName?.trim() || '-',
        lc,
        lr,
        lac,
        ld,
        dc,
        dr,
        dac,
        dd,
        tc,
        tr,
        tac,
        td,
      };
    });

    const mLac = totals.lc ? Math.round(totals.lr / totals.lc) : 0;
    const mDac = totals.dc ? Math.round(totals.dr / totals.dc) : 0;
    const mTac = totals.tc ? Math.round(totals.tr / totals.tc) : 0;

    return { rows, totals, mLac, mDac, mTac };
  }, [isDailyRevenue, filteredRecords]);

  const weeklySummaryData = useMemo(() => {
    if (dateRange || dateFilter || period !== 'mingguan') return null;
    const weeks = getMonthWeekRanges(now);
    return weeks.map((wk) => {
      const wkRecs = filteredRecords.filter(
        (r) => getMonthWeekNumber(r.date) === wk.weekNum,
      );
      if (isDailyRevenue) {
        let lr = 0;
        let dr = 0;
        let tc = 0;
        let tr = 0;
        let td = 0;
        for (const r of wkRecs) {
          const vals = r.vals ?? [];
          const lRev = parseNumericInput(vals[1]);
          const lCov = parseNumericInput(vals[2]);
          const lDsc = parseNumericInput(vals[3]);
          const cRev = parseNumericInput(vals[11]);
          const cCov = parseNumericInput(vals[12]);
          const cDsc = parseNumericInput(vals[13]);
          const dRev =
            (vals[4] ?? '').trim() !== ''
              ? parseNumericInput(vals[4])
              : cRev > 0
                ? Math.max(0, cRev - lRev)
                : 0;
          const dCov =
            (vals[5] ?? '').trim() !== ''
              ? parseNumericInput(vals[5])
              : cCov > 0
                ? Math.max(0, cCov - lCov)
                : 0;
          const dDsc =
            (vals[6] ?? '').trim() !== ''
              ? parseNumericInput(vals[6])
              : cDsc > 0
                ? Math.max(0, cDsc - lDsc)
                : 0;
          lr += lRev;
          dr += dRev;
          tc += cCov > 0 ? cCov : lCov + dCov;
          tr += cRev > 0 ? cRev : lRev + dRev;
          td += cDsc > 0 ? cDsc : lDsc + dDsc;
        }
        return {
          ...wk,
          count: wkRecs.length,
          lr,
          dr,
          tc,
          tr,
          tac: tc > 0 ? Math.round(tr / tc) : 0,
          td,
          nominal: tr,
          stars: [0, 0, 0, 0, 0],
          grTotal: 0,
          grAvg: null as number | null,
        };
      }
      if (isGoogleReview) {
        const stars = [0, 0, 0, 0, 0];
        for (const r of wkRecs) {
          for (const row of r.matrix?.values ?? []) {
            for (let ci = 0; ci < 5; ci++) {
              stars[ci] += Number(row?.[ci] ?? 0) || 0;
            }
          }
        }
        const grTotal = stars.reduce((a, b) => a + b, 0);
        const pts = stars[0] * 5 + stars[1] * 4 + stars[2] * 3 + stars[3] * 2 + stars[4];
        return {
          ...wk,
          count: wkRecs.length,
          lr: 0,
          dr: 0,
          tc: 0,
          tr: 0,
          tac: 0,
          td: 0,
          nominal: 0,
          stars,
          grTotal,
          grAvg: grTotal > 0 ? pts / grTotal : null,
        };
      }
      const numericFieldIdx = (menu.fields ?? []).findIndex(
        (f) => f.inputMode === 'numeric' && /nominal|biaya|target|actual/i.test(f.label),
      );
      const nomIdx = isPattyCash ? 2 : numericFieldIdx;
      const nominal =
        nomIdx >= 0
          ? wkRecs.reduce((s, r) => s + parseNumericInput(r.vals?.[nomIdx]), 0)
          : 0;
      return {
        ...wk,
        count: wkRecs.length,
        lr: 0,
        dr: 0,
        tc: 0,
        tr: 0,
        tac: 0,
        td: 0,
        nominal,
        stars: [0, 0, 0, 0, 0],
        grTotal: 0,
        grAvg: null as number | null,
      };
    });
  }, [dateRange, dateFilter, period, now, filteredRecords, isDailyRevenue, isGoogleReview, isPattyCash, menu.fields]);

  const yearlySummaryData = useMemo(() => {
    if (dateRange || dateFilter || period !== 'tahunan') return null;
    const yr = String(now.getFullYear());
    const numericFieldIdx = (menu.fields ?? []).findIndex(
      (f) => f.inputMode === 'numeric' && /nominal|biaya|target|actual/i.test(f.label),
    );
    const nomIdx = isPattyCash ? 2 : numericFieldIdx;

    return MONTH_NAMES_ID.map((monthName, mIdx) => {
      const prefix = `${yr}-${String(mIdx + 1).padStart(2, '0')}`;
      const moRecs = filteredRecords.filter((r) => r.date?.startsWith(prefix));
      if (isDailyRevenue) {
        let lr = 0;
        let dr = 0;
        let tc = 0;
        let tr = 0;
        let td = 0;
        for (const r of moRecs) {
          const vals = r.vals ?? [];
          const lRev = parseNumericInput(vals[1]);
          const lCov = parseNumericInput(vals[2]);
          const lDsc = parseNumericInput(vals[3]);
          const cRev = parseNumericInput(vals[11]);
          const cCov = parseNumericInput(vals[12]);
          const cDsc = parseNumericInput(vals[13]);
          const dRev =
            (vals[4] ?? '').trim() !== ''
              ? parseNumericInput(vals[4])
              : cRev > 0
                ? Math.max(0, cRev - lRev)
                : 0;
          const dCov =
            (vals[5] ?? '').trim() !== ''
              ? parseNumericInput(vals[5])
              : cCov > 0
                ? Math.max(0, cCov - lCov)
                : 0;
          const dDsc =
            (vals[6] ?? '').trim() !== ''
              ? parseNumericInput(vals[6])
              : cDsc > 0
                ? Math.max(0, cDsc - lDsc)
                : 0;
          lr += lRev;
          dr += dRev;
          tc += cCov > 0 ? cCov : lCov + dCov;
          tr += cRev > 0 ? cRev : lRev + dRev;
          td += cDsc > 0 ? cDsc : lDsc + dDsc;
        }
        return {
          monthName,
          count: moRecs.length,
          lr,
          dr,
          tc,
          tr,
          tac: tc > 0 ? Math.round(tr / tc) : 0,
          td,
          nominal: tr,
          stars: [0, 0, 0, 0, 0],
          grTotal: 0,
          grAvg: null as number | null,
        };
      }
      if (isGoogleReview) {
        const stars = [0, 0, 0, 0, 0];
        for (const r of moRecs) {
          for (const row of r.matrix?.values ?? []) {
            for (let ci = 0; ci < 5; ci++) {
              stars[ci] += Number(row?.[ci] ?? 0) || 0;
            }
          }
        }
        const grTotal = stars.reduce((a, b) => a + b, 0);
        const pts = stars[0] * 5 + stars[1] * 4 + stars[2] * 3 + stars[3] * 2 + stars[4];
        return {
          monthName,
          count: moRecs.length,
          lr: 0,
          dr: 0,
          tc: 0,
          tr: 0,
          tac: 0,
          td: 0,
          nominal: 0,
          stars,
          grTotal,
          grAvg: grTotal > 0 ? pts / grTotal : null,
        };
      }
      const nominal =
        nomIdx >= 0
          ? moRecs.reduce((s, r) => s + parseNumericInput(r.vals?.[nomIdx]), 0)
          : 0;
      return {
        monthName,
        count: moRecs.length,
        lr: 0,
        dr: 0,
        tc: 0,
        tr: 0,
        tac: 0,
        td: 0,
        nominal,
        stars: [0, 0, 0, 0, 0],
        grTotal: 0,
        grAvg: null as number | null,
      };
    });
  }, [dateRange, dateFilter, period, now, filteredRecords, isDailyRevenue, isGoogleReview, isPattyCash, menu.fields]);

  const dailyReportDetail = useMemo(() => {
    if (!isDailyRevenue) return null;
    const targetDate = dateRange
      ? dateRange.start === dateRange.end
        ? dateRange.start
        : `${dateRange.start} s/d ${dateRange.end}`
      : dateFilter || getTodayDateISO();
    const targetMonthPrefix = (dateRange ? dateRange.start : targetDate).slice(0, 7);
    const targetRecords = dateRange
      ? filteredRecords
      : filteredRecords.filter((r) => r.date === targetDate);
    const monthRecords = dateRange
      ? filteredRecords
      : filteredRecords.filter((r) => r.date?.startsWith(targetMonthPrefix));

    let mtdRev = 0;
    let mtdCover = 0;
    for (const r of monthRecords) {
      const vals = r.vals ?? [];
      const lunchRev = parseNumericInput(vals[1]);
      const lunchPax = parseNumericInput(vals[2]);
      const dinnerRev = parseNumericInput(vals[4]);
      const dinnerPax = parseNumericInput(vals[5]);
      const closingRev = parseNumericInput(vals[11]);
      const closingPax = parseNumericInput(vals[12]);

      mtdRev += closingRev > 0 ? closingRev : lunchRev + dinnerRev;
      mtdCover += closingPax > 0 ? closingPax : lunchPax + dinnerPax;
    }

    let totalRev = 0;
    let totalCover = 0;
    let discCeo = 0;
    let discInvestor = 0;
    let discMega = 0;
    let discDBS = 0;
    let discMember = 0;
    let discSatisfaction = 0;
    let discBackup = 0;
    const backupByName = new Map<string, number>();
    let grab = 0;
    let gofood = 0;
    let takeaway = 0;

    const breakdownRecords =
      dateRange || dateFilter ? targetRecords : filteredRecords;

    for (const r of targetRecords) {
      const vals = r.vals ?? [];
      const lunchRev = parseNumericInput(vals[1]);
      const lunchPax = parseNumericInput(vals[2]);
      const dinnerRev = parseNumericInput(vals[4]);
      const dinnerPax = parseNumericInput(vals[5]);
      const closingRev = parseNumericInput(vals[11]);
      const closingPax = parseNumericInput(vals[12]);

      totalRev += closingRev > 0 ? closingRev : lunchRev + dinnerRev;
      totalCover += closingPax > 0 ? closingPax : lunchPax + dinnerPax;
    }

    for (const r of breakdownRecords) {
      const vals = r.vals ?? [];

      const ceoClosing = parseNumericInput(vals[29]);
      const ceoLunch = parseNumericInput(vals[27]);
      const ceoDinner = parseNumericInput(vals[28]);
      discCeo += ceoClosing > 0 ? ceoClosing : ceoLunch + ceoDinner;

      const inv1 =
        parseNumericInput(vals[34]) > 0
          ? parseNumericInput(vals[34])
          : parseNumericInput(vals[32]);
      const inv2 =
        parseNumericInput(vals[39]) > 0
          ? parseNumericInput(vals[39])
          : parseNumericInput(vals[37]);
      const inv3 =
        parseNumericInput(vals[44]) > 0
          ? parseNumericInput(vals[44])
          : parseNumericInput(vals[42]);
      discInvestor += inv1 + inv2 + inv3;

      const megaClosing = parseNumericInput(vals[72]);
      const megaLunch = parseNumericInput(vals[70]);
      const megaCustom = parseNumericInput(vals[73]);
      discMega += (megaClosing > 0 ? megaClosing : megaLunch) + megaCustom;

      const dbsClosing = parseNumericInput(vals[64]);
      const dbsLunch = parseNumericInput(vals[62]);
      const dbsCustom = parseNumericInput(vals[65]);
      discDBS += (dbsClosing > 0 ? dbsClosing : dbsLunch) + dbsCustom;

      const justusClosing = parseNumericInput(vals[57]);
      const justusLunch = parseNumericInput(vals[55]);
      discMember += justusClosing > 0 ? justusClosing : justusLunch;

      discSatisfaction += parseNumericInput(vals[51]);
      const backupTotals = computeBackupDiscountTotals(
        vals[BACKUP_DISCOUNT_VAL_INDEX],
      );
      discBackup += backupTotals.closingTotal;
      for (const bItem of backupTotals.items) {
        if (bItem.closing > 0 || bItem.hasLunch || bItem.hasClosing) {
          const normKey = bItem.name.trim().replace(/\s+/g, ' ').toLowerCase();
          const existingKey = Array.from(backupByName.keys()).find(
            (k) => k.trim().replace(/\s+/g, ' ').toLowerCase() === normKey,
          );
          const mapKey = existingKey ?? bItem.name;
          backupByName.set(
            mapKey,
            (backupByName.get(mapKey) ?? 0) + bItem.closing,
          );
        }
      }

      grab +=
        (vals[74] ?? '').trim() !== ''
          ? parseNumericInput(vals[74])
          : parseNumericInput(vals[14]) + parseNumericInput(vals[17]);
      gofood +=
        (vals[75] ?? '').trim() !== ''
          ? parseNumericInput(vals[75])
          : parseNumericInput(vals[15]) + parseNumericInput(vals[18]);
      takeaway +=
        (vals[76] ?? '').trim() !== ''
          ? parseNumericInput(vals[76])
          : parseNumericInput(vals[16]) + parseNumericInput(vals[19]);
    }

    const csBillPeriod =
      dateRange || dateFilter
        ? getCustomerSatisfactionBillTotals(
            allRecordsForPeriod,
            targetDate,
            outletFilter || undefined,
          ).todayBill
        : allRecordsForPeriod
            .filter(
              (r) =>
                r.menu === 'customerSatisfaction' &&
                (!outletFilter || r.outlet === outletFilter) &&
                matchesReportPeriod(r.date, period, now),
            )
            .reduce((sum, r) => sum + parseNumericInput(r.vals?.[2]), 0);
    const resolvedSatisfaction =
      csBillPeriod > 0 ? csBillPeriod : discSatisfaction;

    const avgCheck = totalCover ? Math.round(totalRev / totalCover) : 0;
    const totalDisc =
      discCeo +
      discInvestor +
      discMega +
      discDBS +
      discMember +
      resolvedSatisfaction +
      discBackup;
    const backupItems = Array.from(backupByName.entries()).map(
      ([name, amount]) => ({ name, amount }),
    );

    return {
      targetDate,
      totalRev,
      mtdRev,
      totalCover,
      mtdCover,
      avgCheck,
      discCeo,
      discInvestor,
      discMega,
      discDBS,
      discMember,
      discSatisfaction: resolvedSatisfaction,
      discBackup,
      backupItems,
      totalDisc,
      grab,
      gofood,
      takeaway,
    };
  }, [isDailyRevenue, filteredRecords, allRecordsForPeriod, outletFilter, dateFilter, dateRange, period, now]);

  const weeklyRevenueImage = useMemo(() => {
    if (!isDailyRevenue) return null;
    const refSource = dateRange?.start || dateFilter;
    const refDate =
      refSource && /^\d{4}-\d{2}-\d{2}$/.test(refSource)
        ? new Date(
            Number(refSource.slice(0, 4)),
            Number(refSource.slice(5, 7)) - 1,
            Number(refSource.slice(8, 10)),
          )
        : now;
    const year = refDate.getFullYear();
    const monthIdx = refDate.getMonth();
    const days = new Date(year, monthIdx + 1, 0).getDate();
    const monthPrefix = `${year}-${String(monthIdx + 1).padStart(2, '0')}`;
    const dayNames = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

    const outletScoped = records.filter(
      (r) =>
        (!outletFilter || r.outlet === outletFilter) &&
        (dateRange
          ? matchesReportDateRange(r.date, dateRange)
          : r.date?.startsWith(monthPrefix)),
    );

    const byDay = new Map<
      number,
      { target: number; lunch: number; dinner: number; total: number }
    >();

    for (const r of outletScoped) {
      const dayNum = Number(r.date.slice(8, 10));
      if (!Number.isFinite(dayNum) || dayNum < 1 || dayNum > days) continue;
      const vals = r.vals ?? [];
      const target = parseNumericInput(vals[0]);
      const lunch = parseNumericInput(vals[1]);
      const closingRev = parseNumericInput(vals[11]);
      const dinner =
        (vals[4] ?? '').trim() !== ''
          ? parseNumericInput(vals[4])
          : closingRev > 0
            ? Math.max(0, closingRev - lunch)
            : 0;
      const total = closingRev > 0 ? closingRev : lunch + dinner;

      const prev = byDay.get(dayNum) ?? {
        target: 0,
        lunch: 0,
        dinner: 0,
        total: 0,
      };
      byDay.set(dayNum, {
        target: prev.target + target,
        lunch: prev.lunch + lunch,
        dinner: prev.dinner + dinner,
        total: prev.total + total,
      });
    }

    const weekRanges: Array<[number, number, number]> = [
      [1, 1, 7],
      [2, 8, 15],
      [3, 16, 22],
      [4, 23, days],
    ];

    const buildDayRow = (d: number) => {
      const dateISO = `${monthPrefix}-${String(d).padStart(2, '0')}`;
      const agg = byDay.get(d) ?? { target: 0, lunch: 0, dinner: 0, total: 0 };
      let target = agg.target;
      if (target === 0) {
        if (outletFilter) {
          target = parseNumericInput(
            getDailyTargetForDate(
              loadMtdBudgetForDailyRevenue(outletFilter, refDate),
              dateISO,
              refDate,
            ),
          );
        } else {
          const sumOutlets = OUTLETS.reduce(
            (sum, o) =>
              sum +
              parseNumericInput(
                getDailyTargetForDate(
                  loadMtdBudgetForDailyRevenue(o, refDate),
                  dateISO,
                  refDate,
                ),
              ),
            0,
          );
          target =
            sumOutlets > 0
              ? sumOutlets
              : parseNumericInput(
                  getDailyTargetForDate(
                    loadMtdBudgetPeriod(refDate),
                    dateISO,
                    refDate,
                  ),
                );
        }
      }
      const total = agg.total;
      const ach = target > 0 ? `${((total / target) * 100).toFixed(1)}%` : '0%';
      const selisih = total - target;
      const dayName = dayNames[new Date(year, monthIdx, d).getDay()];
      return {
        day: d,
        dayLabel: String(d).padStart(2, '0'),
        dayName,
        target,
        lunch: agg.lunch,
        dinner: agg.dinner,
        total,
        ach,
        selisih,
      };
    };

    return weekRanges
      .map(([wNum, start, end]) => {
        const endClamped = Math.min(end, days);
        const weekdayRows: ReturnType<typeof buildDayRow>[] = [];
        const weekendRows: ReturnType<typeof buildDayRow>[] = [];
        for (let d = start; d <= endClamped; d++) {
          const dateISO = `${monthPrefix}-${String(d).padStart(2, '0')}`;
          if (dateRange && !matchesReportDateRange(dateISO, dateRange)) {
            continue;
          }
          const dow = new Date(year, monthIdx, d).getDay();
          const item = buildDayRow(d);
          if (dow === 0 || dow === 6) {
            weekendRows.push(item);
          } else {
            weekdayRows.push(item);
          }
        }
        const totWd = weekdayRows.reduce((s, r) => s + r.total, 0);
        const avgWd = weekdayRows.length ? Math.round(totWd / weekdayRows.length) : 0;
        const totWe = weekendRows.reduce((s, r) => s + r.total, 0);
        const avgWe = weekendRows.length ? Math.round(totWe / weekendRows.length) : 0;

        return {
          wNum,
          start,
          endClamped,
          weekdayRows,
          weekendRows,
          totWd,
          avgWd,
          totWe,
          avgWe,
        };
      })
      .filter((w) => w.weekdayRows.length > 0 || w.weekendRows.length > 0);
  }, [isDailyRevenue, records, outletFilter, dateFilter, dateRange, now]);

  const revenueExtraData = useMemo(() => {
    if (!isDailyRevenue) return null;
    const refSource = dateRange?.end || dateFilter;
    const refDate =
      refSource && /^\d{4}-\d{2}-\d{2}$/.test(refSource)
        ? new Date(
            Number(refSource.slice(0, 4)),
            Number(refSource.slice(5, 7)) - 1,
            Number(refSource.slice(8, 10)),
          )
        : now;
    const year = refDate.getFullYear();
    const monthIdx = refDate.getMonth();
    const days = new Date(year, monthIdx + 1, 0).getDate();
    const todayDay = refDate.getDate();
    const monthPrefix = `${year}-${String(monthIdx + 1).padStart(2, '0')}`;

    const outletScoped = records.filter(
      (r) =>
        (!outletFilter || r.outlet === outletFilter) &&
        (dateRange
          ? matchesReportDateRange(r.date, dateRange)
          : r.date?.startsWith(monthPrefix)),
    );

    const byDay = new Map<number, { lunch: number; dinner: number }>();
    for (const r of outletScoped) {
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
      const prev = byDay.get(dayNum) ?? { lunch: 0, dinner: 0 };
      byDay.set(dayNum, {
        lunch: prev.lunch + lunch,
        dinner: prev.dinner + dinner,
      });
    }

    if (byDay.size === 0) {
      try {
        const legacyRaw = localStorage.getItem('data_revenue');
        if (legacyRaw) {
          const legacyArr = JSON.parse(legacyRaw) as Array<{
            month?: number;
            year?: number;
            day?: number;
            lunch?: number;
            dinner?: number;
          }>;
          if (Array.isArray(legacyArr)) {
            for (const x of legacyArr) {
              if (x && x.month === monthIdx + 1 && x.year === year) {
                const d = Number(x.day || 1);
                if (d >= 1 && d <= days) {
                  const prev = byDay.get(d) ?? { lunch: 0, dinner: 0 };
                  byDay.set(d, {
                    lunch: prev.lunch + Number(x.lunch || 0),
                    dinner: prev.dinner + Number(x.dinner || 0),
                  });
                }
              }
            }
          }
        }
      } catch {
        // Ignore malformed legacy data_revenue
      }
    }

    const filledDays = Array.from(byDay.entries()).map(([day, val]) => ({
      day,
      lunch: val.lunch,
      dinner: val.dinner,
      total: val.lunch + val.dinner,
    }));

    const lunch = filledDays.reduce((s, x) => s + x.lunch, 0);
    const dinner = filledDays.reduce((s, x) => s + x.dinner, 0);
    const total = lunch + dinner;

    const todayEntry = byDay.get(todayDay);
    const todayLunch = todayEntry?.lunch ?? 0;
    const todayDinner = todayEntry?.dinner ?? 0;
    const todayTotal = todayLunch + todayDinner;

    const filledCount = filledDays.length;
    const avgLunch = filledCount ? lunch / filledCount : 0;
    const avgDinner = filledCount ? dinner / filledCount : 0;
    const avgTotal = filledCount ? total / filledCount : 0;

    const sisaHari = Math.max(0, days - todayDay);
    let weekdaySisa = 0;
    let weekendSisa = 0;
    for (let d = todayDay + 1; d <= days; d++) {
      const dow = new Date(year, monthIdx, d).getDay();
      if (dow === 0 || dow === 6) weekendSisa++;
      else weekdaySisa++;
    }

    const weekdayData = filledDays.filter((x) => {
      const dow = new Date(year, monthIdx, x.day).getDay();
      return dow !== 0 && dow !== 6;
    });
    const weekendData = filledDays.filter((x) => {
      const dow = new Date(year, monthIdx, x.day).getDay();
      return dow === 0 || dow === 6;
    });

    const avgWeekday = weekdayData.length
      ? weekdayData.reduce((s, x) => s + x.total, 0) / weekdayData.length
      : avgTotal;
    const avgWeekend = weekendData.length
      ? weekendData.reduce((s, x) => s + x.total, 0) / weekendData.length
      : avgTotal;

    const forecastWeekday = weekdaySisa * avgWeekday;
    const forecastWeekend = weekendSisa * avgWeekend;
    const projected = total + forecastWeekday + forecastWeekend;

    return {
      monthLong: refDate.toLocaleString('id-ID', { month: 'long' }),
      monthShort: refDate.toLocaleString('id-ID', { month: 'short' }),
      year,
      todayDay,
      lunch,
      dinner,
      total,
      todayLunch,
      todayDinner,
      todayTotal,
      avgLunch,
      avgDinner,
      avgTotal,
      filledCount,
      weekdayCount: weekdayData.length,
      weekendCount: weekendData.length,
      avgWeekday,
      avgWeekend,
      sisaHari,
      weekdaySisa,
      weekendSisa,
      forecastWeekday,
      forecastWeekend,
      projected,
    };
  }, [isDailyRevenue, records, outletFilter, dateFilter, dateRange, now]);

  const handleCopyWaLunch = async () => {
    const todayISO = getTodayDateISO(now);
    const targetDate = dateFilter || todayISO;
    const monthPrefix = targetDate.slice(0, 7);
    const outletRecs = records.filter(
      (r) => !outletFilter || r.outlet === outletFilter,
    );
    const targetRecords = outletRecs.filter((r) => r.date === targetDate);
    const monthRecords = outletRecs.filter((r) =>
      r.date?.startsWith(monthPrefix),
    );

    let revenue = 0;
    let cover = 0;
    let discount = 0;
    let grabFood = 0;
    let goFood = 0;
    let takeAway = 0;
    let ceoDisc = 0;
    let investorDisc = 0;
    const investorNames = new Set<string>();
    let memberCover = 0;
    let memberDisc = 0;
    let dbsCover = 0;
    let dbsRevenue = 0;
    let megaCover = 0;
    let megaRevenue = 0;
    let pettyCashSum = 0;
    let hasPettyCashInput = false;
    let setor = 0;

    for (const r of targetRecords) {
      const vals = r.vals ?? [];
      const recBackup = computeBackupDiscountTotals(
        vals[BACKUP_DISCOUNT_VAL_INDEX],
      );
      revenue += parseNumericInput(vals[1]);
      cover += parseNumericInput(vals[2]);
      discount += Math.max(0, parseNumericInput(vals[3]) - recBackup.lunchTotal);
      grabFood += parseNumericInput(vals[14]);
      goFood += parseNumericInput(vals[15]);
      takeAway += parseNumericInput(vals[16]);
      ceoDisc += parseNumericInput(vals[27]);

      if (targetDate === todayISO) {
        const invEntries: Array<[string | undefined, string | undefined]> = [
          [vals[30], vals[32]],
          [vals[35], vals[37]],
          [vals[40], vals[42]],
        ];
        for (const [nameRaw, discRaw] of invEntries) {
          const dVal = parseNumericInput(discRaw);
          if (dVal > 0) {
            investorDisc += dVal;
            if (nameRaw?.trim()) {
              investorNames.add(nameRaw.trim());
            }
          }
        }
      }

      memberCover += parseNumericInput(vals[52]);
      memberDisc += parseNumericInput(vals[55]);
      dbsCover += parseNumericInput(vals[59]);
      dbsRevenue += parseNumericInput(vals[62]);
      megaCover += parseNumericInput(vals[67]);
      megaRevenue += parseNumericInput(vals[70]);
      if ((vals[7] ?? '').trim() !== '') {
        hasPettyCashInput = true;
        pettyCashSum += parseNumericInput(vals[7]);
      }
      setor += parseNumericInput(vals[8]);
    }

    let mtdRevenue = 0;
    let mtdCover = 0;
    let mtdDiscount = 0;
    const uniqueDates = new Set<string>();
    for (const r of monthRecords) {
      if (r.date) uniqueDates.add(r.date);
      const vals = r.vals ?? [];
      const recBackup = computeBackupDiscountTotals(
        vals[BACKUP_DISCOUNT_VAL_INDEX],
      );
      mtdRevenue += parseNumericInput(vals[1]);
      mtdCover += parseNumericInput(vals[2]);
      mtdDiscount += Math.max(0, parseNumericInput(vals[3]) - recBackup.lunchTotal);
    }

    const resolvedOutlet =
      outletFilter ||
      defaultOutlet ||
      localStorage.getItem('inputOutlet') ||
      localStorage.getItem('selectedOutlet') ||
      'SH CIPETE';

    const fallbackInv =
      targetDate === todayISO && investorDisc === 0
        ? getTodayInvestorTx(outletFilter || resolvedOutlet, todayISO)
        : null;
    const finalInvestorDisc =
      investorDisc > 0 ? investorDisc : fallbackInv?.disc || 0;
    const finalInvestorName =
      investorDisc > 0
        ? Array.from(investorNames).join(', ')
        : fallbackInv?.name || '';
    const hasInvestorToday = targetDate === todayISO && finalInvestorDisc > 0;

    const txt = buildWaLunchText({
      outlet: resolvedOutlet,
      dateStr: formatWaLunchDateStr(targetDate),
      revenue,
      cover,
      avg: cover > 0 ? Math.round(revenue / cover) : 0,
      discount,
      mtdRevenue,
      mtdCover,
      mtdAvg: mtdCover > 0 ? Math.round(mtdRevenue / mtdCover) : 0,
      mtdAvgPerDay:
        uniqueDates.size > 0 ? Math.round(mtdRevenue / uniqueDates.size) : 0,
      mtdDiscount,
      dineIn: Math.max(0, revenue - goFood - grabFood - takeAway),
      takeAway,
      goFood,
      grabFood,
      ceoDisc,
      investorName: hasInvestorToday ? finalInvestorName : '',
      investorDisc: hasInvestorToday ? finalInvestorDisc : 0,
      investorDate: hasInvestorToday ? todayISO : undefined,
      memberCover,
      memberDisc,
      dbsCover,
      dbsRevenue,
      megaCover,
      megaRevenue,
      pettyCash: hasPettyCashInput ? pettyCashSum : 1500000,
      setor,
    });

    try {
      await navigator.clipboard.writeText(txt);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = txt;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
    }

    setCopiedWaLunch(true);
    window.setTimeout(() => setCopiedWaLunch(false), 2500);
  };

  const handleCopyWaClosing = async () => {
    const todayISO = getTodayDateISO(now);
    const targetDate = dateFilter || todayISO;
    const monthPrefix = targetDate.slice(0, 7);
    const outletRecs = records.filter(
      (r) => !outletFilter || r.outlet === outletFilter,
    );
    const targetRecords = outletRecs.filter((r) => r.date === targetDate);
    const monthRecords = outletRecs.filter((r) =>
      r.date?.startsWith(monthPrefix),
    );

    let revenue = 0;
    let cover = 0;
    let discount = 0;
    let grabFood = 0;
    let goFood = 0;
    let takeAway = 0;
    let ceoDisc = 0;
    let investorDisc = 0;
    const investorNames = new Set<string>();
    let memberCover = 0;
    let memberDisc = 0;
    let dbsCover = 0;
    let dbsRevenue = 0;
    let megaCover = 0;
    let megaRevenue = 0;
    let pettyCashSum = 0;
    let hasPettyCashInput = false;
    let setor = 0;
    const nonFoodTexts: string[] = [];

    for (const r of targetRecords) {
      const vals = r.vals ?? [];
      const lunchRev = parseNumericInput(vals[1]);
      const lunchCov = parseNumericInput(vals[2]);
      const lunchDsc = parseNumericInput(vals[3]);
      const dinnerRev = parseNumericInput(vals[4]);
      const dinnerCov = parseNumericInput(vals[5]);
      const dinnerDsc = parseNumericInput(vals[6]);
      const closingR = parseNumericInput(vals[11]);
      const closingC = parseNumericInput(vals[12]);
      const closingD = parseNumericInput(vals[13]);

      const recBackup = computeBackupDiscountTotals(
        vals[BACKUP_DISCOUNT_VAL_INDEX],
      );
      revenue += closingR > 0 ? closingR : lunchRev + dinnerRev;
      cover += closingC > 0 ? closingC : lunchCov + dinnerCov;
      const rawDisc = closingD > 0 ? closingD : lunchDsc + dinnerDsc;
      discount += Math.max(0, rawDisc - recBackup.closingTotal);

      grabFood +=
        (vals[74] ?? '').trim() !== ''
          ? parseNumericInput(vals[74])
          : parseNumericInput(vals[14]) + parseNumericInput(vals[17]);
      goFood +=
        (vals[75] ?? '').trim() !== ''
          ? parseNumericInput(vals[75])
          : parseNumericInput(vals[15]) + parseNumericInput(vals[18]);
      takeAway +=
        (vals[76] ?? '').trim() !== ''
          ? parseNumericInput(vals[76])
          : parseNumericInput(vals[16]) + parseNumericInput(vals[19]);

      const ceoC = parseNumericInput(vals[29]);
      ceoDisc +=
        ceoC > 0
          ? ceoC
          : parseNumericInput(vals[27]) + parseNumericInput(vals[28]);

      if (targetDate === todayISO) {
        const invEntries: Array<[string | undefined, string | undefined, string | undefined]> = [
          [vals[30], vals[32], vals[34]],
          [vals[35], vals[37], vals[39]],
          [vals[40], vals[42], vals[44]],
        ];
        for (const [nameRaw, lunchRaw, closingRaw] of invEntries) {
          const closingVal = parseNumericInput(closingRaw);
          const lunchVal = parseNumericInput(lunchRaw);
          const dVal = closingVal > 0 ? closingVal : lunchVal;
          if (dVal > 0) {
            investorDisc += dVal;
            if (nameRaw?.trim()) {
              investorNames.add(nameRaw.trim());
            }
          }
        }
      }

      const mCovC = parseNumericInput(vals[54]);
      const mRevC = parseNumericInput(vals[57]);
      memberCover += mCovC > 0 ? mCovC : parseNumericInput(vals[52]);
      memberDisc += mRevC > 0 ? mRevC : parseNumericInput(vals[55]);

      const dCovC = parseNumericInput(vals[61]);
      const dRevC = parseNumericInput(vals[64]);
      dbsCover += dCovC > 0 ? dCovC : parseNumericInput(vals[59]);
      dbsRevenue += dRevC > 0 ? dRevC : parseNumericInput(vals[62]);

      const mgCovC = parseNumericInput(vals[69]);
      const mgRevC = parseNumericInput(vals[72]);
      megaCover += mgCovC > 0 ? mgCovC : parseNumericInput(vals[67]);
      megaRevenue += mgRevC > 0 ? mgRevC : parseNumericInput(vals[70]);

      if ((vals[7] ?? '').trim() !== '') {
        hasPettyCashInput = true;
        pettyCashSum += parseNumericInput(vals[7]);
      }
      setor += parseNumericInput(vals[8]);
      if ((vals[77] ?? '').trim() !== '') {
        nonFoodTexts.push(vals[77].trim());
      }
    }

    let mtdRevenue = 0;
    let mtdCover = 0;
    let mtdDiscount = 0;
    const uniqueDates = new Set<string>();
    for (const r of monthRecords) {
      if (r.date) uniqueDates.add(r.date);
      const vals = r.vals ?? [];
      const lRev = parseNumericInput(vals[1]);
      const lCov = parseNumericInput(vals[2]);
      const lDsc = parseNumericInput(vals[3]);
      const dRev = parseNumericInput(vals[4]);
      const dCov = parseNumericInput(vals[5]);
      const dDsc = parseNumericInput(vals[6]);
      const cRev = parseNumericInput(vals[11]);
      const cCov = parseNumericInput(vals[12]);
      const cDsc = parseNumericInput(vals[13]);

      const recBackup = computeBackupDiscountTotals(
        vals[BACKUP_DISCOUNT_VAL_INDEX],
      );
      mtdRevenue += cRev > 0 ? cRev : lRev + dRev;
      mtdCover += cCov > 0 ? cCov : lCov + dCov;
      const rawMtdDisc = cDsc > 0 ? cDsc : lDsc + dDsc;
      mtdDiscount += Math.max(0, rawMtdDisc - recBackup.closingTotal);
    }

    let inputNonFood = nonFoodTexts.join(', ');
    if (!inputNonFood) {
      const nonFoodPc = allRecordsForPeriod.filter(
        (r) =>
          r.menu === 'pettyCash' &&
          r.date === targetDate &&
          (!outletFilter || r.outlet === outletFilter) &&
          r.vals?.[0] === 'Non Commodity',
      );
      if (nonFoodPc.length > 0) {
        const pcSum = nonFoodPc.reduce(
          (sum, r) => sum + parseNumericInput(r.vals?.[2]),
          0,
        );
        inputNonFood =
          pcSum > 0
            ? `Rp. ${Math.round(pcSum).toLocaleString('id-ID')}`
            : nonFoodPc
                .map((r) => r.vals?.[1]?.trim())
                .filter(Boolean)
                .join(', ') || '-';
      }
    }

    const resolvedOutlet =
      outletFilter ||
      defaultOutlet ||
      localStorage.getItem('inputOutlet') ||
      localStorage.getItem('selectedOutlet') ||
      'SH CIPETE';

    const fallbackInv =
      targetDate === todayISO && investorDisc === 0
        ? getTodayInvestorTx(outletFilter || resolvedOutlet, todayISO)
        : null;
    const finalInvestorDisc =
      investorDisc > 0 ? investorDisc : fallbackInv?.disc || 0;
    const finalInvestorName =
      investorDisc > 0
        ? Array.from(investorNames).join(', ')
        : fallbackInv?.name || '';
    const hasInvestorToday = targetDate === todayISO && finalInvestorDisc > 0;

    const txt = buildWaClosingText({
      outlet: resolvedOutlet,
      dateStr: formatWaLunchDateStr(targetDate),
      revenue,
      cover,
      avg: cover > 0 ? Math.round(revenue / cover) : 0,
      discount,
      mtdRevenue,
      mtdCover,
      mtdAvg: mtdCover > 0 ? Math.round(mtdRevenue / mtdCover) : 0,
      mtdAvgPerDay:
        uniqueDates.size > 0 ? Math.round(mtdRevenue / uniqueDates.size) : 0,
      mtdDiscount,
      dineIn: Math.max(0, revenue - goFood - grabFood - takeAway),
      takeAway,
      goFood,
      grabFood,
      ceoDisc,
      investorName: hasInvestorToday ? finalInvestorName : '',
      investorDisc: hasInvestorToday ? finalInvestorDisc : 0,
      investorDate: hasInvestorToday ? todayISO : undefined,
      memberCover,
      memberDisc,
      dbsCover,
      dbsRevenue,
      megaCover,
      megaRevenue,
      pettyCash: hasPettyCashInput ? pettyCashSum : 1500000,
      setor,
      inputNonFood: inputNonFood || '-',
    });

    try {
      await navigator.clipboard.writeText(txt);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = txt;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
    }

    setCopiedWaClosing(true);
    window.setTimeout(() => setCopiedWaClosing(false), 2500);
  };

  return (
    <section
      data-page="report"
      className={isDailyRevenue ? 'mx-auto w-full max-w-7xl' : 'mx-auto max-w-4xl'}
    >
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-xs transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3B5BDB] whitespace-nowrap shrink-0"
        >
          <ArrowLeft className="h-4 w-4" />
          Kembali
        </button>

        <button
          type="button"
          onClick={onOpenInput}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#6C3BFF] px-4 py-2 text-xs font-bold text-white shadow-xs transition-colors hover:bg-[#5B2BE8] whitespace-nowrap shrink-0"
        >
          <FilePlus2 className="h-4 w-4" />
          Input Data Baru
        </button>
      </div>

      <div className="report-card-main rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs sm:p-8">
        <div className="mb-6 flex flex-col gap-4 border-b border-slate-100 pb-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#7C5CFF] text-white">
              <MenuIcon name={menu.icon} className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-extrabold tracking-tight text-slate-900 sm:text-xl">
                {menu.label} — Laporan
              </h1>
              <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                {records.length} data tersimpan di perangkat
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter outlet laporan"
              value={outletFilter}
              onChange={(e) => {
                const next = e.target.value;
                setOutletFilter(next);
                try {
                  localStorage.setItem('viewOutlet', next || 'Semua Outlet');
                } catch {
                  // Ignore storage errors
                }
              }}
              className="min-h-[42px] rounded-xl border border-slate-200 bg-[#F4F5F9] px-3 py-2 text-xs font-semibold text-slate-800 focus:border-[#6C3BFF] focus:bg-white focus:outline-none"
            >
              <option value="">-- Semua Outlet --</option>
              {OUTLETS.map((outlet) => (
                <option key={outlet} value={outlet}>
                  {outlet}
                </option>
              ))}
            </select>
          </div>
        </div>

        <ReportDateFilterBar
          value={dateRange}
          onChange={(next) => {
            setDateRange(next);
            if (next) setDateFilter('');
          }}
        />

        {defaultOutlet.trim() && (
          <div
            id="lockedOutletInfo"
            className="mb-5 flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-xl border border-[#C7D2FE] bg-[#EEF2FF] px-3.5 py-2.5 text-xs text-[#1E2A8A]"
          >
            <span className="inline-flex items-center gap-1.5 font-semibold">
              <Lock className="h-3.5 w-3.5 shrink-0" />
              INPUT UNTUK: <b>{defaultOutlet.trim()}</b>
            </span>
            <span className="text-slate-400">|</span>
            <span className="inline-flex items-center gap-1.5 font-semibold">
              <Eye className="h-3.5 w-3.5 shrink-0" />
              LIHAT DATA: <b id="viewOutletLabel">{outletFilter || 'Semua Outlet'}</b>
            </span>
            <span className="text-[11px] font-medium text-slate-600">
              - Input outlet lain terkunci, lihat data boleh pindah outlet
            </span>
          </div>
        )}

        {isSpecialRecapMenuId(menu.id) && (
          <div className="mb-5">
            <DailySpecialRecapEyeTable
              menuId={menu.id}
              records={records}
              outletFilter={outletFilter || 'ALL'}
              dateRange={dateRange}
              defaultOpen
            />
          </div>
        )}

        {!isSpecialMenu && !isManPower && !isOvertime && (
          <div className="mb-5 flex flex-col gap-2.5 rounded-xl border border-slate-200/80 bg-[#F4F5F9]/70 p-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap gap-1.5">
              {EYE_REPORT_PERIODS.map((p) => {
                const isActive = !dateRange && !dateFilter && period === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setDateFilter('');
                      setDateRange(null);
                      setReportDateFilter(null);
                      setPeriod(p.id);
                    }}
                    className={`rounded-lg px-3 py-1.5 text-[11px] font-extrabold transition-colors ${
                      isActive
                        ? 'bg-[#1E2A8A] text-white shadow-xs'
                        : 'border border-slate-200 bg-white text-[#1E2A8A] hover:bg-indigo-50'
                    }`}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>
            <span className="font-mono text-[11px] font-semibold text-slate-500 tabular-nums">
              {dateRange
                ? `Rentang · ${formatDateRangeLabelID(dateRange)}`
                : dateFilter
                  ? `Tanggal · ${dateFilter}`
                  : getReportPeriodBadgeText(period, now)}
            </span>
          </div>
        )}

        {isGsi && (
          <GsiRegionalReportBox
            records={allRecordsForPeriod}
            outletFilter={outletFilter}
            period={period}
            dateFilter={dateFilter}
            dateRange={dateRange}
            now={now}
          />
        )}

        {isGoogleReview && (
          <div className="mb-5 space-y-4">
            <ReportPeriodTable
              title="REKAP GOOGLE REVIEW PER OUTLET"
              headers={[
                { label: 'OUTLET', align: 'left' },
                { label: 'TODAY', align: 'center' },
                { label: 'REV TODAY' },
                { label: 'PERIODE', align: 'center' },
                { label: 'TOTAL REV' },
              ]}
              rows={periodData.cards.map((r) => ({
                key: `gr-out-${r.name}`,
                cells: [
                  r.name,
                  r.grTodayRating !== null ? r.grTodayRating.toFixed(1) : '-',
                  r.grTodayCount,
                  r.grMtdRating !== null ? r.grMtdRating.toFixed(1) : '-',
                  r.grMtdCount,
                ],
              }))}
              footer={[
                'TOTAL',
                periodData.totals.totalGrTodayRating !== null
                  ? periodData.totals.totalGrTodayRating.toFixed(1)
                  : '-',
                periodData.totals.totalGrTodayCount,
                periodData.totals.totalGrMtdRating !== null
                  ? periodData.totals.totalGrMtdRating.toFixed(1)
                  : '-',
                periodData.totals.totalGrMtdCount,
              ]}
            />

            {weeklySummaryData && (
              <ReportPeriodTable
                title="REKAP GOOGLE REVIEW PER MINGGU (WEEK 1 – WEEK 4)"
                headers={[
                  { label: 'MINGGU', align: 'left' },
                  { label: '5 ★', align: 'center' },
                  { label: '4 ★', align: 'center' },
                  { label: '3 ★', align: 'center' },
                  { label: '2 ★', align: 'center' },
                  { label: '1 ★', align: 'center' },
                  { label: 'TOTAL ULASAN' },
                  { label: 'RATING', align: 'center' },
                ]}
                rows={weeklySummaryData.map((wk) => ({
                  key: `gr-wk-${wk.weekNum}`,
                  cells: [
                    `${wk.label} (${wk.rangeLabel})`,
                    wk.stars[0],
                    wk.stars[1],
                    wk.stars[2],
                    wk.stars[3],
                    wk.stars[4],
                    wk.grTotal,
                    wk.grAvg !== null ? `★ ${wk.grAvg.toFixed(1)}` : '-',
                  ],
                }))}
                footer={[
                  'TOTAL MINGGUAN',
                  weeklySummaryData.reduce((s, w) => s + w.stars[0], 0),
                  weeklySummaryData.reduce((s, w) => s + w.stars[1], 0),
                  weeklySummaryData.reduce((s, w) => s + w.stars[2], 0),
                  weeklySummaryData.reduce((s, w) => s + w.stars[3], 0),
                  weeklySummaryData.reduce((s, w) => s + w.stars[4], 0),
                  weeklySummaryData.reduce((s, w) => s + w.grTotal, 0),
                  '-',
                ]}
              />
            )}

            {yearlySummaryData && (
              <ReportPeriodTable
                title={`REKAP GOOGLE REVIEW TAHUNAN (JANUARI – DESEMBER ${now.getFullYear()})`}
                headers={[
                  { label: 'BULAN', align: 'left' },
                  { label: '5 ★', align: 'center' },
                  { label: '4 ★', align: 'center' },
                  { label: '3 ★', align: 'center' },
                  { label: '2 ★', align: 'center' },
                  { label: '1 ★', align: 'center' },
                  { label: 'TOTAL ULASAN' },
                  { label: 'RATING', align: 'center' },
                ]}
                rows={yearlySummaryData.map((mo) => ({
                  key: `gr-yr-${mo.monthName}`,
                  cells: [
                    mo.monthName,
                    mo.stars[0],
                    mo.stars[1],
                    mo.stars[2],
                    mo.stars[3],
                    mo.stars[4],
                    mo.grTotal,
                    mo.grAvg !== null ? `★ ${mo.grAvg.toFixed(1)}` : '-',
                  ],
                }))}
                footer={[
                  `TOTAL ${now.getFullYear()}`,
                  yearlySummaryData.reduce((s, m) => s + m.stars[0], 0),
                  yearlySummaryData.reduce((s, m) => s + m.stars[1], 0),
                  yearlySummaryData.reduce((s, m) => s + m.stars[2], 0),
                  yearlySummaryData.reduce((s, m) => s + m.stars[3], 0),
                  yearlySummaryData.reduce((s, m) => s + m.stars[4], 0),
                  yearlySummaryData.reduce((s, m) => s + m.grTotal, 0),
                  '-',
                ]}
              />
            )}
          </div>
        )}

        {isDailyRevenue && dailyReportSummary && (
          <div className="mb-5 space-y-4">
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <button
                type="button"
                onClick={handleCopyWaLunch}
                className="w-full rounded-xl bg-[#25D366] px-4 py-3 text-sm font-extrabold text-white shadow-xs transition-all hover:brightness-105 active:scale-[0.99]"
              >
                {copiedWaLunch
                  ? '✅ Template Lunch tersalin! Tinggal paste ke WA.'
                  : '📋 COPY WA LUNCH'}
              </button>

              <button
                type="button"
                onClick={handleCopyWaClosing}
                className="w-full rounded-xl bg-[#1E2A8A] px-4 py-3 text-sm font-extrabold text-white shadow-xs transition-all hover:brightness-110 active:scale-[0.99]"
              >
                {copiedWaClosing
                  ? '✅ Template Closing tersalin! Tinggal paste ke WA.'
                  : '📋 COPY WA CLOSING'}
              </button>
            </div>

            {weeklySummaryData && (
              <ReportPeriodTable
                title="REKAP DAILY REVENUE PER MINGGU (WEEK 1 – WEEK 4)"
                headers={[
                  { label: 'MINGGU', align: 'left' },
                  { label: 'HARI', align: 'center' },
                  { label: 'LUNCH REV' },
                  { label: 'DINNER REV' },
                  { label: 'TOTAL COVER' },
                  { label: 'TOTAL REVENUE' },
                  { label: 'AVG CHECK' },
                  { label: 'DISCOUNT' },
                ]}
                rows={weeklySummaryData.map((wk) => ({
                  key: `dr-wk-${wk.weekNum}`,
                  cells: [
                    `${wk.label} (${wk.rangeLabel})`,
                    wk.count,
                    formatRupiah(wk.lr),
                    formatRupiah(wk.dr),
                    wk.tc.toLocaleString('id-ID'),
                    formatRupiah(wk.tr),
                    formatRupiah(wk.tac),
                    formatRupiah(wk.td),
                  ],
                }))}
                footer={[
                  'TOTAL MINGGUAN',
                  weeklySummaryData.reduce((s, w) => s + w.count, 0),
                  formatRupiah(weeklySummaryData.reduce((s, w) => s + w.lr, 0)),
                  formatRupiah(weeklySummaryData.reduce((s, w) => s + w.dr, 0)),
                  weeklySummaryData.reduce((s, w) => s + w.tc, 0).toLocaleString('id-ID'),
                  formatRupiah(weeklySummaryData.reduce((s, w) => s + w.tr, 0)),
                  '-',
                  formatRupiah(weeklySummaryData.reduce((s, w) => s + w.td, 0)),
                ]}
              />
            )}

            {yearlySummaryData && (
              <ReportPeriodTable
                title={`REKAP DAILY REVENUE TAHUNAN (JANUARI – DESEMBER ${now.getFullYear()})`}
                headers={[
                  { label: 'BULAN', align: 'left' },
                  { label: 'HARI', align: 'center' },
                  { label: 'LUNCH REV' },
                  { label: 'DINNER REV' },
                  { label: 'TOTAL COVER' },
                  { label: 'TOTAL REVENUE' },
                  { label: 'AVG CHECK' },
                  { label: 'DISCOUNT' },
                ]}
                rows={yearlySummaryData.map((mo) => ({
                  key: `dr-yr-${mo.monthName}`,
                  cells: [
                    mo.monthName,
                    mo.count,
                    formatRupiah(mo.lr),
                    formatRupiah(mo.dr),
                    mo.tc.toLocaleString('id-ID'),
                    formatRupiah(mo.tr),
                    formatRupiah(mo.tac),
                    formatRupiah(mo.td),
                  ],
                }))}
                footer={[
                  `TOTAL ${now.getFullYear()}`,
                  yearlySummaryData.reduce((s, m) => s + m.count, 0),
                  formatRupiah(yearlySummaryData.reduce((s, m) => s + m.lr, 0)),
                  formatRupiah(yearlySummaryData.reduce((s, m) => s + m.dr, 0)),
                  yearlySummaryData.reduce((s, m) => s + m.tc, 0).toLocaleString('id-ID'),
                  formatRupiah(yearlySummaryData.reduce((s, m) => s + m.tr, 0)),
                  '-',
                  formatRupiah(yearlySummaryData.reduce((s, m) => s + m.td, 0)),
                ]}
              />
            )}

            <div
              id="reportDailyRevenueBox"
              data-report="dailyRevenue"
              className="overflow-x-auto rounded-[18px] border border-slate-200/80 bg-white p-3.5 shadow-xs"
            >
              <table className="w-full min-w-[980px] border-collapse bg-white text-right text-[11px]">
                <thead>
                  <tr className="bg-[#1E2A8A] text-[10px] font-bold tracking-wider text-white">
                    <th
                      rowSpan={2}
                      className="px-2 py-2.5 text-left whitespace-nowrap"
                    >
                      DATE
                    </th>
                    <th
                      rowSpan={2}
                      className="px-2 py-2.5 text-left whitespace-nowrap"
                    >
                      DIINPUT OLEH
                    </th>
                    <th colSpan={4} className="px-2 py-2.5 text-center">
                      LUNCH
                    </th>
                    <th colSpan={4} className="px-2 py-2.5 text-center">
                      DINNER
                    </th>
                    <th colSpan={4} className="px-2 py-2.5 text-center">
                      TOTAL FB REVENUE
                    </th>
                    <th
                      rowSpan={2}
                      className="px-2 py-2.5 text-center whitespace-nowrap"
                    >
                      AKSI
                    </th>
                  </tr>
                  <tr className="bg-[#1E2A8A] text-[10px] font-bold tracking-wider text-white">
                    <th className="px-2 py-2.5">COVER</th>
                    <th className="px-2 py-2.5">REVENUE</th>
                    <th className="px-2 py-2.5">A/C</th>
                    <th className="px-2 py-2.5">DISC</th>
                    <th className="px-2 py-2.5">COVER</th>
                    <th className="px-2 py-2.5">REVENUE</th>
                    <th className="px-2 py-2.5">A/C</th>
                    <th className="px-2 py-2.5">DISC</th>
                    <th className="px-2 py-2.5">COVER</th>
                    <th className="px-2 py-2.5">REVENUE</th>
                    <th className="px-2 py-2.5">A/C</th>
                    <th className="px-2 py-2.5">DISC</th>
                  </tr>
                </thead>
                <tbody className="font-mono tabular-nums text-slate-900">
                  {dailyReportSummary.rows.length === 0 ? (
                    <tr className="border-b border-slate-100 bg-white">
                      {Array.from({ length: 15 }).map((_, idx) => (
                        <td
                          key={`empty-dr-${idx}`}
                          className={`px-2 py-2.5 text-slate-400 ${
                            idx <= 1 ? 'text-left' : 'text-center'
                          }`}
                        >
                          -
                        </td>
                      ))}
                    </tr>
                  ) : (
                    dailyReportSummary.rows.map((row, rowIdx) => {
                      const isEvenRow = rowIdx % 2 === 1;
                      const rowBg = isEvenRow ? 'bg-[#F4F5F9]' : 'bg-white';
                      const revCellBg = isEvenRow
                        ? 'bg-[#E0E7FF] text-[#1E2A8A] font-extrabold'
                        : 'bg-[#EEF2FF] text-[#1E2A8A] font-extrabold';

                      return (
                        <tr
                          key={row.key}
                          className={`${rowBg} border-b border-slate-100`}
                        >
                          <td className="px-2 py-2 text-left font-sans font-bold text-[#1E2A8A] whitespace-nowrap">
                            {row.date}
                            {!outletFilter && row.outlet ? (
                              <span className="ml-1.5 text-[10px] font-medium text-slate-500">
                                · {row.outlet}
                              </span>
                            ) : null}
                          </td>
                          <td className="px-2 py-2 text-left font-sans font-semibold text-slate-700 whitespace-nowrap">
                            {row.submittedByName}
                          </td>
                          <td className="px-2 py-2">{row.lc.toLocaleString('id-ID')}</td>
                          <td className={`${revCellBg} px-2 py-2`}>
                            {row.lr.toLocaleString('id-ID')}
                          </td>
                          <td className="px-2 py-2">{row.lac.toLocaleString('id-ID')}</td>
                          <td className="px-2 py-2">
                            {row.ld ? row.ld.toLocaleString('id-ID') : '-'}
                          </td>
                          <td className="px-2 py-2">{row.dc.toLocaleString('id-ID')}</td>
                          <td className={`${revCellBg} px-2 py-2`}>
                            {row.dr.toLocaleString('id-ID')}
                          </td>
                          <td className="px-2 py-2">{row.dac.toLocaleString('id-ID')}</td>
                          <td className="px-2 py-2">
                            {row.dd ? row.dd.toLocaleString('id-ID') : '-'}
                          </td>
                          <td className="px-2 py-2">{row.tc.toLocaleString('id-ID')}</td>
                          <td className={`${revCellBg} px-2 py-2`}>
                            {row.tr.toLocaleString('id-ID')}
                          </td>
                          <td className="px-2 py-2">{row.tac.toLocaleString('id-ID')}</td>
                          <td className="px-2 py-2">
                            {row.td ? row.td.toLocaleString('id-ID') : '-'}
                          </td>
                          <td className="px-2 py-2 text-center font-sans whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              {onEditRecord && (
                                <button
                                  type="button"
                                  onClick={() => onEditRecord(row.record)}
                                  aria-label={`Edit laporan ${row.outlet} ${row.date}`}
                                  title="Edit"
                                  className="inline-flex items-center gap-1 rounded-md border border-indigo-200 bg-white px-2 py-1 text-[10px] font-bold text-[#1E2A8A] transition-colors hover:bg-[#EEF2FF]"
                                >
                                  <Pencil className="h-3 w-3" />
                                  Edit
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => handleDelete(row.record.ts)}
                                aria-label={`Hapus laporan ${row.outlet} ${row.date}`}
                                title="Hapus"
                                className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-white px-2 py-1 text-[10px] font-bold text-rose-600 transition-colors hover:bg-rose-50"
                              >
                                <Trash2 className="h-3 w-3" />
                                Hapus
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
                <tfoot className="font-mono tabular-nums text-white">
                  <tr className="bg-[#1E2A8A] font-extrabold">
                    <td className="px-2 py-2.5 text-left font-sans whitespace-nowrap">
                      TOTAL ({period.toUpperCase()})
                    </td>
                    <td className="px-2 py-2.5" />
                    <td className="px-2 py-2.5">
                      {dailyReportSummary.totals.lc.toLocaleString('id-ID')}
                    </td>
                    <td className="px-2 py-2.5">
                      {dailyReportSummary.totals.lr.toLocaleString('id-ID')}
                    </td>
                    <td className="px-2 py-2.5">
                      {dailyReportSummary.mLac.toLocaleString('id-ID')}
                    </td>
                    <td className="px-2 py-2.5">
                      {dailyReportSummary.totals.ld.toLocaleString('id-ID')}
                    </td>
                    <td className="px-2 py-2.5">
                      {dailyReportSummary.totals.dc.toLocaleString('id-ID')}
                    </td>
                    <td className="px-2 py-2.5">
                      {dailyReportSummary.totals.dr.toLocaleString('id-ID')}
                    </td>
                    <td className="px-2 py-2.5">
                      {dailyReportSummary.mDac.toLocaleString('id-ID')}
                    </td>
                    <td className="px-2 py-2.5">
                      {dailyReportSummary.totals.dd.toLocaleString('id-ID')}
                    </td>
                    <td className="px-2 py-2.5">
                      {dailyReportSummary.totals.tc.toLocaleString('id-ID')}
                    </td>
                    <td className="px-2 py-2.5">
                      {dailyReportSummary.totals.tr.toLocaleString('id-ID')}
                    </td>
                    <td className="px-2 py-2.5">
                      {dailyReportSummary.mTac.toLocaleString('id-ID')}
                    </td>
                    <td className="px-2 py-2.5">
                      {dailyReportSummary.totals.td.toLocaleString('id-ID')}
                    </td>
                    <td className="px-2 py-2.5" />
                  </tr>
                </tfoot>
              </table>

              {weeklyRevenueImage && (
                <div id="revenueLikeImage" className="mt-4 space-y-3.5">
                  {weeklyRevenueImage.map((week) => (
                    <div
                      key={`rev-week-${week.wNum}`}
                      className="rounded-[18px] bg-[#1E2A8A] p-3.5 text-white"
                    >
                      <div className="flex flex-wrap items-center gap-2.5">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#FBBF24] text-xs font-black text-[#1E2A8A]">
                          W{week.wNum}
                        </span>
                        <div className="min-w-0 flex-1">
                          <b className="block text-xs font-extrabold tracking-wide uppercase sm:text-[13px]">
                            DATA HARIAN WEEKDAY &amp; WEEKEND — WEEK {week.wNum} (TGL{' '}
                            {week.start} - {week.endClamped})
                          </b>
                          <div className="text-[11px] text-[#C7D2FE]">
                            Rincian performa per tanggal Senin-Jumat (Weekday) vs
                            Sabtu-Minggu (Weekend)
                          </div>
                        </div>
                        <span className="rounded-full bg-[#2E3FC2] px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap">
                          {week.weekdayRows.length} Hari Weekday
                        </span>
                        <span className="rounded-full bg-[#F59E0B] px-2.5 py-1 text-[11px] font-extrabold text-[#1E2A8A] whitespace-nowrap">
                          {week.weekendRows.length} Hari Weekend
                        </span>
                      </div>

                      <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-2">
                        {/* WEEKDAY CARD */}
                        <div className="overflow-hidden rounded-[14px] bg-[#16206B]">
                          <div className="flex flex-wrap items-center justify-between gap-2 bg-[#1E2A8A] px-3 py-2.5 text-[11px] font-extrabold">
                            <span>
                              📅 WEEKDAY (SENIN, SELASA, RABU, KAMIS, JUMAT)
                            </span>
                            <span className="font-mono text-[#C7D2FE] tabular-nums">
                              Rata2 Rp {week.avgWd.toLocaleString('id-ID')}/hari
                            </span>
                          </div>
                          <div className="overflow-x-auto">
                            <table className="w-full min-w-[560px] border-collapse text-right font-mono text-[11px] tabular-nums">
                              <thead>
                                <tr className="text-[10px] font-bold text-[#C7D2FE]">
                                  <th className="px-2 py-2 text-left">TGL</th>
                                  <th className="px-2 py-2 text-left">HARI</th>
                                  <th className="px-2 py-2">TARGET (RP)</th>
                                  <th className="px-2 py-2">LUNCH (RP)</th>
                                  <th className="px-2 py-2">DINNER (RP)</th>
                                  <th className="px-2 py-2">TOTAL (RP)</th>
                                  <th className="px-2 py-2">ACH</th>
                                  <th className="px-2 py-2">SELISIH</th>
                                </tr>
                              </thead>
                              <tbody>
                                {week.weekdayRows.length === 0 ? (
                                  <tr className="border-t border-white/10">
                                    <td
                                      colSpan={8}
                                      className="px-2 py-3 text-center text-white/60"
                                    >
                                      -
                                    </td>
                                  </tr>
                                ) : (
                                  week.weekdayRows.map((row) => (
                                    <tr
                                      key={`wd-${week.wNum}-${row.day}`}
                                      className="border-t border-white/10 text-white"
                                    >
                                      <td className="px-2 py-2 text-left font-bold">
                                        {row.dayLabel}
                                      </td>
                                      <td className="px-2 py-2 text-left">
                                        <span className="inline-block rounded-full bg-[#FBBF24] px-2 py-0.5 font-sans text-[10px] font-extrabold text-[#1E2A8A]">
                                          {row.dayName}
                                        </span>
                                      </td>
                                      <td className="px-2 py-2 whitespace-nowrap">
                                        Rp {row.target.toLocaleString('id-ID')}
                                      </td>
                                      <td className="px-2 py-2 whitespace-nowrap">
                                        Rp {row.lunch.toLocaleString('id-ID')}
                                      </td>
                                      <td className="px-2 py-2 whitespace-nowrap">
                                        Rp {row.dinner.toLocaleString('id-ID')}
                                      </td>
                                      <td className="px-2 py-2 font-extrabold text-[#FBBF24] whitespace-nowrap">
                                        Rp {row.total.toLocaleString('id-ID')}
                                      </td>
                                      <td className="px-2 py-2 whitespace-nowrap">
                                        {row.ach}
                                      </td>
                                      <td
                                        className={`px-2 py-2 font-bold whitespace-nowrap ${
                                          row.selisih >= 0
                                            ? 'text-[#4ADE80]'
                                            : 'text-[#F87171]'
                                        }`}
                                      >
                                        {row.selisih >= 0 ? '+' : '-'}Rp{' '}
                                        {Math.abs(row.selisih).toLocaleString('id-ID')}
                                      </td>
                                    </tr>
                                  ))
                                )}
                              </tbody>
                              <tfoot>
                                <tr className="bg-[#0F1650] font-extrabold text-[#FBBF24]">
                                  <td colSpan={8} className="px-2.5 py-2.5 text-left font-sans">
                                    TOTAL WEEKDAY ({week.weekdayRows.length} HARI) &nbsp;
                                    Total: Rp {week.totWd.toLocaleString('id-ID')} &nbsp;
                                    Rata2: Rp {week.avgWd.toLocaleString('id-ID')}/hari
                                  </td>
                                </tr>
                              </tfoot>
                            </table>
                          </div>
                        </div>

                        {/* WEEKEND CARD */}
                        <div className="overflow-hidden rounded-[14px] bg-[#2A1E5A]">
                          <div className="flex flex-wrap items-center justify-between gap-2 bg-[#3B2A6B] px-3 py-2.5 text-[11px] font-extrabold">
                            <span>🌙 WEEKEND (SABTU, MINGGU)</span>
                            <span className="font-mono text-[#C7D2FE] tabular-nums">
                              Rata2 Rp {week.avgWe.toLocaleString('id-ID')}/hari
                            </span>
                          </div>
                          <div className="overflow-x-auto">
                            <table className="w-full min-w-[560px] border-collapse text-right font-mono text-[11px] tabular-nums">
                              <thead>
                                <tr className="text-[10px] font-bold text-[#C7D2FE]">
                                  <th className="px-2 py-2 text-left">TGL</th>
                                  <th className="px-2 py-2 text-left">HARI</th>
                                  <th className="px-2 py-2">TARGET (RP)</th>
                                  <th className="px-2 py-2">LUNCH (RP)</th>
                                  <th className="px-2 py-2">DINNER (RP)</th>
                                  <th className="px-2 py-2">TOTAL (RP)</th>
                                  <th className="px-2 py-2">ACH</th>
                                  <th className="px-2 py-2">SELISIH</th>
                                </tr>
                              </thead>
                              <tbody>
                                {week.weekendRows.length === 0 ? (
                                  <tr className="border-t border-white/10">
                                    <td
                                      colSpan={8}
                                      className="px-2 py-3 text-center text-white/60"
                                    >
                                      -
                                    </td>
                                  </tr>
                                ) : (
                                  week.weekendRows.map((row) => (
                                    <tr
                                      key={`we-${week.wNum}-${row.day}`}
                                      className="border-t border-white/10 text-white"
                                    >
                                      <td className="px-2 py-2 text-left font-bold">
                                        {row.dayLabel}
                                      </td>
                                      <td className="px-2 py-2 text-left">
                                        <span className="inline-block rounded-full bg-[#FBBF24] px-2 py-0.5 font-sans text-[10px] font-extrabold text-[#1E2A8A]">
                                          {row.dayName}
                                        </span>
                                      </td>
                                      <td className="px-2 py-2 whitespace-nowrap">
                                        Rp {row.target.toLocaleString('id-ID')}
                                      </td>
                                      <td className="px-2 py-2 whitespace-nowrap">
                                        Rp {row.lunch.toLocaleString('id-ID')}
                                      </td>
                                      <td className="px-2 py-2 whitespace-nowrap">
                                        Rp {row.dinner.toLocaleString('id-ID')}
                                      </td>
                                      <td className="px-2 py-2 font-extrabold text-[#FBBF24] whitespace-nowrap">
                                        Rp {row.total.toLocaleString('id-ID')}
                                      </td>
                                      <td className="px-2 py-2 whitespace-nowrap">
                                        {row.ach}
                                      </td>
                                      <td
                                        className={`px-2 py-2 font-bold whitespace-nowrap ${
                                          row.selisih >= 0
                                            ? 'text-[#4ADE80]'
                                            : 'text-[#F87171]'
                                        }`}
                                      >
                                        {row.selisih >= 0 ? '+' : '-'}Rp{' '}
                                        {Math.abs(row.selisih).toLocaleString('id-ID')}
                                      </td>
                                    </tr>
                                  ))
                                )}
                              </tbody>
                              <tfoot>
                                <tr className="bg-[#241A4A] font-extrabold text-[#FBBF24]">
                                  <td colSpan={8} className="px-2.5 py-2.5 text-left font-sans">
                                    TOTAL WEEKEND ({week.weekendRows.length} HARI) &nbsp;
                                    Total: Rp {week.totWe.toLocaleString('id-ID')} &nbsp;
                                    Rata2: Rp {week.avgWe.toLocaleString('id-ID')}/hari
                                  </td>
                                </tr>
                              </tfoot>
                            </table>
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {revenueExtraData && (
                <div
                  id="revenueExtra"
                  className="mt-4 rounded-[18px] border border-slate-200/80 bg-white p-3.5 text-left sm:p-4"
                >
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                    <span className="text-xs font-extrabold tracking-wide text-[#1E2A8A] uppercase">
                      Kontribusi, Rata-Rata &amp; Forecast Revenue
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {(
                        [
                          { id: 'all', label: 'Semua' },
                          { id: 'kontribusi', label: 'Kontribusi' },
                          { id: 'ratarata', label: 'Rata-Rata' },
                          { id: 'forecast', label: 'Forecast' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setRevenueExtraTab(opt.id)}
                          className={`rounded-lg px-3 py-1.5 text-[11px] font-bold transition-colors ${
                            revenueExtraTab === opt.id
                              ? 'bg-[#1E2A8A] text-white'
                              : 'bg-[#EEF2FF] text-[#1E2A8A] hover:bg-[#E0E7FF]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {(revenueExtraTab === 'all' || revenueExtraTab === 'kontribusi') && (
                    <div>
                      <h4 className="mb-2.5 text-xs font-extrabold tracking-wide text-[#1E2A8A] uppercase">
                        📊 TABEL LAPORAN KONTRIBUSI LUNCH &amp; DINNER
                      </h4>
                      <div className="overflow-x-auto">
                        <table className="w-full min-w-[560px] border-collapse text-right text-xs">
                          <thead>
                            <tr className="bg-[#1E2A8A] text-[10px] font-bold tracking-wider text-white">
                              <th className="px-2.5 py-2.5 text-left">PERIODE</th>
                              <th className="px-2.5 py-2.5">LUNCH</th>
                              <th className="px-2.5 py-2.5">KONTRIBUSI</th>
                              <th className="px-2.5 py-2.5">DINNER</th>
                              <th className="px-2.5 py-2.5">KONTRIBUSI</th>
                              <th className="px-2.5 py-2.5">TOTAL</th>
                            </tr>
                          </thead>
                          <tbody className="font-mono tabular-nums text-slate-900">
                            <tr className="border-b border-slate-100 bg-white">
                              <td className="px-2.5 py-2.5 text-left font-sans font-bold text-[#1E2A8A] whitespace-nowrap">
                                MTD - {revenueExtraData.monthLong} {revenueExtraData.year}
                              </td>
                              <td className="px-2.5 py-2.5">
                                {formatRupiah(revenueExtraData.lunch)}
                              </td>
                              <td className="px-2.5 py-2.5">
                                {revenueExtraData.total > 0
                                  ? `${((revenueExtraData.lunch / revenueExtraData.total) * 100).toFixed(1)}%`
                                  : '0%'}
                              </td>
                              <td className="px-2.5 py-2.5">
                                {formatRupiah(revenueExtraData.dinner)}
                              </td>
                              <td className="px-2.5 py-2.5">
                                {revenueExtraData.total > 0
                                  ? `${((revenueExtraData.dinner / revenueExtraData.total) * 100).toFixed(1)}%`
                                  : '0%'}
                              </td>
                              <td className="px-2.5 py-2.5 font-extrabold text-[#1E2A8A]">
                                {formatRupiah(revenueExtraData.total)}
                              </td>
                            </tr>
                            <tr className="border-b border-slate-100 bg-[#F4F5F9]">
                              <td className="px-2.5 py-2.5 text-left font-sans font-bold text-[#1E2A8A] whitespace-nowrap">
                                TODAY - {revenueExtraData.todayDay} {revenueExtraData.monthShort}
                              </td>
                              <td className="px-2.5 py-2.5">
                                {formatRupiah(revenueExtraData.todayLunch)}
                              </td>
                              <td className="px-2.5 py-2.5">
                                {revenueExtraData.todayTotal > 0
                                  ? `${((revenueExtraData.todayLunch / revenueExtraData.todayTotal) * 100).toFixed(1)}%`
                                  : '0%'}
                              </td>
                              <td className="px-2.5 py-2.5">
                                {formatRupiah(revenueExtraData.todayDinner)}
                              </td>
                              <td className="px-2.5 py-2.5">
                                {revenueExtraData.todayTotal > 0
                                  ? `${((revenueExtraData.todayDinner / revenueExtraData.todayTotal) * 100).toFixed(1)}%`
                                  : '0%'}
                              </td>
                              <td className="px-2.5 py-2.5 font-extrabold text-[#1E2A8A]">
                                {formatRupiah(revenueExtraData.todayTotal)}
                              </td>
                            </tr>
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  {(revenueExtraTab === 'all' || revenueExtraTab === 'ratarata') && (
                    <div className={revenueExtraTab === 'all' ? 'mt-4' : ''}>
                      <h4 className="mb-2.5 text-xs font-extrabold tracking-wide text-[#1E2A8A] uppercase">
                        📈 TABEL RATA-RATA REVENUE LUNCH &amp; DINNER
                      </h4>
                      <div className="overflow-x-auto">
                        <table className="w-full min-w-[560px] border-collapse text-right text-xs">
                          <thead>
                            <tr className="bg-[#1E2A8A] text-[10px] font-bold tracking-wider text-white">
                              <th className="px-2.5 py-2.5 text-left">PERIODE</th>
                              <th className="px-2.5 py-2.5">RATA-RATA LUNCH / HARI</th>
                              <th className="px-2.5 py-2.5">RATA-RATA DINNER / HARI</th>
                              <th className="px-2.5 py-2.5">RATA-RATA TOTAL / HARI</th>
                              <th className="px-2.5 py-2.5">JML HARI TERISI</th>
                            </tr>
                          </thead>
                          <tbody className="font-mono tabular-nums text-slate-900">
                            <tr className="border-b border-slate-100 bg-white">
                              <td className="px-2.5 py-2.5 text-left font-sans font-bold text-[#1E2A8A]">
                                MTD
                              </td>
                              <td className="px-2.5 py-2.5">
                                {formatRupiah(revenueExtraData.avgLunch)}
                              </td>
                              <td className="px-2.5 py-2.5">
                                {formatRupiah(revenueExtraData.avgDinner)}
                              </td>
                              <td className="px-2.5 py-2.5 font-extrabold text-[#1E2A8A]">
                                {formatRupiah(revenueExtraData.avgTotal)}
                              </td>
                              <td className="px-2.5 py-2.5 font-sans">
                                {revenueExtraData.filledCount} hari
                              </td>
                            </tr>
                            <tr className="border-b border-slate-100 bg-[#F4F5F9]">
                              <td className="px-2.5 py-2.5 text-left font-sans font-bold text-[#1E2A8A]">
                                WEEKDAY
                              </td>
                              <td colSpan={2} className="px-2.5 py-2.5 text-center text-slate-400">
                                -
                              </td>
                              <td className="px-2.5 py-2.5 font-extrabold text-[#1E2A8A]">
                                {formatRupiah(revenueExtraData.avgWeekday)}
                              </td>
                              <td className="px-2.5 py-2.5 font-sans">
                                {revenueExtraData.weekdayCount} hari
                              </td>
                            </tr>
                            <tr className="border-b border-slate-100 bg-white">
                              <td className="px-2.5 py-2.5 text-left font-sans font-bold text-[#1E2A8A]">
                                WEEKEND
                              </td>
                              <td colSpan={2} className="px-2.5 py-2.5 text-center text-slate-400">
                                -
                              </td>
                              <td className="px-2.5 py-2.5 font-extrabold text-[#1E2A8A]">
                                {formatRupiah(revenueExtraData.avgWeekend)}
                              </td>
                              <td className="px-2.5 py-2.5 font-sans">
                                {revenueExtraData.weekendCount} hari
                              </td>
                            </tr>
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  {(revenueExtraTab === 'all' || revenueExtraTab === 'forecast') && (
                    <div className={revenueExtraTab === 'all' ? 'mt-4' : ''}>
                      <h4 className="mb-2 text-xs font-extrabold tracking-wide text-[#1E2A8A] uppercase">
                        🔮 FORECAST REVENUE
                      </h4>
                      <div className="divide-y divide-dashed divide-slate-200 text-xs sm:text-sm">
                        <div className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                          <span className="text-slate-600">Actual Revenue</span>
                          <span className="font-mono font-extrabold text-slate-900 tabular-nums">
                            {formatRupiah(revenueExtraData.total)}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                          <span className="text-slate-600">
                            Forecast Sisa {revenueExtraData.sisaHari} Hari
                          </span>
                          <span className="font-bold text-slate-900 tabular-nums">
                            {revenueExtraData.sisaHari} Hari (sisa{' '}
                            {revenueExtraData.weekdaySisa} Weekday +{' '}
                            {revenueExtraData.weekendSisa} Weekend)
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                          <span className="text-slate-600">
                            Weekday (sisa hari x rata-rata Revenue)
                          </span>
                          <span className="font-mono font-bold text-slate-900 tabular-nums">
                            {revenueExtraData.weekdaySisa} x{' '}
                            {formatRupiah(revenueExtraData.avgWeekday)} ={' '}
                            {formatRupiah(revenueExtraData.forecastWeekday)}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                          <span className="text-slate-600">
                            Weekend (sisa hari x rata-rata Revenue)
                          </span>
                          <span className="font-mono font-bold text-slate-900 tabular-nums">
                            {revenueExtraData.weekendSisa} x{' '}
                            {formatRupiah(revenueExtraData.avgWeekend)} ={' '}
                            {formatRupiah(revenueExtraData.forecastWeekend)}
                          </span>
                        </div>
                      </div>
                      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#EEF2FF] px-3.5 py-3">
                        <span className="text-xs font-extrabold text-[#1E2A8A] sm:text-sm">
                          Projected Forecast Revenue (Fullday)
                        </span>
                        <span className="font-mono text-sm font-black text-[#1E2A8A] tabular-nums sm:text-base">
                          {formatRupiah(revenueExtraData.projected)}
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {dailyReportDetail && (
              <div
                id="reportDailyRevenueDetail"
                className="rounded-[18px] border border-slate-200/80 bg-white p-4 shadow-xs sm:p-5"
              >
                <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                  <h3 className="flex items-center gap-2 text-base font-extrabold text-[#1E2A8A]">
                    <BarChart3 className="h-4 w-4 text-[#3B5BDB]" />
                    <span>Ringkasan Revenue</span>
                  </h3>
                  <span className="font-mono text-xs text-slate-400 tabular-nums">
                    {dailyReportDetail.targetDate} · {outletFilter || 'Semua Outlet'}
                  </span>
                </div>
                <p className="mb-2 text-xs text-slate-500">
                  Today &amp; Month To Date
                </p>

                <div>
                  <div className="flex items-center justify-between gap-4 border-b border-dashed border-slate-200 py-3 text-[15px] text-slate-600">
                    <span>Today Revenue</span>
                    <span className="font-mono font-extrabold text-[#16A34A] tabular-nums">
                      Rp {dailyReportDetail.totalRev.toLocaleString('id-ID')}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-4 border-b border-dashed border-slate-200 py-3 text-[15px] text-slate-600">
                    <span>MTD Revenue</span>
                    <span className="font-mono font-extrabold text-[#1E2A8A] tabular-nums">
                      Rp {dailyReportDetail.mtdRev.toLocaleString('id-ID')}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-4 border-b border-dashed border-slate-200 py-3 text-[15px] text-slate-600">
                    <span>Today Cover</span>
                    <span className="font-mono font-extrabold text-slate-900 tabular-nums">
                      {dailyReportDetail.totalCover.toLocaleString('id-ID')} Pax
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-4 border-b border-dashed border-slate-200 py-3 text-[15px] text-slate-600">
                    <span>MTD Cover</span>
                    <span className="font-mono font-extrabold text-slate-900 tabular-nums">
                      {dailyReportDetail.mtdCover.toLocaleString('id-ID')} Pax
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-4 border-b border-dashed border-slate-200 py-3 text-[15px] text-slate-600">
                    <span>Average Check</span>
                    <span className="font-mono font-extrabold text-slate-900 tabular-nums">
                      Rp {dailyReportDetail.avgCheck.toLocaleString('id-ID')}
                    </span>
                  </div>
                </div>

                <div className="pt-4 pb-1.5 text-base font-extrabold text-slate-900">
                  Discount
                </div>

                <div>
                  <div className="flex items-center justify-between gap-4 border-b border-dashed border-slate-200 py-2.5 text-sm text-slate-600">
                    <span className="flex items-center gap-2">
                      <User className="h-3.5 w-3.5 text-[#3B5BDB]" />
                      Ceo
                    </span>
                    <span className="font-mono font-bold text-[#DC2626] tabular-nums">
                      Rp {dailyReportDetail.discCeo.toLocaleString('id-ID')}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-4 border-b border-dashed border-slate-200 py-2.5 text-sm text-slate-600">
                    <span className="flex items-center gap-2">
                      <Users className="h-3.5 w-3.5 text-[#3B5BDB]" />
                      Investor
                    </span>
                    <span className="font-mono font-bold text-[#DC2626] tabular-nums">
                      Rp {dailyReportDetail.discInvestor.toLocaleString('id-ID')}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-4 border-b border-dashed border-slate-200 py-2.5 text-sm text-slate-600">
                    <span className="flex items-center gap-2">
                      <Landmark className="h-3.5 w-3.5 text-[#3B5BDB]" />
                      Bank Mega
                    </span>
                    <span className="font-mono font-bold text-[#DC2626] tabular-nums">
                      Rp {dailyReportDetail.discMega.toLocaleString('id-ID')}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-4 border-b border-dashed border-slate-200 py-2.5 text-sm text-slate-600">
                    <span className="flex items-center gap-2">
                      <Landmark className="h-3.5 w-3.5 text-[#3B5BDB]" />
                      DBS
                    </span>
                    <span className="font-mono font-bold text-[#DC2626] tabular-nums">
                      Rp {dailyReportDetail.discDBS.toLocaleString('id-ID')}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-4 border-b border-dashed border-slate-200 py-2.5 text-sm text-slate-600">
                    <span className="flex items-center gap-2">
                      <Gem className="h-3.5 w-3.5 text-[#6C3BFF]" />
                      Membership
                    </span>
                    <span className="font-mono font-bold text-[#DC2626] tabular-nums">
                      Rp {dailyReportDetail.discMember.toLocaleString('id-ID')}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-4 border-b border-dashed border-slate-200 py-2.5 text-sm text-slate-600">
                    <span className="flex items-center gap-2">
                      <Smile className="h-3.5 w-3.5 text-emerald-600" />
                      Satisfaction
                    </span>
                    <span className="font-mono font-bold text-[#DC2626] tabular-nums">
                      Rp {dailyReportDetail.discSatisfaction.toLocaleString('id-ID')}
                    </span>
                  </div>
                  {dailyReportDetail.backupItems.length > 0 &&
                    dailyReportDetail.backupItems.map((bItem, bIdx) => (
                      <div
                        key={`backup-summary-${bIdx}-${bItem.name}`}
                        className="flex items-center justify-between gap-4 border-b border-dashed border-slate-200 py-2.5 text-sm text-slate-600"
                      >
                        <span className="flex items-center gap-2">
                          <Tag className="h-3.5 w-3.5 text-[#6C3BFF]" />
                          {bItem.name}
                        </span>
                        <span className="font-mono font-bold text-[#DC2626] tabular-nums">
                          Rp {bItem.amount.toLocaleString('id-ID')}
                        </span>
                      </div>
                    ))}
                  <div className="flex items-center justify-between gap-4 border-b border-dashed border-slate-200 py-2.5 text-sm font-extrabold text-[#1E2A8A]">
                    <span>Total Discount</span>
                    <span className="font-mono font-extrabold text-[#DC2626] tabular-nums">
                      Rp {dailyReportDetail.totalDisc.toLocaleString('id-ID')}
                    </span>
                  </div>
                </div>

                <div className="pt-4 pb-1.5 text-base font-extrabold text-slate-900">
                  Online &amp; Take Away
                </div>

                <div>
                  <div className="flex items-center justify-between gap-4 border-b border-dashed border-slate-200 py-2.5 text-sm text-slate-600">
                    <span className="flex items-center gap-2">
                      <Bike className="h-3.5 w-3.5 text-[#16A34A]" />
                      Grab Food
                    </span>
                    <span className="font-mono font-bold text-slate-900 tabular-nums">
                      Rp {dailyReportDetail.grab.toLocaleString('id-ID')}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-4 border-b border-dashed border-slate-200 py-2.5 text-sm text-slate-600">
                    <span className="flex items-center gap-2">
                      <Bike className="h-3.5 w-3.5 text-[#EA580C]" />
                      Go Food
                    </span>
                    <span className="font-mono font-bold text-slate-900 tabular-nums">
                      Rp {dailyReportDetail.gofood.toLocaleString('id-ID')}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-4 py-2.5 pb-1 text-sm text-slate-600">
                    <span className="flex items-center gap-2">
                      <ShoppingBag className="h-3.5 w-3.5 text-[#3B5BDB]" />
                      Take Away
                    </span>
                    <span className="font-mono font-bold text-slate-900 tabular-nums">
                      Rp {dailyReportDetail.takeaway.toLocaleString('id-ID')}
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {isManPower && (
          <div className="mb-5">
            <ManpowerTableSection outlet={outletFilter || defaultOutlet} />
          </div>
        )}

        {isOvertime && (
          <div className="mb-5">
            <WeeklyOvertimeSection outlet={outletFilter || defaultOutlet} />
          </div>
        )}

        {!isPattyCash &&
          !isSpecialMenu &&
          !isDailyRevenue &&
          !isGsi &&
          !isGoogleReview &&
          !isManPower &&
          !isOvertime &&
          (menu.fields?.length ?? 0) > 0 && (
            <div className="mb-5 space-y-4">
              {weeklySummaryData && (
                <ReportPeriodTable
                  title={`REKAP MINGGUAN ${menu.label} (WEEK 1 – WEEK 4)`}
                  headers={[
                    { label: 'MINGGU', align: 'left' },
                    { label: 'JUMLAH DATA', align: 'center' },
                    { label: 'TOTAL NOMINAL' },
                  ]}
                  rows={weeklySummaryData.map((wk) => ({
                    key: `gen-wk-${wk.weekNum}`,
                    cells: [
                      `${wk.label} (${wk.rangeLabel})`,
                      wk.count,
                      wk.nominal > 0 ? formatRupiah(wk.nominal) : '-',
                    ],
                  }))}
                  footer={[
                    'TOTAL MINGGUAN',
                    weeklySummaryData.reduce((s, w) => s + w.count, 0),
                    formatRupiah(weeklySummaryData.reduce((s, w) => s + w.nominal, 0)),
                  ]}
                />
              )}

              {yearlySummaryData && (
                <ReportPeriodTable
                  title={`REKAP TAHUNAN ${menu.label} (JANUARI – DESEMBER ${now.getFullYear()})`}
                  headers={[
                    { label: 'BULAN', align: 'left' },
                    { label: 'JUMLAH DATA', align: 'center' },
                    { label: 'TOTAL NOMINAL' },
                  ]}
                  rows={yearlySummaryData.map((mo) => ({
                    key: `gen-yr-${mo.monthName}`,
                    cells: [
                      mo.monthName,
                      mo.count,
                      mo.nominal > 0 ? formatRupiah(mo.nominal) : '-',
                    ],
                  }))}
                  footer={[
                    `TOTAL ${now.getFullYear()}`,
                    yearlySummaryData.reduce((s, m) => s + m.count, 0),
                    formatRupiah(yearlySummaryData.reduce((s, m) => s + m.nominal, 0)),
                  ]}
                />
              )}

              <ReportPeriodTable
                title={`REKAP ${menu.label}`}
                headers={[
                  { label: 'TANGGAL', align: 'left' },
                  { label: 'OUTLET', align: 'left' },
                  { label: 'DIINPUT OLEH', align: 'left' },
                  ...(menu.fields ?? []).map((f) => ({
                    label: f.label.toUpperCase(),
                    align: (f.inputMode === 'numeric' || f.inputMode === 'decimal'
                      ? 'right'
                      : 'left') as 'left' | 'right',
                  })),
                ]}
                rows={
                  filteredRecords.length === 0
                    ? [
                        {
                          key: `empty-${menu.id}`,
                          highlightFirst: false,
                          cells: [
                            '-',
                            '-',
                            '-',
                            ...(menu.fields ?? []).map(() => '-'),
                          ],
                        },
                      ]
                    : filteredRecords.map((item) => ({
                        key: `tbl-${item.menu}-${item.ts}`,
                        cells: [
                          item.date || '-',
                          item.outlet || '-',
                          item.submittedByName?.trim() || '-',
                          ...(menu.fields ?? []).map((f, idx) => {
                            const raw = item.vals?.[idx]?.trim();
                            if (!raw) return '-';
                            if (f.inputMode === 'numeric') {
                              const n = parseNumericInput(raw);
                              return n > 0 || raw === '0'
                                ? n.toLocaleString('id-ID')
                                : raw;
                            }
                            return raw;
                          }),
                        ],
                      }))
                }
                footer={[
                  'TOTAL',
                  `${filteredRecords.length} data`,
                  '-',
                  ...(menu.fields ?? []).map((f, idx) => {
                    if (
                      f.inputMode === 'numeric' &&
                      /nominal|biaya|target|actual/i.test(f.label)
                    ) {
                      const total = filteredRecords.reduce(
                        (sum, item) => sum + parseNumericInput(item.vals?.[idx]),
                        0,
                      );
                      return formatRupiah(total);
                    }
                    return '-';
                  }),
                ]}
              />
            </div>
          )}

        {isPattyCash ? (
          <div className="space-y-4">
            <PettyCashDailyTableBox
              allRecords={allRecordsForPeriod}
              outletFilter={outletFilter}
              period={period}
              dateFilter={dateFilter}
              dateRange={dateRange}
              now={now}
            />

            {yearlySummaryData && (
              <ReportPeriodTable
                title={`REKAP TAHUNAN PATTY CASH (JANUARI – DESEMBER ${now.getFullYear()})`}
                headers={[
                  { label: 'BULAN', align: 'left' },
                  { label: 'JUMLAH ITEM', align: 'center' },
                  { label: 'TOTAL PENGELUARAN' },
                ]}
                rows={yearlySummaryData.map((mo) => ({
                  key: `pc-yr-${mo.monthName}`,
                  cells: [
                    mo.monthName,
                    mo.count,
                    formatRupiah(mo.nominal),
                  ],
                }))}
                footer={[
                  `TOTAL ${now.getFullYear()}`,
                  yearlySummaryData.reduce((s, m) => s + m.count, 0),
                  formatRupiah(yearlySummaryData.reduce((s, m) => s + m.nominal, 0)),
                ]}
              />
            )}

            <ReportPeriodTable
              title="PATTY CASH PER OUTLET"
              headers={[
                { label: 'OUTLET', align: 'left' },
                { label: 'EXPENSES TODAY' },
                { label: 'EXPENSES PERIODE' },
                { label: 'SISA BUDGET' },
                { label: 'PATTY CASH' },
              ]}
              rows={periodData.cards.map((r) => ({
                key: `pc-out-${r.name}`,
                cells: [
                  r.name,
                  formatRupiah(r.pattyTodayExp),
                  formatRupiah(r.pattyMtdExp),
                  formatRupiah(r.pattyRemaining),
                  formatRupiah(r.pattyCash),
                ],
              }))}
              footer={[
                'TOTAL',
                formatRupiah(periodData.totals.totalPattyTodayExp),
                formatRupiah(periodData.totals.totalPattyMtdExp),
                formatRupiah(periodData.totals.totalPattyRemaining),
                formatRupiah(periodData.totals.totalPattyCash),
              ]}
            />

            {/* Grand Total Patty Cash Card */}
            <div className="rounded-2xl bg-[#1E2A8A] p-5 text-white shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-extrabold sm:text-base">
                  Total Patty Cash Expenses
                </h2>
                <span className="font-mono text-lg font-black tabular-nums sm:text-xl">
                  {formatRupiah(pattyGrandTotal)}
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-300 tabular-nums">
                Dari {filteredRecords.length} item ·{' '}
                {outletFilter || defaultOutlet || 'Semua Outlet'}
              </p>
            </div>

            {/* 6 Category Breakdown Cards */}
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {PC_CATS.map((cat) => {
                const items = filteredRecords.filter(
                  (d) => (d.vals?.[0] ?? '') === cat,
                );
                const catTotal = items.reduce(
                  (sum, d) => sum + parseNumericInput(d.vals?.[2]),
                  0,
                );

                return (
                  <article
                    key={cat}
                    className="rounded-xl border border-slate-200/80 bg-[#F4F5F9]/50 p-4"
                  >
                    <div className="flex items-start justify-between gap-2 border-b border-slate-200/70 pb-2.5">
                      <div>
                        <h3 className="text-sm font-extrabold text-slate-900">
                          {cat}
                        </h3>
                        <p className="mt-0.5 text-[11px] font-medium text-slate-500 tabular-nums">
                          {items.length} item
                        </p>
                      </div>
                      <span className="font-mono text-sm font-extrabold text-[#1E2A8A] tabular-nums whitespace-nowrap">
                        {formatRupiah(catTotal)}
                      </span>
                    </div>

                    {items.length === 0 ? (
                      <p className="mt-3 text-xs text-slate-400">
                        Belum ada belanja {cat}.
                      </p>
                    ) : (
                      <div className="mt-2 divide-y divide-dashed divide-slate-200/80">
                        {items.map((item) => (
                          <div
                            key={`${item.menu}-${item.ts}`}
                            className="flex items-center justify-between gap-3 py-2 text-xs"
                          >
                            <div className="min-w-0 flex-1">
                              <p className="truncate font-semibold text-slate-800">
                                {item.vals?.[1]?.trim() || '-'}
                              </p>
                              <p className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                                {item.date} · {item.outlet} · Oleh:{' '}
                                <span className="font-semibold text-slate-700">
                                  {item.submittedByName?.trim() || '-'}
                                </span>
                              </p>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              <span className="font-mono font-bold text-slate-900 tabular-nums">
                                {formatRupiah(parseNumericInput(item.vals?.[2]))}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleDelete(item.ts)}
                                aria-label={`Hapus item ${item.vals?.[1] || cat}`}
                                className="rounded-md p-1 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          </div>
        ) : isManPower || isOvertime ? null : filteredRecords.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 bg-[#F4F5F9]/60 p-8 text-center">
            <p className="text-sm font-bold text-slate-800">
              {records.length === 0
                ? `Belum ada laporan ${menu.label}`
                : 'Tidak ada laporan untuk filter tersebut'}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {records.length === 0
                ? 'Kirim data melalui form Input agar tampil di daftar laporan ini.'
                : 'Coba pilih outlet atau tanggal lain.'}
            </p>
            <button
              type="button"
              onClick={
                records.length === 0
                  ? onOpenInput
                  : () => {
                      setOutletFilter('');
                      setDateFilter('');
                      setDateRange(null);
                      setReportDateFilter(null);
                    }
              }
              className="mt-4 inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#6C3BFF] px-4 py-2 text-xs font-bold text-white hover:bg-[#5B2BE8]"
            >
              {records.length === 0 ? 'Buka Form Input' : 'Reset Filter'}
            </button>
          </div>
        ) : (
          <div className="space-y-4">

            <div className="space-y-3">
            {filteredRecords.map((item) => {
              const submittedTime = new Date(item.ts).toLocaleTimeString('id-ID', {
                hour: '2-digit',
                minute: '2-digit',
              });

              if (isDailyRevenue) {
                return (
                  <article
                    key={`${item.menu}-${item.ts}`}
                    className="flex items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-[#F4F5F9]/50 px-4 py-3"
                  >
                    <div>
                      <h2 className="text-sm font-extrabold text-[#1E2A8A]">
                        {item.outlet}
                      </h2>
                      <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                        {item.date} · Pukul {submittedTime} · Oleh:{' '}
                        <span className="font-semibold text-slate-700">
                          {item.submittedByName?.trim() || '-'}
                        </span>
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      {onEditRecord && (
                        <button
                          type="button"
                          onClick={() => onEditRecord(item)}
                          aria-label={`Edit laporan ${item.outlet} ${item.date}`}
                          className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-indigo-200 bg-white px-2.5 py-1.5 text-xs font-bold text-[#1E2A8A] transition-colors hover:bg-[#EEF2FF] whitespace-nowrap shrink-0"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          Edit
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleDelete(item.ts)}
                        aria-label={`Hapus laporan ${item.outlet} ${item.date}`}
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-500 transition-colors hover:bg-red-50 hover:text-red-600 whitespace-nowrap shrink-0"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Hapus
                      </button>
                    </div>
                  </article>
                );
              }

              return (
                <article
                  key={`${item.menu}-${item.ts}`}
                  className="rounded-xl border border-slate-200/80 bg-[#F4F5F9]/50 p-4"
                >
                  <div className="mb-3 flex items-start justify-between gap-3 border-b border-slate-200/70 pb-2.5">
                    <div>
                      <h2 className="text-sm font-extrabold text-[#1E2A8A]">
                        {item.outlet}
                      </h2>
                      <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                        {item.date} · Pukul {submittedTime} · Oleh:{' '}
                        <span className="font-semibold text-slate-700">
                          {item.submittedByName?.trim() || '-'}
                        </span>
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleDelete(item.ts)}
                      aria-label={`Hapus laporan ${item.outlet} ${item.date}`}
                      className="inline-flex min-h-[36px] items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-500 transition-colors hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Hapus
                    </button>
                  </div>

                  {item.matrix ? (
                    isGoogleReview ? (
                      (() => {
                        const colTotals = [0, 1, 2, 3, 4].map((ci) =>
                          item.matrix!.values.reduce(
                            (sum, row) => sum + (Number(row?.[ci] ?? 0) || 0),
                            0,
                          ),
                        );
                        const totalRev = colTotals.reduce((a, b) => a + b, 0);
                        const pts =
                          colTotals[0] * 5 +
                          colTotals[1] * 4 +
                          colTotals[2] * 3 +
                          colTotals[3] * 2 +
                          colTotals[4] * 1;
                        const avg = totalRev > 0 ? pts / totalRev : 0;
                        return (
                          <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
                            <table className="w-full border-collapse text-xs">
                              <thead>
                                <tr className="bg-[#1E2A8A] font-bold text-white">
                                  <th className="px-2.5 py-2 text-center">5 ★</th>
                                  <th className="px-2.5 py-2 text-center">4 ★</th>
                                  <th className="px-2.5 py-2 text-center">3 ★</th>
                                  <th className="px-2.5 py-2 text-center">2 ★</th>
                                  <th className="px-2.5 py-2 text-center">1 ★</th>
                                  <th className="px-2.5 py-2 text-center">TOTAL</th>
                                  <th className="px-2.5 py-2 text-center">RATING</th>
                                </tr>
                              </thead>
                              <tbody>
                                <tr className="font-mono font-bold text-slate-800 tabular-nums">
                                  {colTotals.map((cnt, ci) => (
                                    <td
                                      key={`gr-star-${item.ts}-${ci}`}
                                      className="border-r border-slate-200 px-2.5 py-2 text-center"
                                    >
                                      {cnt}
                                    </td>
                                  ))}
                                  <td className="border-r border-slate-200 px-2.5 py-2 text-center text-[#1E2A8A]">
                                    {totalRev}
                                  </td>
                                  <td className="px-2.5 py-2 text-center font-extrabold text-[#1E2A8A]">
                                    {totalRev > 0 ? `★ ${avg.toFixed(1)}` : '-'}
                                  </td>
                                </tr>
                              </tbody>
                            </table>
                          </div>
                        );
                      })()
                    ) : (
                      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
                        <table className="w-full border-collapse text-xs">
                          <thead>
                            <tr className="bg-[#F4F5F9] font-bold text-slate-700">
                              <th className="border-b border-r border-slate-200 px-3 py-2 text-left whitespace-nowrap">
                                SUBJECT
                              </th>
                              {item.matrix.cols.map((col) => (
                                <th
                                  key={col}
                                  className="border-b border-r border-slate-200 px-2.5 py-2 text-center last:border-r-0 whitespace-nowrap"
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
                                <td className="border-r border-slate-200 px-3 py-2 text-left font-bold text-slate-800 whitespace-nowrap">
                                  {rowLabel}
                                </td>
                                {item.matrix!.cols.map((colLabel, ci) => (
                                  <td
                                    key={`${rowLabel}-${colLabel}`}
                                    className="border-r border-slate-200 px-2.5 py-2 text-center font-mono text-slate-800 tabular-nums last:border-r-0"
                                  >
                                    {item.matrix!.values[ri]?.[ci] ?? 0}
                                  </td>
                                ))}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )
                  ) : (
                    <dl className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      {(menu.fields ?? []).map((field, idx) => {
                        const val = item.vals?.[idx];
                        return (
                          <div
                            key={`${field.label}-${idx}`}
                            className="rounded-lg border border-slate-200/70 bg-white px-3 py-2"
                          >
                            <dt className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
                              {field.label}
                            </dt>
                            <dd className="mt-0.5 text-sm font-semibold text-slate-900 tabular-nums break-words">
                              {val && val.trim() !== '' ? val : '-'}
                            </dd>
                          </div>
                        );
                      })}
                    </dl>
                  )}
                </article>
              );
            })}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
