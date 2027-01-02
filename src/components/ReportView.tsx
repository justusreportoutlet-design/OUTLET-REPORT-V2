import { Fragment, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BarChart3,
  Bike,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Eye,
  EyeOff,
  FileDown,
  FilePlus2,
  Files,
  Gem,
  Landmark,
  Lock,
  Pencil,
  ShoppingBag,
  Smile,
  Sparkles,
  Tag,
  Trash2,
  User,
  Users,
  X,
} from 'lucide-react';
import {
  OUTLETS,
  PC_CATS,
  type MenuDefinition,
} from '../data/menus';
import type { SubmissionRecord } from '../types/report';
import {
  BACKUP_DISCOUNT_VAL_INDEX,
  BANK_DISCOUNT_VAL_INDEX,
  EXTRA_INVESTOR_DISCOUNT_VAL_INDEX,
  EYE_REPORT_PERIODS,
  MONTH_NAMES_ID,
  REPORT_FILTER_EVENT,
  buildWaClosingText,
  buildWaLunchText,
  computeAnalytics,
  computeBackupDiscountTotals,
  computeBankDiscountTotals,
  computeExtraInvestorDiscountTotals,
  computeOutletPeriodData,
  computeRevenueExtraProjection,
  extractDailyRevenueDiscountBreakdown,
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
  resolveEffectiveTodayDate,
  resolveForecastRefDate,
  setReportDateFilter,
  type EyeReportPeriod,
  type ReportDateRange,
} from '../utils/analytics';
import {
  CLOUD_DATA_UPDATED_EVENT,
  deleteSubmissionFromSupabase,
  syncLocalArrayStoreToCloud,
} from '../utils/cloudSync';
import {
  getDailyTargetForDate,
  getGlobalPattyCashPercent,
  getOutletBudgetSummary,
  loadMtdBudgetForDailyRevenue,
  loadMtdBudgetPeriod,
} from '../utils/mtdBudgetPeriod';
import { MANPOWER_SCHEDULE_UPDATED_EVENT } from '../utils/manpowerSchedule';
import { useCurrentDayDate } from '../utils/useCurrentDayDate';
import { GsiRegionalReportBox } from './GsiRegionalReportBox';
import { MenuIcon } from './MenuIcon';
import { ListAssetSection } from './ListAssetSection';
import { LostFoundSection } from './LostFoundSection';
import {
  ManpowerTableSection,
  getManpowerSummary,
} from './ManpowerTableSection';
import { MenuStrategiSection } from './MenuStrategiSection';
import { MenuProjectionSection } from './MenuProjectionSection';
import { ManagerTableVisitSection } from './ManagerTableVisitSection';
import { GuestComplaintReportSection } from './GuestComplaintReportSection';
import { OperationalIssueSection } from './OperationalIssueSection';
import { PettyCashDailyTableBox } from './PettyCashDailyTableBox';
import { CompetencyTestSection } from './CompetencyTestSection';
import { QualityAssuranceSection } from './QualityAssuranceSection';
import { ReportDateFilterBar } from './ReportDateFilterBar';
import {
  DailySpecialRecapEyeTable,
  isSpecialRecapMenuId,
} from './SpecialMenuRecapSection';
import {
  buildMenuBasePriceLookup,
  getSpecialMenuRecordNominal,
  isSpecialMenuWithTax,
} from '../utils/specialMenuPricing';
import {
  MomGrowthBadge,
  computeLatestActiveMomDelta,
  getMomColorClass,
} from './MomGrowthBadge';
import {
  AbsenceDateRecapPanel,
  WeeklyOvertimeSection,
  getOvertimeWeekDateRanges,
  loadCasualExpensesInRange,
  loadCrewAbsenceInRange,
  loadNonOffAbsenceDetailsInRange,
  loadOvertimeSummary,
  loadOvertimeSummaryStrict,
  resolveWeekAbsence,
  type CasualExpenseSummary,
  type CrewAbsenceCounts,
} from './WeeklyOvertimeSection';
import { WeeklyWeekdayWeekendCompareTable } from './WeeklyWeekdayWeekendCompareTable';
import {
  RESERVASI_CHECKIN_LOCK_MS,
  RESERVASI_WAKTU_DINNER,
  RESERVASI_WAKTU_LUNCH,
  classifyWaktuReservasi,
  format24hFromEpoch,
  formatLockRemaining,
  formatReservasiDateLabel,
  formatWaktuReservasiDisplay,
  getReservasiStatus,
  parse24hTime,
} from './ReservasiFormFields';
import {
  downloadAllMenusReportPdf,
  downloadMenuReportPdf,
} from '../utils/pdfReport';
import {
  loadReservasiShowPhonePref,
  saveReservasiShowPhonePref,
} from '../utils/reservasiImageExport';
import { ReservasiAiUploadModal } from './ReservasiAiUploadModal';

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
  headerAction,
}: {
  title: string;
  headers: Array<{ label: string; align?: 'left' | 'right' | 'center' }>;
  rows: Array<{
    key: string;
    cells: Array<ReactNode>;
    highlightFirst?: boolean;
    expandable?: boolean;
    expanded?: boolean;
    onToggleExpand?: () => void;
    expandedContent?: ReactNode;
  }>;
  footer: Array<ReactNode>;
  headerAction?: ReactNode;
}) {
  return (
    <div className="overflow-x-auto rounded-[18px] border border-slate-200/80 bg-white p-3.5 shadow-xs">
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-xs font-extrabold tracking-wide text-[#1E2A8A] uppercase">
          {title}
        </h4>
        {headerAction}
      </div>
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
            <Fragment key={row.key}>
              <tr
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
                  const isArrowFirstCol = ci === 0 && row.expandable;
                  return (
                    <td
                      key={`${row.key}-${ci}`}
                      className={`px-2.5 py-2 whitespace-nowrap ${alignCls} ${
                        ci === 0 && row.highlightFirst !== false
                          ? 'font-bold text-[#1E2A8A]'
                          : ''
                      }`}
                    >
                      {isArrowFirstCol ? (
                        <button
                          type="button"
                          onClick={row.onToggleExpand}
                          aria-expanded={Boolean(row.expanded)}
                          className="inline-flex items-center gap-1.5 text-left font-bold text-[#1E2A8A] transition-colors hover:text-[#6C3BFF]"
                        >
                          <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-600 shadow-2xs">
                            {row.expanded ? (
                              <ChevronDown className="h-3.5 w-3.5 text-[#6C3BFF]" />
                            ) : (
                              <ChevronRight className="h-3.5 w-3.5" />
                            )}
                          </span>
                          <span>{cell}</span>
                        </button>
                      ) : (
                        cell
                      )}
                    </td>
                  );
                })}
              </tr>
              {row.expandable && row.expanded && row.expandedContent && (
                <tr className="border-b border-slate-200 bg-sky-50/40">
                  <td colSpan={headers.length} className="px-3 py-2.5">
                    {row.expandedContent}
                  </td>
                </tr>
              )}
            </Fragment>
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
  const lockedOutlet = defaultOutlet.trim();
  const [records, setRecords] = useState<SubmissionRecord[]>(() =>
    loadReportsForMenu(menu.id),
  );
  const [manualOutletFilter, setManualOutletFilter] = useState<string>(() =>
    readSavedViewOutlet(),
  );
  const outletFilter = lockedOutlet || manualOutletFilter;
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
  const [expandedReservasiKeys, setExpandedReservasiKeys] = useState<
    Record<string, boolean>
  >({});
  const [expandedPattyYearMonths, setExpandedPattyYearMonths] = useState<
    Record<string, boolean>
  >({});
  const [expandedOtRows, setExpandedOtRows] = useState<Record<string, boolean>>(
    {},
  );
  const [resNowMs, setResNowMs] = useState<number>(() => Date.now());
  const [rescheduleTargetTs, setRescheduleTargetTs] = useState<number | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState<string>('');
  const [rescheduleJam, setRescheduleJam] = useState<string>('');
  const [rescheduleError, setRescheduleError] = useState<string>('');
  const [showAiReservasiModal, setShowAiReservasiModal] = useState(false);
  const [showReservasiPhone, setShowReservasiPhone] = useState<boolean>(() =>
    loadReservasiShowPhonePref(),
  );
  const [otSyncTick, setOtSyncTick] = useState(0);
  const now = useCurrentDayDate();

  useEffect(() => {
    const handler = () => setDateRange(getReportDateFilter());
    const onCloudUpdated = () => {
      setRecords(loadReportsForMenu(menu.id));
      setOtSyncTick((t) => t + 1);
    };
    const onOtOrMpUpdated = () => setOtSyncTick((t) => t + 1);
    window.addEventListener(REPORT_FILTER_EVENT, handler);
    window.addEventListener(CLOUD_DATA_UPDATED_EVENT, onCloudUpdated);
    window.addEventListener('overtime-updated', onOtOrMpUpdated);
    window.addEventListener('manpower-updated', onOtOrMpUpdated);
    window.addEventListener(MANPOWER_SCHEDULE_UPDATED_EVENT, onOtOrMpUpdated);
    window.addEventListener('storage', onOtOrMpUpdated);
    return () => {
      window.removeEventListener(REPORT_FILTER_EVENT, handler);
      window.removeEventListener(CLOUD_DATA_UPDATED_EVENT, onCloudUpdated);
      window.removeEventListener('overtime-updated', onOtOrMpUpdated);
      window.removeEventListener('manpower-updated', onOtOrMpUpdated);
      window.removeEventListener(MANPOWER_SCHEDULE_UPDATED_EVENT, onOtOrMpUpdated);
      window.removeEventListener('storage', onOtOrMpUpdated);
    };
  }, [menu.id]);

  useEffect(() => {
    if (menu.id !== 'reservasi') return;
    const timer = window.setInterval(() => setResNowMs(Date.now()), 15000);
    return () => window.clearInterval(timer);
  }, [menu.id]);

  const effectiveToday = useMemo(
    () => resolveEffectiveTodayDate(now, dateRange, dateFilter),
    [now, dateRange, dateFilter],
  );

  const isSpecialMenu = isSpecialRecapMenuId(menu.id);
  const isPattyCash = menu.id === 'pettyCash';
  const isDailyRevenue = menu.id === 'dailyRevenue';
  const isMtdBudgetMenu = menu.id === 'mtdBudgetMenu';
  const isGsi = menu.id === 'gsi';
  const isGoogleReview = menu.id === 'googleReview';
  const isManPower = menu.id === 'manPower';
  const isOvertime = menu.id === 'overtime';
  const isLostFound = menu.id === 'lostFound';
  const isMenuStrategi = menu.id === 'menuStrategi';
  const isMenuProjection = menu.id === 'menuProjection';
  const isQualityAssurance = menu.id === 'qualityAssurance';
  const isListAsset = menu.id === 'listAsset';
  const isCompetencyTest = menu.id === 'competencyTest';
  const isManagerTableVisit = menu.id === 'managerTableVisit';
  const isOperationalIssue = menu.id === 'operationalIssue';
  const isGuestComplaintReport = menu.id === 'guestComplaintReport';
  const isReservasi = menu.id === 'reservasi';

  const scopedMenuRecords = useMemo(() => {
    if (!outletFilter) return records;
    return records.filter((r) => (r.outlet ?? '').trim() === outletFilter);
  }, [records, outletFilter]);

  const filteredRecords = useMemo(() => {
    const monthPrefix = getTodayDateISO(effectiveToday).slice(0, 7);
    return scopedMenuRecords
      .filter((r) => {
        const matchDate = dateRange
          ? matchesReportDateRange(r.date, dateRange)
          : dateFilter
            ? r.date === dateFilter
            : isSpecialMenu
              ? true
              : isReservasi && period === 'harian'
                ? Boolean(r.date?.startsWith(monthPrefix))
                : matchesReportPeriod(r.date, period, effectiveToday);
        return matchDate;
      })
      .slice()
      .sort((a, b) => (a.date || '').localeCompare(b.date || '') || a.ts - b.ts);
  }, [scopedMenuRecords, dateFilter, dateRange, isSpecialMenu, isReservasi, period, effectiveToday]);

  const allRecordsForPeriod = useMemo(() => {
    void records;
    const all = loadAllSubmissions();
    return outletFilter
      ? all.filter((r) => (r.outlet ?? '').trim() === outletFilter)
      : all;
  }, [records, outletFilter]);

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
        effectiveToday,
        pattyCashCap,
        dateRange,
      ),
    [effectivePeriodRecords, targetOutlets, activePeriodForCalc, effectiveToday, pattyCashCap, dateRange],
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
      if (targetItem) {
        void deleteSubmissionFromSupabase(targetItem);
      }
      void syncLocalArrayStoreToCloud(
        'v2_data',
        targetItem?.outlet || outletFilter || defaultOutlet,
      );
      onDataChange?.();
    } catch {
      // Ignore storage write errors
    }
  };

  const handleUpdateReservasiStatus = (
    rec: SubmissionRecord,
    action: 'cancel' | 'reschedule' | 'checkin' | 'clear',
    options?: { newDate?: string; newJam?: string },
  ) => {
    try {
      const raw = localStorage.getItem('v2_data');
      const all: SubmissionRecord[] = raw ? JSON.parse(raw) : [];
      const actionMs = Date.now();
      let targetOutlet = rec.outlet || outletFilter || defaultOutlet;

      const updatedAll = all.map((item) => {
        const isMatch =
          item.menu === 'reservasi' &&
          ((rec.id && item.id === rec.id) || item.ts === rec.ts);
        if (!isMatch) return item;
        targetOutlet = item.outlet || targetOutlet;
        const nextVals = Array.from(
          { length: Math.max(14, item.vals?.length ?? 0) },
          (_, idx) => item.vals?.[idx] ?? '',
        );
        let nextDate = item.date;

        if (action === 'checkin') {
          nextVals[10] = 'checkin';
          nextVals[11] = String(actionMs);
          nextVals[12] = `Check in pukul ${format24hFromEpoch(actionMs)}`;
        } else if (action === 'cancel') {
          nextVals[10] = 'cancel';
          nextVals[11] = '';
          nextVals[12] = `Cancel pukul ${format24hFromEpoch(actionMs)}`;
        } else if (action === 'reschedule') {
          const prevDate = item.date;
          const targetDate = options?.newDate?.trim() || item.date;
          nextDate = targetDate;
          const rawJam = options?.newJam?.trim() ?? '';
          if (rawJam) {
            const parsedJam = parse24hTime(rawJam);
            if (parsedJam.valid) {
              nextVals[7] = parsedJam.formatted;
              if (parsedJam.hh >= 10 && parsedJam.hh < 16) {
                nextVals[2] = RESERVASI_WAKTU_LUNCH;
              } else if (parsedJam.hh >= 16 && parsedJam.hh <= 23) {
                nextVals[2] = RESERVASI_WAKTU_DINNER;
              }
            }
          }
          nextVals[10] = 'reschedule';
          nextVals[11] = '';
          nextVals[12] =
            prevDate && prevDate !== targetDate
              ? `Reschedule dari ${prevDate} → ${targetDate}`
              : `Reschedule (${targetDate})`;
        } else {
          nextVals[10] = '';
          nextVals[11] = '';
          nextVals[12] = '';
        }

        return {
          ...item,
          date: nextDate,
          vals: nextVals,
        };
      });

      localStorage.setItem('v2_data', JSON.stringify(updatedAll));
      setRecords(
        updatedAll
          .filter((item) => item.menu === menu.id)
          .sort((a, b) => (a.date || '').localeCompare(b.date || '') || a.ts - b.ts),
      );
      setResNowMs(actionMs);
      void syncLocalArrayStoreToCloud('v2_data', targetOutlet);
      onDataChange?.();
    } catch {
      // Ignore storage write errors
    }
  };

  const openRescheduleEditor = (rec: SubmissionRecord) => {
    setRescheduleTargetTs(rec.ts);
    setRescheduleDate(rec.date || getTodayDateISO(effectiveToday));
    setRescheduleJam(rec.vals?.[7]?.trim() || '');
    setRescheduleError('');
  };

  const submitRescheduleEditor = (rec: SubmissionRecord) => {
    const trimmedDate = rescheduleDate.trim();
    if (!trimmedDate) {
      setRescheduleError('Pilih tanggal reschedule terlebih dahulu.');
      return;
    }
    const trimmedJam = rescheduleJam.trim();
    if (trimmedJam) {
      const parsed = parse24hTime(trimmedJam);
      if (!parsed.valid) {
        setRescheduleError('Format jam harus 24 jam (00.01 - 23.59), misal 13.30.');
        return;
      }
    }
    handleUpdateReservasiStatus(rec, 'reschedule', {
      newDate: trimmedDate,
      newJam: trimmedJam,
    });
    setRescheduleTargetTs(null);
    setRescheduleError('');
  };

  const renderReservasiRemark = (rec: SubmissionRecord) => {
    const status = getReservasiStatus(rec);
    const note = (rec.vals?.[12] ?? '').trim();
    if (status === 'cancel') {
      return (
        <div className="inline-flex flex-col gap-0.5">
          <span className="inline-flex items-center gap-1.5 font-bold text-red-700">
            <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-red-100 text-red-600">
              <X className="h-3.5 w-3.5 stroke-[2.75]" />
            </span>
            <span>Cancel</span>
          </span>
          {note && (
            <span className="text-[10px] font-medium text-red-600/90">{note}</span>
          )}
        </div>
      );
    }
    if (status === 'reschedule') {
      return (
        <div className="inline-flex flex-col gap-0.5">
          <span className="inline-flex items-center gap-1.5 font-bold text-amber-700">
            <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-amber-100 text-amber-600">
              <ArrowRight className="h-3.5 w-3.5 stroke-[2.75]" />
            </span>
            <span>Reschedule</span>
          </span>
          {note && (
            <span className="text-[10px] font-medium text-amber-700/90">{note}</span>
          )}
        </div>
      );
    }
    if (status === 'checkin') {
      const checkedInAtMs = Number(rec.vals?.[11] ?? 0);
      const unlockAtMs = checkedInAtMs + RESERVASI_CHECKIN_LOCK_MS;
      const isLocked =
        Number.isFinite(checkedInAtMs) &&
        checkedInAtMs > 0 &&
        resNowMs < unlockAtMs;
      return (
        <div className="inline-flex flex-col gap-0.5">
          <span className="inline-flex items-center gap-1.5 font-bold text-emerald-700">
            <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-emerald-100 text-emerald-600">
              <CheckCircle2 className="h-3.5 w-3.5 stroke-[2.5]" />
            </span>
            <span>Check in</span>
          </span>
          {Number.isFinite(checkedInAtMs) && checkedInAtMs > 0 && (
            <span
              className={`text-[10px] font-semibold ${
                isLocked ? 'text-amber-700' : 'text-emerald-700/90'
              }`}
            >
              {isLocked
                ? `Table terkunci s/d ${format24hFromEpoch(unlockAtMs)} (${formatLockRemaining(unlockAtMs - resNowMs)} lagi)`
                : 'Table terbuka otomatis (>3 jam)'}
            </span>
          )}
          {note && (
            <span className="text-[10px] font-medium text-slate-500">{note}</span>
          )}
        </div>
      );
    }
    return <span className="text-slate-400">-</span>;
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
      const closingC = parseNumericInput(vals[12]);
      const closingR = parseNumericInput(vals[11]);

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

      const discBreakdown = extractDailyRevenueDiscountBreakdown(r);
      const ld = discBreakdown.lunchTotal;
      const dd = discBreakdown.dinnerTotal;
      const tc = closingC > 0 ? closingC : lc + dc;
      const tr = closingR > 0 ? closingR : lr + dr;
      const td = discBreakdown.total;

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
    const weeks = getMonthWeekRanges(effectiveToday);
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
          const cRev = parseNumericInput(vals[11]);
          const cCov = parseNumericInput(vals[12]);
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
          lr += lRev;
          dr += dRev;
          tc += cCov > 0 ? cCov : lCov + dCov;
          tr += cRev > 0 ? cRev : lRev + dRev;
          td += extractDailyRevenueDiscountBreakdown(r).total;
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
  }, [dateRange, dateFilter, period, effectiveToday, filteredRecords, isDailyRevenue, isGoogleReview, isPattyCash, menu.fields]);

  const yearlySummaryData = useMemo(() => {
    if (dateRange || dateFilter || period !== 'tahunan') return null;
    const yr = String(effectiveToday.getFullYear());
    const numericFieldIdx = (menu.fields ?? []).findIndex(
      (f) => f.inputMode === 'numeric' && /nominal|biaya|target|actual/i.test(f.label),
    );
    const nomIdx = isPattyCash ? 2 : numericFieldIdx;

    let manualPattyRows: Array<{
      date?: string;
      outlet?: string;
      commodity?: number;
      nonCommodity?: number;
      maintenance?: number;
      atk?: number;
      asset?: number;
      casual?: number;
      pettyLain?: number;
      thirdParty?: number;
    }> = [];
    const monthlyRevMap = new Map<string, number>();
    const monthlyRevByOutletMap = new Map<string, Map<string, number>>();
    const activeGlobalPct = isPattyCash
      ? getGlobalPattyCashPercent(effectiveToday)
      : null;
    if (isPattyCash) {
      try {
        const raw = localStorage.getItem('data_pettyCash');
        const parsed = raw ? JSON.parse(raw) : [];
        if (Array.isArray(parsed)) manualPattyRows = parsed;
      } catch {
        manualPattyRows = [];
      }
      for (const r of allRecordsForPeriod) {
        if (r.menu !== 'dailyRevenue' || !r.date?.startsWith(`${yr}-`)) continue;
        const vals = r.vals ?? [];
        const lunchRev = parseNumericInput(vals[1]);
        const dinnerRev = parseNumericInput(vals[4]);
        const closingRev = parseNumericInput(vals[11]);
        const rev = closingRev > 0 ? closingRev : lunchRev + dinnerRev;
        if (rev <= 0) continue;
        const prefix = r.date.slice(0, 7);
        monthlyRevMap.set(prefix, (monthlyRevMap.get(prefix) ?? 0) + rev);
        const oKey = r.outlet?.trim() || 'DEFAULT';
        const oMap = monthlyRevByOutletMap.get(prefix) ?? new Map<string, number>();
        oMap.set(oKey, (oMap.get(oKey) ?? 0) + rev);
        monthlyRevByOutletMap.set(prefix, oMap);
      }
    }

    const manualColDefs = [
      { key: 'commodity' as const, label: 'Commodity' },
      { key: 'nonCommodity' as const, label: 'Non Commodity' },
      { key: 'maintenance' as const, label: 'Maintenance' },
      { key: 'atk' as const, label: 'ATK' },
      { key: 'asset' as const, label: 'Asset' },
      { key: 'casual' as const, label: 'Casual' },
      { key: 'pettyLain' as const, label: 'Petty Cash Lain' },
      { key: 'thirdParty' as const, label: 'Third Party' },
    ];

    type PettyCatColKey =
      | 'commodity'
      | 'nonCommodity'
      | 'maintenance'
      | 'atk'
      | 'asset'
      | 'casual'
      | 'pettyLain'
      | 'thirdParty';

    const mapPcCatToKey = (category?: string): PettyCatColKey => {
      const norm = (category ?? '').trim().toLowerCase();
      if (norm.includes('non commodity')) return 'nonCommodity';
      if (norm.includes('commodity')) return 'commodity';
      if (norm.includes('maintenance')) return 'maintenance';
      if (norm === 'atk' || norm.includes('atk')) return 'atk';
      if (norm.includes('asset')) return 'asset';
      if (norm.includes('casual')) return 'casual';
      if (norm.includes('third party')) return 'thirdParty';
      return 'pettyLain';
    };

    const emptyCatTotals = (): Record<PettyCatColKey, number> => ({
      commodity: 0,
      nonCommodity: 0,
      maintenance: 0,
      atk: 0,
      asset: 0,
      casual: 0,
      pettyLain: 0,
      thirdParty: 0,
    });

    type YearlyPattyItem = {
      key: string;
      date: string;
      outlet: string;
      category: string;
      itemName: string;
      nominal: number;
      source: 'form' | 'manual';
    };

    const emptyPattyFields = () => ({
      mtdRevenue: 0,
      itemNames: [] as string[],
      pcItems: [] as YearlyPattyItem[],
      catTotals: emptyCatTotals(),
      budgetPct: null as number | null,
      nominalBudget: 0,
      usagePct: null as number | null,
    });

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
          const cRev = parseNumericInput(vals[11]);
          const cCov = parseNumericInput(vals[12]);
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
          lr += lRev;
          dr += dRev;
          tc += cCov > 0 ? cCov : lCov + dCov;
          tr += cRev > 0 ? cRev : lRev + dRev;
          td += extractDailyRevenueDiscountBreakdown(r).total;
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
          ...emptyPattyFields(),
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
          ...emptyPattyFields(),
        };
      }
      let nominal =
        nomIdx >= 0
          ? moRecs.reduce((s, r) => s + parseNumericInput(r.vals?.[nomIdx]), 0)
          : 0;
      let count = moRecs.length;
      if (isPattyCash) {
        const catTotals = emptyCatTotals();
        const pcItems: YearlyPattyItem[] = moRecs.map((r, rIdx) => {
          const catRaw = r.vals?.[0]?.trim() || '-';
          const itemNominal = parseNumericInput(r.vals?.[2]);
          if (itemNominal > 0) {
            catTotals[mapPcCatToKey(catRaw)] += itemNominal;
          }
          return {
            key: `f-${prefix}-${r.ts}-${rIdx}`,
            date: r.date || prefix,
            outlet: r.outlet?.trim() || '-',
            category: catRaw,
            itemName: r.vals?.[1]?.trim() || '-',
            nominal: itemNominal,
            source: 'form' as const,
          };
        });
        const outletsWithPc = new Set<string>();
        for (const r of moRecs) {
          outletsWithPc.add(r.outlet?.trim() || 'DEFAULT');
        }

        const manualMo = manualPattyRows.filter(
          (x) =>
            x.date?.startsWith(prefix) &&
            (!outletFilter || (x.outlet?.trim() || '') === outletFilter),
        );
        manualMo.forEach((mRow, mIdx) => {
          let sumCols = 0;
          for (const colDef of manualColDefs) {
            const val = Number(mRow[colDef.key] ?? 0) || 0;
            if (val > 0) {
              sumCols += val;
              catTotals[colDef.key] += val;
              pcItems.push({
                key: `m-${prefix}-${mRow.date ?? ''}-${mIdx}-${colDef.key}`,
                date: mRow.date || prefix,
                outlet: mRow.outlet?.trim() || outletFilter || '-',
                category: colDef.label,
                itemName: colDef.label,
                nominal: val,
                source: 'manual' as const,
              });
            }
          }
          if (sumCols > 0) {
            nominal += sumCols;
            count += 1;
            outletsWithPc.add(mRow.outlet?.trim() || 'DEFAULT');
          }
        });

        pcItems.sort(
          (a, b) => a.date.localeCompare(b.date) || a.itemName.localeCompare(b.itemName),
        );
        const itemNames: string[] = [];
        const seenItemNames = new Set<string>();
        for (const it of pcItems) {
          const nm = it.itemName.trim();
          if (!nm || nm === '-') continue;
          const lower = nm.toLowerCase();
          if (!seenItemNames.has(lower)) {
            seenItemNames.add(lower);
            itemNames.push(nm);
          }
        }

        const mtdRevenue = monthlyRevMap.get(prefix) ?? 0;
        const moRevByOutlet = monthlyRevByOutletMap.get(prefix) ?? new Map<string, number>();
        const moDate = new Date(Number(yr), mIdx, 1);

        let budgetPct: number | null = null;
        let nominalBudget = 0;
        if (outletFilter) {
          const moPct = getOutletBudgetSummary(outletFilter, moDate).pattyCashPercent;
          const fallbackPct = getOutletBudgetSummary(
            outletFilter,
            effectiveToday,
          ).pattyCashPercent;
          const effectivePct = moPct ?? fallbackPct;
          budgetPct = effectivePct;
          if (effectivePct !== null) {
            nominalBudget = Math.round(mtdRevenue * (effectivePct / 100));
          } else {
            nominalBudget = mtdRevenue > 0 || nominal > 0 ? 1_500_000 : 0;
          }
        } else {
          const activeOutletKeys = new Set<string>([
            ...moRevByOutlet.keys(),
            ...outletsWithPc,
          ]);
          const moGlobalPct = getGlobalPattyCashPercent(moDate) ?? activeGlobalPct;
          if (activeOutletKeys.size === 0) {
            budgetPct = moGlobalPct;
            nominalBudget = 0;
          } else {
            const pctSet = new Set<number | null>();
            let hasConfiguredPct = false;
            let sumBudget = 0;
            for (const oKey of activeOutletKeys) {
              const pct =
                oKey === 'DEFAULT'
                  ? moGlobalPct
                  : (getOutletBudgetSummary(oKey, moDate).pattyCashPercent ??
                    getOutletBudgetSummary(oKey, effectiveToday).pattyCashPercent);
              pctSet.add(pct);
              if (pct !== null) {
                hasConfiguredPct = true;
                sumBudget += Math.round((moRevByOutlet.get(oKey) ?? 0) * (pct / 100));
              } else {
                sumBudget += 1_500_000;
              }
            }
            nominalBudget = sumBudget;
            const nonNullPcts = Array.from(pctSet).filter(
              (v): v is number => v !== null,
            );
            if (nonNullPcts.length === 1 && !pctSet.has(null)) {
              budgetPct = nonNullPcts[0];
            } else if (hasConfiguredPct && mtdRevenue > 0) {
              budgetPct = Number(((sumBudget / mtdRevenue) * 100).toFixed(2));
            } else {
              budgetPct = moGlobalPct;
            }
          }
        }

        const usagePct = mtdRevenue > 0 ? (nominal / mtdRevenue) * 100 : null;

        return {
          monthName,
          count,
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
          mtdRevenue,
          itemNames,
          pcItems,
          catTotals,
          budgetPct,
          nominalBudget,
          usagePct,
        };
      }
      return {
        monthName,
        count,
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
        ...emptyPattyFields(),
      };
    });
  }, [dateRange, dateFilter, period, effectiveToday, filteredRecords, allRecordsForPeriod, isDailyRevenue, isGoogleReview, isPattyCash, menu.fields, outletFilter]);

  const dailyDateSummaryData = useMemo(() => {
    if (dateRange || dateFilter || (period !== 'harian' && period !== 'bulanan')) {
      return null;
    }
    const yr = effectiveToday.getFullYear();
    const mo = effectiveToday.getMonth();
    const monthPrefix = `${yr}-${String(mo + 1).padStart(2, '0')}`;
    const daysInMonth = new Date(yr, mo + 1, 0).getDate();
    const maxDay = period === 'harian' ? Math.max(1, effectiveToday.getDate()) : daysInMonth;
    const mShort = effectiveToday.toLocaleString('id-ID', { month: 'short' });
    const dayNames = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

    const rows: Array<{
      dateISO: string;
      dayLabel: string;
      dayName: string;
      count: number;
      lr: number;
      dr: number;
      tc: number;
      tr: number;
      tac: number;
      td: number;
      target: number;
      stars: number[];
      grTotal: number;
      grAvg: number | null;
    }> = [];

    for (let d = 1; d <= maxDay; d++) {
      const dateISO = `${monthPrefix}-${String(d).padStart(2, '0')}`;
      const dayName = dayNames[new Date(yr, mo, d).getDay()];
      const dayLabel = `${String(d).padStart(2, '0')} ${mShort}`;
      const dayRecs = filteredRecords.filter((r) => r.date === dateISO);

      let lr = 0;
      let dr = 0;
      let tc = 0;
      let tr = 0;
      let td = 0;
      let target = 0;
      const stars = [0, 0, 0, 0, 0];

      if (isDailyRevenue) {
        for (const r of dayRecs) {
          const vals = r.vals ?? [];
          const lRev = parseNumericInput(vals[1]);
          const lCov = parseNumericInput(vals[2]);
          const cRev = parseNumericInput(vals[11]);
          const cCov = parseNumericInput(vals[12]);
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
          target += parseNumericInput(vals[0]);
          lr += lRev;
          dr += dRev;
          tc += cCov > 0 ? cCov : lCov + dCov;
          tr += cRev > 0 ? cRev : lRev + dRev;
          td += extractDailyRevenueDiscountBreakdown(r).total;
        }
        if (target === 0 && outletFilter) {
          target = parseNumericInput(
            getDailyTargetForDate(
              loadMtdBudgetForDailyRevenue(outletFilter, effectiveToday),
              dateISO,
              effectiveToday,
            ),
          );
        }
      } else if (isGoogleReview) {
        for (const r of dayRecs) {
          for (const row of r.matrix?.values ?? []) {
            for (let ci = 0; ci < 5; ci++) {
              stars[ci] += Number(row?.[ci] ?? 0) || 0;
            }
          }
        }
      }

      const grTotal = stars.reduce((a, b) => a + b, 0);
      const pts = stars[0] * 5 + stars[1] * 4 + stars[2] * 3 + stars[3] * 2 + stars[4];

      rows.push({
        dateISO,
        dayLabel,
        dayName,
        count: dayRecs.length,
        lr,
        dr,
        tc,
        tr,
        tac: tc > 0 ? Math.round(tr / tc) : 0,
        td,
        target,
        stars,
        grTotal,
        grAvg: grTotal > 0 ? pts / grTotal : null,
      });
    }

    return rows;
  }, [dateRange, dateFilter, period, effectiveToday, filteredRecords, isDailyRevenue, isGoogleReview, outletFilter]);

  const mtdBudgetRecapTable = useMemo(() => {
    if (!isMtdBudgetMenu) return null;
    const yr = effectiveToday.getFullYear();
    const mo = effectiveToday.getMonth();
    const monthPrefix = `${yr}-${String(mo + 1).padStart(2, '0')}`;
    const daysInMonth = new Date(yr, mo + 1, 0).getDate();
    const mShort = effectiveToday.toLocaleString('id-ID', { month: 'short' });
    const mLong = effectiveToday.toLocaleString('id-ID', { month: 'long' }).toUpperCase();
    const dailyRevRecs = allRecordsForPeriod.filter((r) => r.menu === 'dailyRevenue');

    const getDayActualRev = (dateISO: string) =>
      dailyRevRecs
        .filter((r) => r.date === dateISO)
        .reduce((s, r) => {
          const vals = r.vals ?? [];
          const cr = parseNumericInput(vals[11]);
          return s + (cr > 0 ? cr : parseNumericInput(vals[1]) + parseNumericInput(vals[4]));
        }, 0);

    const getDayTargetAmount = (dateISO: string, ref: Date) => {
      if (outletFilter) {
        return parseNumericInput(
          getDailyTargetForDate(loadMtdBudgetPeriod(ref, outletFilter), dateISO, ref),
        );
      }
      return OUTLETS.reduce(
        (sum, o) =>
          sum +
          parseNumericInput(
            getDailyTargetForDate(loadMtdBudgetPeriod(ref, o), dateISO, ref),
          ),
        0,
      );
    };

    const currentBudgetData = loadMtdBudgetPeriod(effectiveToday, outletFilter);

    if (!dateRange && !dateFilter && period === 'tahunan') {
      const rows = MONTH_NAMES_ID.map((monthName, mIdx) => {
        const ref = new Date(yr, mIdx, 1);
        const prefix = `${yr}-${String(mIdx + 1).padStart(2, '0')}`;
        const cfg = loadMtdBudgetPeriod(ref, outletFilter);
        const mtdBudget = parseNumericInput(cfg.mtdBudget);
        const targetSum = Object.values(cfg.daily ?? {}).reduce(
          (s, v) => s + parseNumericInput(v),
          0,
        );
        const actual = dailyRevRecs
          .filter((r) => r.date?.startsWith(prefix))
          .reduce((s, r) => {
            const vals = r.vals ?? [];
            const cr = parseNumericInput(vals[11]);
            return s + (cr > 0 ? cr : parseNumericInput(vals[1]) + parseNumericInput(vals[4]));
          }, 0);
        const variance = actual - mtdBudget;
        const ach = mtdBudget > 0 ? `${((actual / mtdBudget) * 100).toFixed(1)}%` : '-';
        return {
          key: `mb-yr-${mIdx}`,
          mIdx,
          monthName,
          mtdBudget,
          targetSum,
          actual,
          variance,
          ach,
        };
      });
      const prevDecActual = dailyRevRecs
        .filter((r) => r.date?.startsWith(`${yr - 1}-12`))
        .reduce((s, r) => {
          const vals = r.vals ?? [];
          const cr = parseNumericInput(vals[11]);
          return s + (cr > 0 ? cr : parseNumericInput(vals[1]) + parseNumericInput(vals[4]));
        }, 0);
      const totB = rows.reduce((s, r) => s + r.mtdBudget, 0);
      const totT = rows.reduce((s, r) => s + r.targetSum, 0);
      const totA = rows.reduce((s, r) => s + r.actual, 0);
      const latestMom = computeLatestActiveMomDelta(
        rows.map((r) => r.actual),
        {
          prevYearDec: prevDecActual > 0 ? prevDecActual : null,
          maxMonthIdx: effectiveToday.getMonth(),
        },
      );
      return {
        currentBudgetData,
        title: `REKAP TAHUNAN MTD BUDGET & TARGET (${yr})`,
        headers: [
          { label: 'BULAN', align: 'left' as const },
          { label: 'MTD BUDGET' },
          { label: 'TOTAL TARGET HARIAN' },
          { label: 'ACTUAL REVENUE' },
          { label: 'VARIANCE' },
          { label: 'ACH', align: 'center' as const },
          { label: 'VS BULAN LALU' },
        ],
        rows: rows.map((r, mIdx) => {
          const prevVal =
            mIdx === 0
              ? prevDecActual > 0
                ? prevDecActual
                : null
              : rows[mIdx - 1].actual;
          return {
            key: r.key,
            cells: [
              r.monthName,
              formatRupiah(r.mtdBudget),
              formatRupiah(r.targetSum),
              formatRupiah(r.actual),
              r.mtdBudget > 0 || r.actual > 0 ? formatRupiah(r.variance) : '-',
              r.ach,
              <MomGrowthBadge
                key={`mb-mom-${mIdx}`}
                current={r.actual}
                previous={prevVal}
                isFutureEmpty={mIdx > effectiveToday.getMonth() && r.actual === 0}
                prevLabel={mIdx === 0 ? `Des ${yr - 1}` : rows[mIdx - 1].monthName}
              />,
            ],
          };
        }),
        footer: [
          `TOTAL ${yr}`,
          formatRupiah(totB),
          formatRupiah(totT),
          formatRupiah(totA),
          formatRupiah(totA - totB),
          totB > 0 ? `${((totA / totB) * 100).toFixed(1)}%` : '-',
          <span
            key="mb-yr-foot-mom"
            className={`font-mono font-bold ${getMomColorClass(latestMom.delta)}`}
          >
            {latestMom.label}
          </span>,
        ],
      };
    }

    if (!dateRange && !dateFilter && period === 'mingguan') {
      const weeks = getMonthWeekRanges(effectiveToday);
      const rows = weeks.map((wk) => {
        let tgt = 0;
        let act = 0;
        for (let d = wk.startDay; d <= Math.min(wk.endDay, daysInMonth); d++) {
          const iso = `${monthPrefix}-${String(d).padStart(2, '0')}`;
          tgt += getDayTargetAmount(iso, effectiveToday);
          act += getDayActualRev(iso);
        }
        return {
          key: `mb-wk-${wk.weekNum}`,
          cells: [
            `${wk.label} (${wk.rangeLabel})`,
            formatRupiah(tgt),
            formatRupiah(act),
            tgt > 0 || act > 0 ? formatRupiah(act - tgt) : '-',
            tgt > 0 ? `${((act / tgt) * 100).toFixed(1)}%` : '-',
          ],
          tgt,
          act,
        };
      });
      const totT = rows.reduce((s, r) => s + r.tgt, 0);
      const totA = rows.reduce((s, r) => s + r.act, 0);
      return {
        currentBudgetData,
        title: `REKAP MINGGUAN TARGET VS ACTUAL (${mLong} ${yr})`,
        headers: [
          { label: 'MINGGU', align: 'left' as const },
          { label: 'TARGET MINGGUAN' },
          { label: 'ACTUAL REVENUE' },
          { label: 'VARIANCE' },
          { label: 'ACH', align: 'center' as const },
        ],
        rows: rows.map((r) => ({ key: r.key, cells: r.cells })),
        footer: [
          'TOTAL MINGGUAN',
          formatRupiah(totT),
          formatRupiah(totA),
          formatRupiah(totA - totT),
          totT > 0 ? `${((totA / totT) * 100).toFixed(1)}%` : '-',
        ],
      };
    }

    const maxDay =
      !dateRange && !dateFilter && period === 'harian'
        ? Math.max(1, effectiveToday.getDate())
        : daysInMonth;
    const rows: Array<{ key: string; cells: Array<string | number>; tgt: number; act: number }> = [];
    for (let d = 1; d <= maxDay; d++) {
      const iso = `${monthPrefix}-${String(d).padStart(2, '0')}`;
      if (dateRange && !matchesReportDateRange(iso, dateRange)) continue;
      if (dateFilter && iso !== dateFilter) continue;
      const tgt = getDayTargetAmount(iso, effectiveToday);
      const act = getDayActualRev(iso);
      rows.push({
        key: `mb-day-${iso}`,
        cells: [
          `${String(d).padStart(2, '0')} ${mShort}`,
          formatRupiah(tgt),
          formatRupiah(act),
          tgt > 0 || act > 0 ? formatRupiah(act - tgt) : '-',
          tgt > 0 ? `${((act / tgt) * 100).toFixed(1)}%` : '-',
        ],
        tgt,
        act,
      });
    }
    const totT = rows.reduce((s, r) => s + r.tgt, 0);
    const totA = rows.reduce((s, r) => s + r.act, 0);
    return {
      currentBudgetData,
      title:
        period === 'harian'
          ? `REKAP HARIAN TARGET VS ACTUAL (1 s/d ${maxDay} ${mShort.toUpperCase()} ${yr})`
          : `REKAP BULANAN TARGET VS ACTUAL (${mLong} ${yr})`,
      headers: [
        { label: 'TANGGAL', align: 'left' as const },
        { label: 'TARGET HARIAN' },
        { label: 'ACTUAL REVENUE' },
        { label: 'VARIANCE' },
        { label: 'ACH', align: 'center' as const },
      ],
      rows: rows.map((r) => ({ key: r.key, cells: r.cells })),
      footer: [
        period === 'harian' ? 'TOTAL HARIAN' : 'TOTAL BULANAN',
        formatRupiah(totT),
        formatRupiah(totA),
        formatRupiah(totA - totT),
        totT > 0 ? `${((totA / totT) * 100).toFixed(1)}%` : '-',
      ],
    };
  }, [isMtdBudgetMenu, effectiveToday, allRecordsForPeriod, outletFilter, dateRange, dateFilter, period]);

  const manpowerRecapTable = useMemo(() => {
    if (!isManPower) return null;
    const mpSum = getManpowerSummary(outletFilter || defaultOutlet);
    const yr = effectiveToday.getFullYear();
    const mo = effectiveToday.getMonth();
    const monthPrefix = `${yr}-${String(mo + 1).padStart(2, '0')}`;
    const daysInMonth = new Date(yr, mo + 1, 0).getDate();
    const mShort = effectiveToday.toLocaleString('id-ID', { month: 'short' });
    const mLong = effectiveToday.toLocaleString('id-ID', { month: 'long' }).toUpperCase();

    const countStatus = (list: SubmissionRecord[]) => {
      let hadir = 0;
      let offIzin = 0;
      for (const r of list) {
        const status = (r.vals?.[2] ?? '').trim().toLowerCase();
        if (status.includes('off') || status.includes('izin') || status.includes('sakit')) {
          offIzin += 1;
        } else {
          hadir += 1;
        }
      }
      return { hadir, offIzin, total: list.length };
    };

    if (!dateRange && !dateFilter && period === 'tahunan') {
      const rows = MONTH_NAMES_ID.map((monthName, mIdx) => {
        const prefix = `${yr}-${String(mIdx + 1).padStart(2, '0')}`;
        const st = countStatus(filteredRecords.filter((r) => r.date?.startsWith(prefix)));
        return {
          key: `mp-yr-${mIdx}`,
          monthName,
          ...st,
        };
      });
      const prevDecMp = countStatus(
        scopedMenuRecords.filter((r) => r.date?.startsWith(`${yr - 1}-12`)),
      ).hadir;
      const latestMom = computeLatestActiveMomDelta(
        rows.map((r) => r.hadir),
        {
          prevYearDec: prevDecMp > 0 ? prevDecMp : null,
          maxMonthIdx: effectiveToday.getMonth(),
        },
      );
      return {
        title: `REKAP MAN POWER TAHUNAN (${yr})`,
        headers: [
          { label: 'BULAN', align: 'left' as const },
          { label: 'BUDGET ROSTER', align: 'center' as const },
          { label: 'ACTUAL ROSTER', align: 'center' as const },
          { label: 'SHIFT HADIR', align: 'center' as const },
          { label: 'OFF / IZIN / SAKIT', align: 'center' as const },
          { label: 'TOTAL INPUT', align: 'center' as const },
          { label: 'VS BULAN LALU' },
        ],
        rows: rows.map((r, mIdx) => {
          const prevVal =
            mIdx === 0
              ? prevDecMp > 0
                ? prevDecMp
                : null
              : rows[mIdx - 1].hadir;
          return {
            key: r.key,
            cells: [
              r.monthName,
              mpSum.totalBudget,
              mpSum.totalActual,
              r.hadir,
              r.offIzin,
              r.total,
              <MomGrowthBadge
                key={`mp-mom-${mIdx}`}
                current={r.hadir}
                previous={prevVal}
                isFutureEmpty={mIdx > effectiveToday.getMonth() && r.total === 0}
                prevLabel={mIdx === 0 ? `Des ${yr - 1}` : rows[mIdx - 1].monthName}
              />,
            ],
          };
        }),
        footer: [
          `TOTAL ${yr}`,
          mpSum.totalBudget,
          mpSum.totalActual,
          rows.reduce((s, r) => s + r.hadir, 0),
          rows.reduce((s, r) => s + r.offIzin, 0),
          rows.reduce((s, r) => s + r.total, 0),
          <span
            key="mp-yr-foot-mom"
            className={`font-mono font-bold ${getMomColorClass(latestMom.delta)}`}
          >
            {latestMom.label}
          </span>,
        ],
      };
    }

    if (!dateRange && !dateFilter && period === 'mingguan') {
      const rows = getMonthWeekRanges(effectiveToday).map((wk) => {
        const st = countStatus(
          filteredRecords.filter((r) => getMonthWeekNumber(r.date) === wk.weekNum),
        );
        return {
          key: `mp-wk-${wk.weekNum}`,
          cells: [
            `${wk.label} (${wk.rangeLabel})`,
            mpSum.totalBudget,
            mpSum.totalActual,
            st.hadir,
            st.offIzin,
            st.total,
          ],
          ...st,
        };
      });
      return {
        title: `REKAP MAN POWER MINGGUAN (WEEK 1 – WEEK 4 · ${mLong})`,
        headers: [
          { label: 'MINGGU', align: 'left' as const },
          { label: 'BUDGET ROSTER', align: 'center' as const },
          { label: 'ACTUAL ROSTER', align: 'center' as const },
          { label: 'SHIFT HADIR', align: 'center' as const },
          { label: 'OFF / IZIN / SAKIT', align: 'center' as const },
          { label: 'TOTAL INPUT', align: 'center' as const },
        ],
        rows: rows.map((r) => ({ key: r.key, cells: r.cells })),
        footer: [
          'TOTAL MINGGUAN',
          mpSum.totalBudget,
          mpSum.totalActual,
          rows.reduce((s, r) => s + r.hadir, 0),
          rows.reduce((s, r) => s + r.offIzin, 0),
          rows.reduce((s, r) => s + r.total, 0),
        ],
      };
    }

    const maxDay =
      !dateRange && !dateFilter && period === 'harian'
        ? Math.max(1, effectiveToday.getDate())
        : daysInMonth;
    const rows = [];
    for (let d = 1; d <= maxDay; d++) {
      const iso = `${monthPrefix}-${String(d).padStart(2, '0')}`;
      if (dateRange && !matchesReportDateRange(iso, dateRange)) continue;
      if (dateFilter && iso !== dateFilter) continue;
      const st = countStatus(filteredRecords.filter((r) => r.date === iso));
      rows.push({
        key: `mp-day-${iso}`,
        cells: [
          `${String(d).padStart(2, '0')} ${mShort}`,
          mpSum.totalBudget,
          mpSum.totalActual,
          st.hadir,
          st.offIzin,
          st.total,
        ],
        ...st,
      });
    }
    return {
      title:
        period === 'harian'
          ? `REKAP MAN POWER HARIAN (1 s/d ${maxDay} ${mShort.toUpperCase()} ${yr})`
          : `REKAP MAN POWER BULANAN (${mLong} ${yr})`,
      headers: [
        { label: 'TANGGAL', align: 'left' as const },
        { label: 'BUDGET ROSTER', align: 'center' as const },
        { label: 'ACTUAL ROSTER', align: 'center' as const },
        { label: 'SHIFT HADIR', align: 'center' as const },
        { label: 'OFF / IZIN / SAKIT', align: 'center' as const },
        { label: 'TOTAL INPUT', align: 'center' as const },
      ],
      rows: rows.map((r) => ({ key: r.key, cells: r.cells })),
      footer: [
        period === 'harian' ? 'TOTAL HARIAN' : 'TOTAL BULANAN',
        mpSum.totalBudget,
        mpSum.totalActual,
        rows.reduce((s, r) => s + r.hadir, 0),
        rows.reduce((s, r) => s + r.offIzin, 0),
        rows.reduce((s, r) => s + r.total, 0),
      ],
    };
  }, [isManPower, outletFilter, effectiveToday, dateRange, dateFilter, period, filteredRecords]);

  const overtimeRecapTable = useMemo(() => {
    if (!isOvertime) return null;
    const yr = effectiveToday.getFullYear();
    const mo = effectiveToday.getMonth();
    const monthPrefix = `${yr}-${String(mo + 1).padStart(2, '0')}`;
    const daysInMonth = new Date(yr, mo + 1, 0).getDate();
    const mShort = effectiveToday.toLocaleString('id-ID', { month: 'short' });
    const mLong = effectiveToday.toLocaleString('id-ID', { month: 'long' }).toUpperCase();
    const targetOutlets = outletFilter ? [outletFilter] : [...OUTLETS];
    const currentOtFallback = loadOvertimeSummary(outletFilter, effectiveToday);

    const emptyAbsence = (): CrewAbsenceCounts => ({
      sakit: 0,
      izin: 0,
      alfa: 0,
      resign: 0,
    });

    const addAbsence = (a: CrewAbsenceCounts, b: CrewAbsenceCounts): CrewAbsenceCounts => ({
      sakit: a.sakit + b.sakit,
      izin: a.izin + b.izin,
      alfa: a.alfa + b.alfa,
      resign: a.resign + b.resign,
    });

    const aggregateWeeksForDate = (refDate: Date) => {
      const weekRanges = getOvertimeWeekDateRanges(refDate);
      const weeks = weekRanges.map((wr) => ({
        label: wr.label,
        range: wr.range,
        startISO: wr.startISO,
        endISO: wr.endISO,
        service: 0,
        bar: 0,
        kitchen: 0,
        budget: 0,
        est: 0,
        absence: emptyAbsence(),
        casual: loadCasualExpensesInRange(outletFilter, wr.startISO, wr.endISO),
      }));

      for (const out of targetOutlets) {
        const outOt = outletFilter
          ? loadOvertimeSummary(out, refDate)
          : loadOvertimeSummaryStrict(out, refDate);
        const rate = outOt.rate || 0;
        for (let idx = 0; idx < weeks.length; idx++) {
          const w = outOt.weeks[idx];
          const wr = weekRanges[idx];
          if (!w || !wr) continue;
          const totW = w.service + w.bar + w.kitchen;
          weeks[idx].service += w.service;
          weeks[idx].bar += w.bar;
          weeks[idx].kitchen += w.kitchen;
          weeks[idx].budget += w.budget || 0;
          weeks[idx].est += totW * rate;
          const autoAbs = loadCrewAbsenceInRange(out, wr.startISO, wr.endISO);
          weeks[idx].absence = addAbsence(
            weeks[idx].absence,
            resolveWeekAbsence(w, autoAbs),
          );
        }
      }
      return weeks;
    };

    const calcRecMetrics = (list: SubmissionRecord[], fallbackRate = currentOtFallback.rate) => {
      let hours = 0;
      let cost = 0;
      for (const r of list) {
        const h = parseNumericInput(r.vals?.[1]);
        const rate = parseNumericInput(r.vals?.[2]) || fallbackRate;
        hours += h;
        cost += h * rate;
      }
      return { count: list.length, hours, cost };
    };

    const renderCasualCell = (casual: CasualExpenseSummary, keyPrefix: string) => {
      if (casual.totalNominal <= 0 && casual.count === 0) return '-';
      const tooltip = casual.entries
        .map((e) => `${e.date}: ${e.note} (${formatRupiah(e.nominal)})`)
        .join('\n');
      return (
        <div key={keyPrefix} className="max-w-[200px] text-left" title={tooltip}>
          <div className="font-mono font-bold text-amber-700 tabular-nums whitespace-nowrap">
            {formatRupiah(casual.totalNominal)}
          </div>
          {casual.notes.length > 0 && (
            <div className="truncate text-[10px] font-medium text-slate-500">
              {casual.notes.slice(0, 2).join(', ')}
              {casual.notes.length > 2 ? ` (+${casual.notes.length - 2})` : ''}
            </div>
          )}
        </div>
      );
    };

    const renderCasualFooterCell = (totalNominal: number, totalCount: number, keyStr: string) => {
      if (totalNominal <= 0 && totalCount === 0) return '-';
      return (
        <div key={keyStr} className="text-left whitespace-nowrap">
          <div className="font-mono font-bold text-amber-700 tabular-nums">
            {formatRupiah(totalNominal)}
          </div>
          <div className="text-[10px] font-semibold text-slate-500">
            {totalCount} transaksi casual
          </div>
        </div>
      );
    };

    if (!dateRange && !dateFilter && period === 'mingguan') {
      const aggWeeks = aggregateWeeksForDate(effectiveToday);
      const showOutletCol = !outletFilter;
      const rows = aggWeeks.map((w, idx) => {
        const totH = w.service + w.bar + w.kitchen;
        const sisa = w.budget - w.est;
        const absDetails = loadNonOffAbsenceDetailsInRange(
          outletFilter,
          w.startISO,
          w.endISO,
        );
        const rowKey = `ot-wk-${idx}`;
        const labelNode = (
          <span className="inline-flex items-center gap-1.5">
            <span>
              {w.label} ({w.range})
            </span>
            {absDetails.length > 0 && (
              <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[9px] font-bold text-amber-800">
                {absDetails.length} absen
              </span>
            )}
          </span>
        );
        return {
          key: rowKey,
          cells: [
            labelNode,
            `${w.service} Jam`,
            `${w.bar} Jam`,
            `${w.kitchen} Jam`,
            `${totH} Jam`,
            formatRupiah(w.budget),
            formatRupiah(w.est),
            sisa < 0 ? `-${formatRupiah(Math.abs(sisa))}` : formatRupiah(sisa),
            w.absence.sakit,
            w.absence.izin,
            w.absence.alfa,
            w.absence.resign,
            renderCasualCell(w.casual, `ot-wk-cas-${idx}`),
          ],
          w,
          totH,
          sisa,
          absDetails,
        };
      });
      const totSvc = rows.reduce((s, r) => s + r.w.service, 0);
      const totBar = rows.reduce((s, r) => s + r.w.bar, 0);
      const totKit = rows.reduce((s, r) => s + r.w.kitchen, 0);
      const totH = rows.reduce((s, r) => s + r.totH, 0);
      const totB = rows.reduce((s, r) => s + r.w.budget, 0);
      const totE = rows.reduce((s, r) => s + r.w.est, 0);
      const totS = totB - totE;
      const totSakit = rows.reduce((s, r) => s + r.w.absence.sakit, 0);
      const totIzin = rows.reduce((s, r) => s + r.w.absence.izin, 0);
      const totAlfa = rows.reduce((s, r) => s + r.w.absence.alfa, 0);
      const totResign = rows.reduce((s, r) => s + r.w.absence.resign, 0);
      const totCasNom = rows.reduce((s, r) => s + r.w.casual.totalNominal, 0);
      const totCasCnt = rows.reduce((s, r) => s + r.w.casual.count, 0);
      return {
        title: 'REKAP OVERTIME MINGGUAN (CUT OFF 26 – 25)',
        headers: [
          { label: 'MINGGU (CUT OFF)', align: 'left' as const },
          { label: 'SERVICE', align: 'center' as const },
          { label: 'BAR', align: 'center' as const },
          { label: 'KITCHEN', align: 'center' as const },
          { label: 'TOTAL JAM', align: 'center' as const },
          { label: 'BUDGET OT' },
          { label: 'ESTIMASI BIAYA' },
          { label: 'SISA / VARIAN' },
          { label: 'SAKIT', align: 'center' as const },
          { label: 'IZIN', align: 'center' as const },
          { label: 'ALFA', align: 'center' as const },
          { label: 'RESIGN', align: 'center' as const },
          { label: 'CASUAL (PATTY CASH)', align: 'left' as const },
        ],
        rows: rows.map((r) => ({
          key: r.key,
          cells: r.cells,
          expandable: true,
          expanded: Boolean(expandedOtRows[r.key]),
          onToggleExpand: () =>
            setExpandedOtRows((prev) => ({
              ...prev,
              [r.key]: !prev[r.key],
            })),
          expandedContent: (
            <AbsenceDateRecapPanel
              items={r.absDetails}
              periodLabel={`${r.w.label} (${r.w.range})`}
              showOutlet={showOutletCol}
            />
          ),
        })),
        footer: [
          'TOTAL MINGGUAN',
          `${totSvc} Jam`,
          `${totBar} Jam`,
          `${totKit} Jam`,
          `${totH} Jam`,
          formatRupiah(totB),
          formatRupiah(totE),
          totS < 0 ? `-${formatRupiah(Math.abs(totS))}` : formatRupiah(totS),
          totSakit,
          totIzin,
          totAlfa,
          totResign,
          renderCasualFooterCell(totCasNom, totCasCnt, 'ot-wk-cas-foot'),
        ],
      };
    }

    if (!dateRange && !dateFilter && period === 'tahunan') {
      const calcMonthTotal = (targetYr: number, mIdx: number) => {
        const prefix = `${targetYr}-${String(mIdx + 1).padStart(2, '0')}`;
        const monthRef = new Date(targetYr, mIdx, 15);
        const aggWeeks = aggregateWeeksForDate(monthRef);
        const service = aggWeeks.reduce((s, w) => s + w.service, 0);
        const bar = aggWeeks.reduce((s, w) => s + w.bar, 0);
        const kitchen = aggWeeks.reduce((s, w) => s + w.kitchen, 0);
        const budget = aggWeeks.reduce((s, w) => s + w.budget, 0);
        const weeklyHours = service + bar + kitchen;
        const weeklyCost = aggWeeks.reduce((s, w) => s + w.est, 0);
        const absence = aggWeeks.reduce(
          (acc, w) => addAbsence(acc, w.absence),
          emptyAbsence(),
        );
        const legacy = calcRecMetrics(
          scopedMenuRecords.filter((r) => r.date?.startsWith(prefix)),
          loadOvertimeSummary(outletFilter, monthRef).rate,
        );
        const lastDay = new Date(targetYr, mIdx + 1, 0).getDate();
        const casual = loadCasualExpensesInRange(
          outletFilter,
          `${prefix}-01`,
          `${prefix}-${String(lastDay).padStart(2, '0')}`,
        );
        const hours = weeklyHours + legacy.hours;
        const cost = weeklyCost + legacy.cost;
        const sisa = budget - cost;
        const cutOffStart = aggWeeks[0]?.startISO ?? `${prefix}-01`;
        const cutOffEnd = aggWeeks[aggWeeks.length - 1]?.endISO ?? `${prefix}-${String(lastDay).padStart(2, '0')}`;
        const absDetails = loadNonOffAbsenceDetailsInRange(
          outletFilter,
          cutOffStart,
          cutOffEnd,
        );
        return {
          service,
          bar,
          kitchen,
          hours,
          budget,
          cost,
          sisa,
          absence,
          casual,
          absDetails,
          cutOffStart,
          cutOffEnd,
        };
      };

      const showOutletCol = !outletFilter;
      const rows = MONTH_NAMES_ID.map((monthName, mIdx) => {
        const m = calcMonthTotal(yr, mIdx);
        return {
          key: `ot-yr-${mIdx}`,
          monthName,
          ...m,
        };
      });
      const prevDecCost = calcMonthTotal(yr - 1, 11).cost;
      const latestMom = computeLatestActiveMomDelta(
        rows.map((r) => r.cost),
        {
          prevYearDec: prevDecCost > 0 ? prevDecCost : null,
          maxMonthIdx: effectiveToday.getMonth(),
        },
      );
      const totSvc = rows.reduce((s, r) => s + r.service, 0);
      const totBar = rows.reduce((s, r) => s + r.bar, 0);
      const totKit = rows.reduce((s, r) => s + r.kitchen, 0);
      const totHours = rows.reduce((s, r) => s + r.hours, 0);
      const totBudget = rows.reduce((s, r) => s + r.budget, 0);
      const totCost = rows.reduce((s, r) => s + r.cost, 0);
      const totSisa = totBudget - totCost;
      const totSakit = rows.reduce((s, r) => s + r.absence.sakit, 0);
      const totIzin = rows.reduce((s, r) => s + r.absence.izin, 0);
      const totAlfa = rows.reduce((s, r) => s + r.absence.alfa, 0);
      const totResign = rows.reduce((s, r) => s + r.absence.resign, 0);
      const totCasNom = rows.reduce((s, r) => s + r.casual.totalNominal, 0);
      const totCasCnt = rows.reduce((s, r) => s + r.casual.count, 0);

      return {
        title: `REKAP OVERTIME TAHUNAN (${yr})`,
        headers: [
          { label: 'BULAN', align: 'left' as const },
          { label: 'SERVICE', align: 'center' as const },
          { label: 'BAR', align: 'center' as const },
          { label: 'KITCHEN', align: 'center' as const },
          { label: 'TOTAL JAM', align: 'center' as const },
          { label: 'BUDGET OT' },
          { label: 'ESTIMASI BIAYA' },
          { label: 'SISA / VARIAN' },
          { label: 'SAKIT', align: 'center' as const },
          { label: 'IZIN', align: 'center' as const },
          { label: 'ALFA', align: 'center' as const },
          { label: 'RESIGN', align: 'center' as const },
          { label: 'CASUAL (PATTY CASH)', align: 'left' as const },
          { label: 'VS BULAN LALU' },
        ],
        rows: rows.map((r, mIdx) => {
          const prevVal =
            mIdx === 0
              ? prevDecCost > 0
                ? prevDecCost
                : null
              : rows[mIdx - 1].cost;
          return {
            key: r.key,
            cells: [
              <span key={`ot-yr-lbl-${mIdx}`} className="inline-flex items-center gap-1.5">
                <span>{r.monthName}</span>
                {r.absDetails.length > 0 && (
                  <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[9px] font-bold text-amber-800">
                    {r.absDetails.length} absen
                  </span>
                )}
              </span>,
              `${r.service} Jam`,
              `${r.bar} Jam`,
              `${r.kitchen} Jam`,
              `${r.hours} Jam`,
              formatRupiah(r.budget),
              formatRupiah(r.cost),
              r.sisa < 0 ? `-${formatRupiah(Math.abs(r.sisa))}` : formatRupiah(r.sisa),
              r.absence.sakit,
              r.absence.izin,
              r.absence.alfa,
              r.absence.resign,
              renderCasualCell(r.casual, `ot-yr-cas-${mIdx}`),
              <MomGrowthBadge
                key={`ot-mom-${mIdx}`}
                current={r.cost}
                previous={prevVal}
                invertColor
                isFutureEmpty={mIdx > effectiveToday.getMonth() && r.cost === 0}
                prevLabel={mIdx === 0 ? `Des ${yr - 1}` : rows[mIdx - 1].monthName}
              />,
            ],
            expandable: true,
            expanded: Boolean(expandedOtRows[r.key]),
            onToggleExpand: () =>
              setExpandedOtRows((prev) => ({
                ...prev,
                [r.key]: !prev[r.key],
              })),
            expandedContent: (
              <AbsenceDateRecapPanel
                items={r.absDetails}
                periodLabel={`${r.monthName} ${yr} (${r.cutOffStart} s/d ${r.cutOffEnd})`}
                showOutlet={showOutletCol}
              />
            ),
          };
        }),
        footer: [
          `TOTAL ${yr}`,
          `${totSvc} Jam`,
          `${totBar} Jam`,
          `${totKit} Jam`,
          `${totHours} Jam`,
          formatRupiah(totBudget),
          formatRupiah(totCost),
          totSisa < 0 ? `-${formatRupiah(Math.abs(totSisa))}` : formatRupiah(totSisa),
          totSakit,
          totIzin,
          totAlfa,
          totResign,
          renderCasualFooterCell(totCasNom, totCasCnt, 'ot-yr-cas-foot'),
          <span
            key="ot-yr-foot-mom"
            className={`font-mono font-bold ${getMomColorClass(latestMom.delta, true)}`}
          >
            {latestMom.label}
          </span>,
        ],
      };
    }

    const maxDay =
      !dateRange && !dateFilter && period === 'harian'
        ? Math.max(1, effectiveToday.getDate())
        : daysInMonth;
    const showOutletCol = !outletFilter;
    const rows = [];
    for (let d = 1; d <= maxDay; d++) {
      const iso = `${monthPrefix}-${String(d).padStart(2, '0')}`;
      if (dateRange && !matchesReportDateRange(iso, dateRange)) continue;
      if (dateFilter && iso !== dateFilter) continue;
      const m = calcRecMetrics(filteredRecords.filter((r) => r.date === iso));
      const absence = loadCrewAbsenceInRange(outletFilter, iso, iso);
      const casual = loadCasualExpensesInRange(outletFilter, iso, iso);
      const absDetails = loadNonOffAbsenceDetailsInRange(outletFilter, iso, iso);
      const dayLabel = `${String(d).padStart(2, '0')} ${mShort}`;
      rows.push({
        key: `ot-day-${iso}`,
        dayLabel,
        iso,
        absDetails,
        cells: [
          <span key={`ot-day-lbl-${iso}`} className="inline-flex items-center gap-1.5">
            <span>{dayLabel}</span>
            {absDetails.length > 0 && (
              <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[9px] font-bold text-amber-800">
                {absDetails.length} absen
              </span>
            )}
          </span>,
          m.count,
          `${m.hours} Jam`,
          formatRupiah(m.cost),
          absence.sakit,
          absence.izin,
          absence.alfa,
          absence.resign,
          renderCasualCell(casual, `ot-day-cas-${iso}`),
        ],
        ...m,
        absence,
        casual,
      });
    }
    const totSakit = rows.reduce((s, r) => s + r.absence.sakit, 0);
    const totIzin = rows.reduce((s, r) => s + r.absence.izin, 0);
    const totAlfa = rows.reduce((s, r) => s + r.absence.alfa, 0);
    const totResign = rows.reduce((s, r) => s + r.absence.resign, 0);
    const totCasNom = rows.reduce((s, r) => s + r.casual.totalNominal, 0);
    const totCasCnt = rows.reduce((s, r) => s + r.casual.count, 0);
    return {
      title:
        period === 'harian'
          ? `REKAP OVERTIME HARIAN (1 s/d ${maxDay} ${mShort.toUpperCase()} ${yr})`
          : `REKAP OVERTIME BULANAN (${mLong} ${yr})`,
      headers: [
        { label: 'TANGGAL', align: 'left' as const },
        { label: 'JUMLAH DATA', align: 'center' as const },
        { label: 'TOTAL JAM LEMBUR', align: 'center' as const },
        { label: 'ESTIMASI BIAYA' },
        { label: 'SAKIT', align: 'center' as const },
        { label: 'IZIN', align: 'center' as const },
        { label: 'ALFA', align: 'center' as const },
        { label: 'RESIGN', align: 'center' as const },
        { label: 'CASUAL (PATTY CASH)', align: 'left' as const },
      ],
      rows: rows.map((r) => ({
        key: r.key,
        cells: r.cells,
        expandable: true,
        expanded: Boolean(expandedOtRows[r.key]),
        onToggleExpand: () =>
          setExpandedOtRows((prev) => ({
            ...prev,
            [r.key]: !prev[r.key],
          })),
        expandedContent: (
          <AbsenceDateRecapPanel
            items={r.absDetails}
            periodLabel={`${r.dayLabel} ${yr}`}
            showOutlet={showOutletCol}
          />
        ),
      })),
      footer: [
        period === 'harian' ? 'TOTAL HARIAN' : 'TOTAL BULANAN',
        rows.reduce((s, r) => s + r.count, 0),
        `${rows.reduce((s, r) => s + r.hours, 0)} Jam`,
        formatRupiah(rows.reduce((s, r) => s + r.cost, 0)),
        totSakit,
        totIzin,
        totAlfa,
        totResign,
        renderCasualFooterCell(totCasNom, totCasCnt, 'ot-day-cas-foot'),
      ],
    };
  }, [isOvertime, outletFilter, effectiveToday, dateRange, dateFilter, period, filteredRecords, scopedMenuRecords, otSyncTick, expandedOtRows]);

  const reservasiSummaryData = useMemo(() => {
    if (!isReservasi) return null;
    let totalCount = 0;
    let totalPax = 0;
    let lunchCount = 0;
    let lunchPax = 0;
    let dinnerCount = 0;
    let dinnerPax = 0;
    let smokingCount = 0;
    let smokingPax = 0;
    let nonSmokingCount = 0;
    let nonSmokingPax = 0;
    let salesManagerCount = 0;
    let salesManagerPax = 0;
    let regularCount = 0;
    let regularPax = 0;

    for (const r of filteredRecords) {
      if (getReservasiStatus(r) === 'cancel') continue;
      const vals = r.vals ?? [];
      const pax = parseNumericInput(vals[3]);
      const waktuKind = classifyWaktuReservasi(vals[2], vals[7]);
      const areaStr = (vals[4] ?? '').trim().toLowerCase();
      const isNonSmoking = areaStr.includes('non');
      const isSmoking = areaStr !== '' && !isNonSmoking && areaStr.includes('smoking');
      const kategoriLower = (vals[13] ?? '').trim().toLowerCase();

      totalCount += 1;
      totalPax += pax;
      if (waktuKind === 'lunch') {
        lunchCount += 1;
        lunchPax += pax;
      } else if (waktuKind === 'dinner') {
        dinnerCount += 1;
        dinnerPax += pax;
      }
      if (isSmoking) {
        smokingCount += 1;
        smokingPax += pax;
      } else if (isNonSmoking) {
        nonSmokingCount += 1;
        nonSmokingPax += pax;
      }
      if (kategoriLower.includes('sales')) {
        salesManagerCount += 1;
        salesManagerPax += pax;
      } else if (kategoriLower.includes('regular') || kategoriLower === 'reguler') {
        regularCount += 1;
        regularPax += pax;
      }
    }

    return {
      totalCount,
      totalPax,
      lunchCount,
      lunchPax,
      dinnerCount,
      dinnerPax,
      smokingCount,
      smokingPax,
      nonSmokingCount,
      nonSmokingPax,
      salesManagerCount,
      salesManagerPax,
      regularCount,
      regularPax,
    };
  }, [isReservasi, filteredRecords]);

  const reservasiRecapTable = useMemo(() => {
    if (!isReservasi) return null;
    const yr = effectiveToday.getFullYear();
    const mo = effectiveToday.getMonth();
    const monthPrefix = `${yr}-${String(mo + 1).padStart(2, '0')}`;
    const daysInMonth = new Date(yr, mo + 1, 0).getDate();
    const mShort = effectiveToday.toLocaleString('id-ID', { month: 'short' });
    const mLong = effectiveToday.toLocaleString('id-ID', { month: 'long' }).toUpperCase();

    const calcResMetrics = (list: SubmissionRecord[]) => {
      let count = 0;
      let totalPax = 0;
      let lunchCount = 0;
      let lunchPax = 0;
      let dinnerCount = 0;
      let dinnerPax = 0;
      let smokingPax = 0;
      let nonSmokingPax = 0;

      for (const r of list) {
        if (getReservasiStatus(r) === 'cancel') continue;
        const vals = r.vals ?? [];
        const pax = parseNumericInput(vals[3]);
        const waktuKind = classifyWaktuReservasi(vals[2], vals[7]);
        const areaStr = (vals[4] ?? '').trim().toLowerCase();
        const isNonSmoking = areaStr.includes('non');
        const isSmoking = areaStr !== '' && !isNonSmoking && areaStr.includes('smoking');

        count += 1;
        totalPax += pax;
        if (waktuKind === 'lunch') {
          lunchCount += 1;
          lunchPax += pax;
        } else if (waktuKind === 'dinner') {
          dinnerCount += 1;
          dinnerPax += pax;
        }
        if (isSmoking) smokingPax += pax;
        else if (isNonSmoking) nonSmokingPax += pax;
      }

      return {
        count,
        totalPax,
        lunchCount,
        lunchPax,
        dinnerCount,
        dinnerPax,
        smokingPax,
        nonSmokingPax,
        cells: [
          count,
          lunchCount > 0 || lunchPax > 0 ? `${lunchCount} / ${lunchPax} Pax` : '-',
          dinnerCount > 0 || dinnerPax > 0 ? `${dinnerCount} / ${dinnerPax} Pax` : '-',
          smokingPax > 0 ? `${smokingPax} Pax` : '-',
          nonSmokingPax > 0 ? `${nonSmokingPax} Pax` : '-',
          totalPax > 0 ? `${totalPax} Pax` : '-',
        ],
      };
    };

    const metricHeaders = [
      { label: 'JML RESERVASI', align: 'center' as const },
      { label: 'LUNCH (RES / PAX)', align: 'center' as const },
      { label: 'DINNER (RES / PAX)', align: 'center' as const },
      { label: 'SMOKING (PAX)', align: 'center' as const },
      { label: 'NON SMOKING (PAX)', align: 'center' as const },
      { label: 'TOTAL COVER', align: 'center' as const },
    ];

    const buildFooter = (
      label: string,
      items: Array<ReturnType<typeof calcResMetrics>>,
    ) => {
      const sum = (fn: (i: ReturnType<typeof calcResMetrics>) => number) =>
        items.reduce((s, it) => s + fn(it), 0);
      const totCnt = sum((i) => i.count);
      const totLC = sum((i) => i.lunchCount);
      const totLP = sum((i) => i.lunchPax);
      const totDC = sum((i) => i.dinnerCount);
      const totDP = sum((i) => i.dinnerPax);
      const totSm = sum((i) => i.smokingPax);
      const totNs = sum((i) => i.nonSmokingPax);
      const totPx = sum((i) => i.totalPax);
      return [
        label,
        totCnt,
        `${totLC} / ${totLP} Pax`,
        `${totDC} / ${totDP} Pax`,
        `${totSm} Pax`,
        `${totNs} Pax`,
        `${totPx} Pax`,
      ];
    };

    if (!dateRange && !dateFilter && period === 'tahunan') {
      const prevDecPax = calcResMetrics(
        scopedMenuRecords.filter((r) => r.date?.startsWith(`${yr - 1}-12`)),
      ).totalPax;
      const items = MONTH_NAMES_ID.map((monthName, mIdx) => {
        const prefix = `${yr}-${String(mIdx + 1).padStart(2, '0')}`;
        const dayRecords = filteredRecords.filter((r) =>
          r.date?.startsWith(prefix),
        );
        const m = calcResMetrics(dayRecords);
        return {
          key: `res-yr-${mIdx}`,
          label: monthName,
          dayRecords,
          ...m,
        };
      });
      const latestMom = computeLatestActiveMomDelta(
        items.map((i) => i.totalPax),
        {
          prevYearDec: prevDecPax > 0 ? prevDecPax : null,
          maxMonthIdx: effectiveToday.getMonth(),
        },
      );
      return {
        title: `REKAP RESERVASI TAHUNAN (${yr})`,
        headers: [
          { label: 'BULAN', align: 'left' as const },
          ...metricHeaders,
          { label: 'VS BULAN LALU' },
        ],
        items: items.map((it, mIdx) => {
          const prevVal =
            mIdx === 0
              ? prevDecPax > 0
                ? prevDecPax
                : null
              : items[mIdx - 1].totalPax;
          return {
            ...it,
            cells: [
              ...it.cells,
              <MomGrowthBadge
                key={`res-mom-${mIdx}`}
                current={it.totalPax}
                previous={prevVal}
                isFutureEmpty={mIdx > effectiveToday.getMonth() && it.totalPax === 0}
                prevLabel={mIdx === 0 ? `Des ${yr - 1}` : items[mIdx - 1].label}
              />,
            ] as ReactNode[],
          };
        }),
        footer: [
          ...buildFooter(`TOTAL ${yr}`, items),
          <span
            key="res-yr-foot-mom"
            className={`font-mono font-bold ${getMomColorClass(latestMom.delta)}`}
          >
            {latestMom.label}
          </span>,
        ] as ReactNode[],
      };
    }

    if (!dateRange && !dateFilter && period === 'mingguan') {
      const items = getMonthWeekRanges(effectiveToday).map((wk) => {
        const dayRecords = filteredRecords.filter(
          (r) => getMonthWeekNumber(r.date) === wk.weekNum,
        );
        const m = calcResMetrics(dayRecords);
        return {
          key: `res-wk-${wk.weekNum}`,
          label: `${wk.label} (${wk.rangeLabel})`,
          dayRecords,
          ...m,
        };
      });
      return {
        title: `REKAP RESERVASI WEEKLY (WEEK 1 – WEEK 4 · ${mLong})`,
        headers: [{ label: 'WEEK', align: 'left' as const }, ...metricHeaders],
        items,
        footer: buildFooter('TOTAL WEEKLY', items),
      };
    }

    const items: Array<
      {
        key: string;
        label: string;
        dayRecords: SubmissionRecord[];
      } & ReturnType<typeof calcResMetrics>
    > = [];
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = `${monthPrefix}-${String(d).padStart(2, '0')}`;
      if (dateRange && !matchesReportDateRange(iso, dateRange)) continue;
      if (dateFilter && iso !== dateFilter) continue;
      const dt = new Date(yr, mo, d);
      const dayEn = dt.toLocaleDateString('en-US', { weekday: 'short' });
      const dayRecords = filteredRecords.filter((r) => r.date === iso);
      const m = calcResMetrics(dayRecords);
      items.push({
        key: `res-day-${iso}`,
        label: `${String(d).padStart(2, '0')} ${mShort} (${dayEn})`,
        dayRecords,
        ...m,
      });
    }
    return {
      title:
        period === 'harian'
          ? `REKAP RESERVASI HARIAN (${mLong} ${yr})`
          : `REKAP RESERVASI BULANAN (${mLong} ${yr})`,
      headers: [{ label: 'TANGGAL', align: 'left' as const }, ...metricHeaders],
      items,
      footer: buildFooter(
        period === 'harian' ? 'TOTAL HARIAN' : 'TOTAL BULANAN',
        items,
      ),
    };
  }, [isReservasi, effectiveToday, dateRange, dateFilter, period, filteredRecords]);

  const genericPeriodRecap = useMemo(() => {
    if (
      isPattyCash ||
      isSpecialMenu ||
      isDailyRevenue ||
      isGsi ||
      isGoogleReview ||
      isManPower ||
      isOvertime ||
      isLostFound ||
      isMenuStrategi ||
      isMenuProjection ||
      isQualityAssurance ||
      isListAsset ||
      isCompetencyTest ||
      isManagerTableVisit ||
      isOperationalIssue ||
      isGuestComplaintReport ||
      isMtdBudgetMenu ||
      isReservasi
    ) {
      return null;
    }
    const yr = effectiveToday.getFullYear();
    const mo = effectiveToday.getMonth();
    const monthPrefix = `${yr}-${String(mo + 1).padStart(2, '0')}`;
    const daysInMonth = new Date(yr, mo + 1, 0).getDate();
    const mShort = effectiveToday.toLocaleString('id-ID', { month: 'short' });
    const mLong = effectiveToday.toLocaleString('id-ID', { month: 'long' }).toUpperCase();

    const buildMetricsCells = (list: SubmissionRecord[]) => {
      if (menu.id === 'operationalIssue') {
        let openCnt = 0;
        let closedCnt = 0;
        for (const r of list) {
          const st = (r.vals?.[2] ?? '').trim().toLowerCase();
          if (st.includes('closed')) closedCnt += 1;
          else openCnt += 1;
        }
        return {
          cells: [list.length, openCnt, closedCnt],
          nums: [list.length, openCnt, closedCnt],
        };
      }
      if (menu.id === 'menuStrategi') {
        const tgt = list.reduce((s, r) => s + parseNumericInput(r.vals?.[0]), 0);
        const act = list.reduce((s, r) => s + parseNumericInput(r.vals?.[1]), 0);
        const ach = tgt > 0 ? `${((act / tgt) * 100).toFixed(1)}%` : '-';
        return {
          cells: [list.length, tgt > 0 ? formatRupiah(tgt) : '-', act > 0 ? formatRupiah(act) : '-', ach],
          nums: [list.length, tgt, act],
        };
      }
      if (menu.id === 'energyCost') {
        const usage = list.reduce((s, r) => {
          const diff = parseNumericInput(r.vals?.[2]) - parseNumericInput(r.vals?.[1]);
          return s + (diff > 0 ? diff : 0);
        }, 0);
        const cost = list.reduce((s, r) => s + parseNumericInput(r.vals?.[3]), 0);
        return {
          cells: [list.length, usage > 0 ? usage.toLocaleString('id-ID') : '-', cost > 0 ? formatRupiah(cost) : '-'],
          nums: [list.length, usage, cost],
        };
      }
      const priceLookup = buildMenuBasePriceLookup();
      const nominal = list.reduce(
        (s, r) =>
          s +
          (isSpecialMenuWithTax(menu.id)
            ? getSpecialMenuRecordNominal(r, priceLookup)
            : parseNumericInput(r.vals?.[2])),
        0,
      );
      return {
        cells: [list.length, nominal > 0 ? formatRupiah(nominal) : '-'],
        nums: [list.length, nominal],
      };
    };

    const metricHeaders: Array<{ label: string; align?: 'left' | 'right' | 'center' }> =
      menu.id === 'operationalIssue'
        ? [
            { label: 'JUMLAH ISSUE', align: 'center' },
            { label: 'OPEN', align: 'center' },
            { label: 'CLOSED', align: 'center' },
          ]
        : menu.id === 'menuStrategi'
          ? [
              { label: 'JUMLAH DATA', align: 'center' },
              { label: 'TOTAL TARGET' },
              { label: 'TOTAL ACTUAL' },
              { label: 'ACH', align: 'center' },
            ]
          : menu.id === 'energyCost'
            ? [
                { label: 'JUMLAH DATA', align: 'center' },
                { label: 'TOTAL PEMAKAIAN' },
                { label: 'TOTAL BIAYA' },
              ]
            : [
                { label: 'JUMLAH DATA', align: 'center' },
                { label: 'TOTAL NOMINAL' },
              ];

    const buildFooter = (label: string, allNums: number[][]) => {
      const sumCol = (ci: number) => allNums.reduce((s, n) => s + (n[ci] ?? 0), 0);
      if (menu.id === 'operationalIssue') {
        return [label, sumCol(0), sumCol(1), sumCol(2)];
      }
      if (menu.id === 'menuStrategi') {
        const t = sumCol(1);
        const a = sumCol(2);
        return [label, sumCol(0), formatRupiah(t), formatRupiah(a), t > 0 ? `${((a / t) * 100).toFixed(1)}%` : '-'];
      }
      if (menu.id === 'energyCost') {
        return [label, sumCol(0), sumCol(1).toLocaleString('id-ID'), formatRupiah(sumCol(2))];
      }
      return [label, sumCol(0), formatRupiah(sumCol(1))];
    };

    if (!dateRange && !dateFilter && period === 'tahunan') {
      const items = MONTH_NAMES_ID.map((monthName, mIdx) => {
        const prefix = `${yr}-${String(mIdx + 1).padStart(2, '0')}`;
        const m = buildMetricsCells(filteredRecords.filter((r) => r.date?.startsWith(prefix)));
        return { key: `gen-yr-${mIdx}`, label: monthName, ...m };
      });
      const metricIdx =
        menu.id === 'operationalIssue'
          ? 0
          : menu.id === 'menuStrategi' || menu.id === 'energyCost'
            ? 2
            : 1;
      const invertGen =
        menu.id === 'operationalIssue' ||
        menu.id === 'energyCost' ||
        menu.id === 'voidBill' ||
        menu.id === 'thirdParty' ||
        menu.id === 'guestComplaintReport';
      const prevDecNums = buildMetricsCells(
        scopedMenuRecords.filter((r) => r.date?.startsWith(`${yr - 1}-12`)),
      ).nums;
      const prevDecVal = prevDecNums[metricIdx] ?? 0;
      const latestMom = computeLatestActiveMomDelta(
        items.map((i) => i.nums[metricIdx] ?? 0),
        {
          prevYearDec: prevDecVal > 0 ? prevDecVal : null,
          maxMonthIdx: effectiveToday.getMonth(),
        },
      );
      return {
        title: `REKAP TAHUNAN ${menu.label} (${yr})`,
        headers: [
          { label: 'BULAN', align: 'left' as const },
          ...metricHeaders,
          { label: 'VS BULAN LALU' },
        ],
        rows: items.map((i, mIdx) => {
          const curVal = i.nums[metricIdx] ?? 0;
          const prevVal =
            mIdx === 0
              ? prevDecVal > 0
                ? prevDecVal
                : null
              : (items[mIdx - 1].nums[metricIdx] ?? 0);
          return {
            key: i.key,
            cells: [
              i.label,
              ...i.cells,
              <MomGrowthBadge
                key={`gen-mom-${mIdx}`}
                current={curVal}
                previous={prevVal}
                invertColor={invertGen}
                isFutureEmpty={mIdx > effectiveToday.getMonth() && curVal === 0}
                prevLabel={mIdx === 0 ? `Des ${yr - 1}` : items[mIdx - 1].label}
              />,
            ],
          };
        }),
        footer: [
          ...buildFooter(`TOTAL ${yr}`, items.map((i) => i.nums)),
          <span
            key="gen-yr-foot-mom"
            className={`font-mono font-bold ${getMomColorClass(latestMom.delta, invertGen)}`}
          >
            {latestMom.label}
          </span>,
        ],
      };
    }

    if (!dateRange && !dateFilter && period === 'mingguan') {
      const items = getMonthWeekRanges(effectiveToday).map((wk) => {
        const m = buildMetricsCells(
          filteredRecords.filter((r) => getMonthWeekNumber(r.date) === wk.weekNum),
        );
        return { key: `gen-wk-${wk.weekNum}`, label: `${wk.label} (${wk.rangeLabel})`, ...m };
      });
      return {
        title: `REKAP MINGGUAN ${menu.label} (WEEK 1 – WEEK 4 · ${mLong})`,
        headers: [{ label: 'MINGGU', align: 'left' as const }, ...metricHeaders],
        rows: items.map((i) => ({ key: i.key, cells: [i.label, ...i.cells] })),
        footer: buildFooter('TOTAL MINGGUAN', items.map((i) => i.nums)),
      };
    }

    const maxDay =
      !dateRange && !dateFilter && period === 'harian'
        ? Math.max(1, effectiveToday.getDate())
        : daysInMonth;
    const items: Array<{ key: string; label: string; cells: Array<string | number>; nums: number[] }> = [];
    for (let d = 1; d <= maxDay; d++) {
      const iso = `${monthPrefix}-${String(d).padStart(2, '0')}`;
      if (dateRange && !matchesReportDateRange(iso, dateRange)) continue;
      if (dateFilter && iso !== dateFilter) continue;
      const m = buildMetricsCells(filteredRecords.filter((r) => r.date === iso));
      items.push({ key: `gen-day-${iso}`, label: `${String(d).padStart(2, '0')} ${mShort}`, ...m });
    }
    return {
      title:
        period === 'harian'
          ? `REKAP HARIAN ${menu.label} (1 s/d ${maxDay} ${mShort.toUpperCase()} ${yr})`
          : `REKAP BULANAN ${menu.label} (${mLong} ${yr})`,
      headers: [{ label: 'TANGGAL', align: 'left' as const }, ...metricHeaders],
      rows: items.map((i) => ({ key: i.key, cells: [i.label, ...i.cells] })),
      footer: buildFooter(period === 'harian' ? 'TOTAL HARIAN' : 'TOTAL BULANAN', items.map((i) => i.nums)),
    };
  }, [
    isPattyCash,
    isSpecialMenu,
    isDailyRevenue,
    isGsi,
    isGoogleReview,
    isManPower,
    isOvertime,
    isLostFound,
    isMenuStrategi,
    isMenuProjection,
    isQualityAssurance,
    isListAsset,
    isCompetencyTest,
    isManagerTableVisit,
    isOperationalIssue,
    isGuestComplaintReport,
    isMtdBudgetMenu,
    isReservasi,
    effectiveToday,
    dateRange,
    dateFilter,
    period,
    filteredRecords,
    menu.id,
    menu.label,
  ]);

  const dailyReportDetail = useMemo(() => {
    if (!isDailyRevenue) return null;
    const effectiveToday = getTodayDateISO(
      resolveEffectiveTodayDate(now, dateRange, dateFilter),
    );
    const targetDate = dateRange
      ? dateRange.start === dateRange.end
        ? effectiveToday
        : `${effectiveToday} (${dateRange.start} s/d ${dateRange.end})`
      : dateFilter || effectiveToday;
    const targetMonthPrefix = effectiveToday.slice(0, 7);
    const targetRecords = filteredRecords.filter(
      (r) => r.date === effectiveToday,
    );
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
    const ceoNameSet = new Set<string>();
    let discInvestor = 0;
    const investorByName = new Map<string, number>();
    let discMega = 0;
    let discDBS = 0;
    let discMember = 0;
    let discSatisfaction = 0;
    let discBank = 0;
    const bankByName = new Map<string, { amount: number; cover: number }>();
    let discBackup = 0;
    const backupByName = new Map<string, number>();
    let grab = 0;
    let gofood = 0;
    let takeaway = 0;

    const breakdownRecords =
      dateRange && dateRange.start !== dateRange.end
        ? filteredRecords
        : dateRange || dateFilter
          ? targetRecords
          : filteredRecords;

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
      const bd = extractDailyRevenueDiscountBreakdown(r);

      discCeo += bd.ceo;
      if (bd.ceo > 0) ceoNameSet.add(bd.ceoRecipient);

      discInvestor += bd.investor;
      for (const invItem of bd.investorItems) {
        if (invItem.amount > 0) {
          const normKey = invItem.name.trim().replace(/\s+/g, ' ').toLowerCase();
          const existingKey = Array.from(investorByName.keys()).find(
            (k) => k.trim().replace(/\s+/g, ' ').toLowerCase() === normKey,
          );
          const mapKey = existingKey ?? invItem.name;
          investorByName.set(
            mapKey,
            (investorByName.get(mapKey) ?? 0) + invItem.amount,
          );
        }
      }

      discMega += bd.mega;
      discDBS += bd.dbs;
      discMember += bd.justusMember;

      discSatisfaction += parseNumericInput(vals[51]);
      discBank += bd.bankDiscountTotal;
      for (const bk of bd.bankDiscounts) {
        if (bk.discClosing > 0 || bk.coverClosing > 0 || bk.hasDiscLunch || bk.hasDiscClosing) {
          const normKey = bk.bankName.trim().replace(/\s+/g, ' ').toLowerCase();
          const existingKey = Array.from(bankByName.keys()).find(
            (k) => k.trim().replace(/\s+/g, ' ').toLowerCase() === normKey,
          );
          const mapKey = existingKey ?? bk.bankName;
          const prev = bankByName.get(mapKey) ?? { amount: 0, cover: 0 };
          bankByName.set(mapKey, {
            amount: prev.amount + bk.discClosing,
            cover: prev.cover + bk.coverClosing,
          });
        }
      }

      discBackup += bd.backupDiscountTotal;
      for (const bItem of bd.backupDiscounts) {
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

    const csPriceLookup = buildMenuBasePriceLookup();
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
            .reduce(
              (sum, r) => sum + getSpecialMenuRecordNominal(r, csPriceLookup),
              0,
            );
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
      discBank +
      discBackup;
    const ceoNames = Array.from(ceoNameSet);
    const investorItems = Array.from(investorByName.entries()).map(
      ([name, amount]) => ({ name, amount }),
    );
    const bankItems = Array.from(bankByName.entries()).map(
      ([name, info]) => ({ name, amount: info.amount, cover: info.cover }),
    );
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
      ceoNames,
      discInvestor,
      investorItems,
      discMega,
      discDBS,
      discMember,
      discSatisfaction: resolvedSatisfaction,
      discBank,
      bankItems,
      discBackup,
      backupItems,
      totalDisc,
      grab,
      gofood,
      takeaway,
    };
  }, [isDailyRevenue, filteredRecords, allRecordsForPeriod, outletFilter, dateFilter, dateRange, period, now]);

  const discountRecapTable = useMemo(() => {
    if (!isDailyRevenue) return null;

    const yr = effectiveToday.getFullYear();
    const mo = effectiveToday.getMonth();
    const monthPrefix = `${yr}-${String(mo + 1).padStart(2, '0')}`;
    const daysInMonth = new Date(yr, mo + 1, 0).getDate();
    const mShort = effectiveToday.toLocaleString('id-ID', { month: 'short' });
    const mLong = effectiveToday.toLocaleString('id-ID', { month: 'long' }).toUpperCase();
    const dayNames = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

    const normalizeKey = (val: string) => val.trim().replace(/\s+/g, ' ').toLowerCase();
    const bankCols: string[] = [];
    const seenBankKeys = new Set<string>();
    const backupCols: string[] = [];
    const seenBackupKeys = new Set<string>();

    for (const r of filteredRecords) {
      const bd = extractDailyRevenueDiscountBreakdown(r);
      for (const bk of bd.bankDiscounts) {
        if (bk.discClosing > 0 || bk.coverClosing > 0 || bk.hasDiscLunch || bk.hasDiscClosing) {
          const k = normalizeKey(bk.bankName);
          if (!seenBankKeys.has(k)) {
            seenBankKeys.add(k);
            bankCols.push(bk.bankName);
          }
        }
      }
      for (const bItem of bd.backupDiscounts) {
        if (bItem.closing > 0 || bItem.hasLunch || bItem.hasClosing) {
          const k = normalizeKey(bItem.name);
          if (!seenBackupKeys.has(k)) {
            seenBackupKeys.add(k);
            backupCols.push(bItem.name);
          }
        }
      }
    }

    const csByDateOutlet = new Map<string, number>();
    const csOutletPriceLookup = buildMenuBasePriceLookup();
    for (const csRec of allRecordsForPeriod) {
      if (csRec.menu !== 'customerSatisfaction') continue;
      if (outletFilter && (csRec.outlet ?? '').trim() !== outletFilter) continue;
      const key = `${(csRec.date ?? '').trim()}||${(csRec.outlet ?? '').trim().toLowerCase()}`;
      csByDateOutlet.set(
        key,
        (csByDateOutlet.get(key) ?? 0) +
          getSpecialMenuRecordNominal(csRec, csOutletPriceLookup),
      );
    }

    const aggregateList = (list: SubmissionRecord[]) => {
      let ceo = 0;
      const ceoNameMap = new Map<string, number>();
      let investor = 0;
      const investorNameMap = new Map<string, number>();
      let justusMember = 0;
      let dbs = 0;
      let mega = 0;
      let satisfaction = 0;
      const bankMap = new Map<string, { amount: number; cover: number }>();
      const backupMap = new Map<string, number>();
      let rowTotal = 0;

      for (const r of list) {
        const csKey = `${(r.date ?? '').trim()}||${(r.outlet ?? '').trim().toLowerCase()}`;
        const liveCs = csByDateOutlet.get(csKey);
        const bd = extractDailyRevenueDiscountBreakdown(
          r,
          liveCs !== undefined && liveCs > 0 ? liveCs : undefined,
        );
        ceo += bd.ceo;
        if (bd.ceo > 0) {
          ceoNameMap.set(
            bd.ceoRecipient,
            (ceoNameMap.get(bd.ceoRecipient) ?? 0) + bd.ceo,
          );
        }

        investor += bd.investor;
        for (const invItem of bd.investorItems) {
          if (invItem.amount > 0) {
            investorNameMap.set(
              invItem.name,
              (investorNameMap.get(invItem.name) ?? 0) + invItem.amount,
            );
          }
        }

        justusMember += bd.justusMember;
        dbs += bd.dbs;
        mega += bd.mega;
        satisfaction += bd.satisfaction;

        for (const bk of bd.bankDiscounts) {
          const k = normalizeKey(bk.bankName);
          const prev = bankMap.get(k) ?? { amount: 0, cover: 0 };
          bankMap.set(k, {
            amount: prev.amount + bk.discClosing,
            cover: prev.cover + bk.coverClosing,
          });
        }
        for (const bItem of bd.backupDiscounts) {
          const k = normalizeKey(bItem.name);
          backupMap.set(k, (backupMap.get(k) ?? 0) + bItem.closing);
        }
        rowTotal += bd.total;
      }

      return {
        ceo,
        ceoNames: Array.from(ceoNameMap.entries()).map(([name, amount]) => ({
          name,
          amount,
        })),
        investor,
        investorNames: Array.from(investorNameMap.entries()).map(([name, amount]) => ({
          name,
          amount,
        })),
        justusMember,
        dbs,
        mega,
        satisfaction,
        bankMap,
        backupMap,
        rowTotal,
      };
    };

    type DiscRecapRow = {
      key: string;
      label: string;
      subLabel?: string;
      agg: ReturnType<typeof aggregateList>;
    };

    let title = '';
    let firstColHeader = 'TANGGAL';
    const rows: DiscRecapRow[] = [];

    if (!dateRange && !dateFilter && period === 'tahunan') {
      title = `TABEL REKAPAN DISCOUNT TAHUNAN (${yr})`;
      firstColHeader = 'BULAN';
      MONTH_NAMES_ID.forEach((monthName, mIdx) => {
        const prefix = `${yr}-${String(mIdx + 1).padStart(2, '0')}`;
        const list = filteredRecords.filter((r) => r.date?.startsWith(prefix));
        rows.push({
          key: `disc-yr-${mIdx}`,
          label: monthName,
          agg: aggregateList(list),
        });
      });
    } else if (!dateRange && !dateFilter && period === 'mingguan') {
      title = `TABEL REKAPAN DISCOUNT MINGGUAN (WEEK 1 – WEEK 4 · ${mLong})`;
      firstColHeader = 'MINGGU';
      getMonthWeekRanges(effectiveToday).forEach((wk) => {
        const list = filteredRecords.filter(
          (r) => getMonthWeekNumber(r.date) === wk.weekNum,
        );
        rows.push({
          key: `disc-wk-${wk.weekNum}`,
          label: wk.label,
          subLabel: wk.rangeLabel,
          agg: aggregateList(list),
        });
      });
    } else {
      const maxDay =
        !dateRange && !dateFilter && period === 'harian'
          ? Math.max(1, effectiveToday.getDate())
          : daysInMonth;
      title =
        !dateRange && !dateFilter && period === 'harian'
          ? `TABEL REKAPAN DISCOUNT HARIAN (1 s/d ${maxDay} ${mShort.toUpperCase()} ${yr})`
          : `TABEL REKAPAN DISCOUNT BULANAN (${mLong} ${yr})`;
      firstColHeader = 'TANGGAL';
      for (let d = 1; d <= maxDay; d++) {
        const iso = `${monthPrefix}-${String(d).padStart(2, '0')}`;
        if (dateRange && !matchesReportDateRange(iso, dateRange)) continue;
        if (dateFilter && iso !== dateFilter) continue;
        const dayName = dayNames[new Date(yr, mo, d).getDay()];
        const list = filteredRecords.filter((r) => r.date === iso);
        rows.push({
          key: `disc-day-${iso}`,
          label: String(d),
          subLabel: `${mShort} (${dayName})`,
          agg: aggregateList(list),
        });
      }
    }

    const totalCeo = rows.reduce((s, r) => s + r.agg.ceo, 0);
    const totalInvestor = rows.reduce((s, r) => s + r.agg.investor, 0);
    const totalJustus = rows.reduce((s, r) => s + r.agg.justusMember, 0);
    const totalDbs = rows.reduce((s, r) => s + r.agg.dbs, 0);
    const totalMega = rows.reduce((s, r) => s + r.agg.mega, 0);
    const totalSatisfaction = rows.reduce((s, r) => s + r.agg.satisfaction, 0);
    const totalBanks = bankCols.map((bName) => {
      const k = normalizeKey(bName);
      return rows.reduce((s, r) => s + (r.agg.bankMap.get(k)?.amount ?? 0), 0);
    });
    const totalBankCovers = bankCols.map((bName) => {
      const k = normalizeKey(bName);
      return rows.reduce((s, r) => s + (r.agg.bankMap.get(k)?.cover ?? 0), 0);
    });
    const totalBackups = backupCols.map((dName) => {
      const k = normalizeKey(dName);
      return rows.reduce((s, r) => s + (r.agg.backupMap.get(k) ?? 0), 0);
    });
    const grandTotal = rows.reduce((s, r) => s + r.agg.rowTotal, 0);

    const isYearly = !dateRange && !dateFilter && period === 'tahunan';
    const prevDecDiscountTotal = isYearly
      ? aggregateList(
          scopedMenuRecords.filter((r) => r.date?.startsWith(`${yr - 1}-12`)),
        ).rowTotal
      : 0;

    return {
      title,
      firstColHeader,
      bankCols,
      backupCols,
      rows,
      isYearly,
      prevDecDiscountTotal,
      totals: {
        totalCeo,
        totalInvestor,
        totalJustus,
        totalDbs,
        totalMega,
        totalSatisfaction,
        totalBanks,
        totalBankCovers,
        totalBackups,
        grandTotal,
      },
      normalizeKey,
    };
  }, [isDailyRevenue, effectiveToday, filteredRecords, scopedMenuRecords, allRecordsForPeriod, outletFilter, dateRange, dateFilter, period]);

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

    const outletScoped = scopedMenuRecords.filter((r) =>
      dateRange
        ? matchesReportDateRange(r.date, dateRange)
        : r.date?.startsWith(monthPrefix),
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
    const refDate = resolveForecastRefDate(now, dateRange, dateFilter);
    const year = refDate.getFullYear();
    const monthIdx = refDate.getMonth();

    const outletScoped = scopedMenuRecords;

    const legacyDays: Array<{ day: number; lunch: number; dinner: number }> = [];
    try {
      const legacyRaw = localStorage.getItem('data_revenue');
      if (legacyRaw) {
        const legacyArr = JSON.parse(legacyRaw) as Array<{
          month?: number;
          year?: number;
          day?: number;
          lunch?: number;
          dinner?: number;
          outlet?: string;
        }>;
        if (Array.isArray(legacyArr)) {
          for (const x of legacyArr) {
            if (
              x &&
              x.month === monthIdx + 1 &&
              x.year === year &&
              (!outletFilter || (x.outlet ?? '').trim() === outletFilter)
            ) {
              legacyDays.push({
                day: Number(x.day || 1),
                lunch: Number(x.lunch || 0),
                dinner: Number(x.dinner || 0),
              });
            }
          }
        }
      }
    } catch {
      // Ignore malformed legacy data_revenue
    }

    return computeRevenueExtraProjection(
      outletScoped,
      refDate,
      dateRange,
      legacyDays,
    );
  }, [isDailyRevenue, scopedMenuRecords, outletFilter, dateFilter, dateRange, now]);

  const handleCopyWaLunch = async () => {
    const todayISO = getTodayDateISO(now);
    const targetDate = getTodayDateISO(
      resolveEffectiveTodayDate(now, dateRange, dateFilter),
    );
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
    const waBankMap = new Map<
      string,
      { bankName: string; cover: number; discount: number; promoDesc?: string }
    >();
    let pettyCashSum = 0;
    let hasPettyCashInput = false;
    let setor = 0;

    for (const r of targetRecords) {
      const vals = r.vals ?? [];
      const recBackup = computeBackupDiscountTotals(
        vals[BACKUP_DISCOUNT_VAL_INDEX],
      );
      const recBank = computeBankDiscountTotals(vals[BANK_DISCOUNT_VAL_INDEX]);
      for (const bk of recBank.items) {
        if (bk.discLunch > 0) {
          const k = bk.bankName.trim().toLowerCase();
          const prev = waBankMap.get(k);
          waBankMap.set(k, {
            bankName: prev?.bankName ?? bk.bankName,
            cover: (prev?.cover ?? 0) + bk.coverLunch,
            discount: (prev?.discount ?? 0) + bk.discLunch,
            promoDesc: prev?.promoDesc || bk.promoDesc,
          });
        }
      }
      const bd = extractDailyRevenueDiscountBreakdown(r);
      revenue += parseNumericInput(vals[1]);
      cover += parseNumericInput(vals[2]);
      discount += Math.max(0, bd.lunchTotal - recBackup.lunchTotal);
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
        const extraInvTotals = computeExtraInvestorDiscountTotals(
          vals[EXTRA_INVESTOR_DISCOUNT_VAL_INDEX],
        );
        for (const extraInv of extraInvTotals.items) {
          if (extraInv.lunch > 0) {
            investorDisc += extraInv.lunch;
            if (extraInv.name.trim()) {
              investorNames.add(extraInv.name.trim());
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
      bankDiscounts: Array.from(waBankMap.values()),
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
    const targetDate = getTodayDateISO(
      resolveEffectiveTodayDate(now, dateRange, dateFilter),
    );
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
    const waBankMap = new Map<
      string,
      { bankName: string; cover: number; discount: number; promoDesc?: string }
    >();
    let pettyCashSum = 0;
    let hasPettyCashInput = false;
    let setor = 0;
    const nonFoodTexts: string[] = [];

    for (const r of targetRecords) {
      const vals = r.vals ?? [];
      const lunchRev = parseNumericInput(vals[1]);
      const lunchCov = parseNumericInput(vals[2]);
      const dinnerRev = parseNumericInput(vals[4]);
      const dinnerCov = parseNumericInput(vals[5]);
      const closingR = parseNumericInput(vals[11]);
      const closingC = parseNumericInput(vals[12]);

      const recBackup = computeBackupDiscountTotals(
        vals[BACKUP_DISCOUNT_VAL_INDEX],
      );
      const recBank = computeBankDiscountTotals(vals[BANK_DISCOUNT_VAL_INDEX]);
      for (const bk of recBank.items) {
        if (bk.discClosing > 0) {
          const k = bk.bankName.trim().toLowerCase();
          const prev = waBankMap.get(k);
          waBankMap.set(k, {
            bankName: prev?.bankName ?? bk.bankName,
            cover: (prev?.cover ?? 0) + bk.coverClosing,
            discount: (prev?.discount ?? 0) + bk.discClosing,
            promoDesc: prev?.promoDesc || bk.promoDesc,
          });
        }
      }
      const bd = extractDailyRevenueDiscountBreakdown(r);
      revenue += closingR > 0 ? closingR : lunchRev + dinnerRev;
      cover += closingC > 0 ? closingC : lunchCov + dinnerCov;
      discount += Math.max(0, bd.total - recBackup.closingTotal);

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

      ceoDisc += bd.ceo;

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
        const extraInvTotals = computeExtraInvestorDiscountTotals(
          vals[EXTRA_INVESTOR_DISCOUNT_VAL_INDEX],
        );
        for (const extraInv of extraInvTotals.items) {
          const dVal =
            extraInv.closing > 0 ? extraInv.closing : extraInv.lunch;
          if (dVal > 0) {
            investorDisc += dVal;
            if (extraInv.name.trim()) {
              investorNames.add(extraInv.name.trim());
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
      bankDiscounts: Array.from(waBankMap.values()),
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
      className="mx-auto w-full max-w-[1600px]"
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

        <div className="flex flex-wrap items-center gap-2">
          {isReservasi && (
            <button
              type="button"
              onClick={() => {
                const next = !showReservasiPhone;
                setShowReservasiPhone(next);
                saveReservasiShowPhonePref(next);
              }}
              aria-pressed={showReservasiPhone}
              title={
                showReservasiPhone
                  ? 'No. Telp ditampilkan di laporan HTML / PDF. Klik untuk menyembunyikan.'
                  : 'Tanpa No. Telp di laporan HTML / PDF. Klik untuk menampilkan.'
              }
              className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-extrabold shadow-xs transition-colors whitespace-nowrap shrink-0 ${
                showReservasiPhone
                  ? 'border-sky-200 bg-sky-50 text-sky-800 hover:bg-sky-100'
                  : 'border-slate-300 bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {showReservasiPhone ? (
                <Eye className="h-4 w-4" />
              ) : (
                <EyeOff className="h-4 w-4" />
              )}
              {showReservasiPhone ? 'No. Telp: Tampil' : 'Tanpa No. Telp'}
            </button>
          )}
          <button
            type="button"
            onClick={() =>
              downloadMenuReportPdf({
                menu,
                allRecords: loadAllSubmissions(),
                outletFilter,
                effectiveToday,
                period,
                dateFilter,
                dateRange,
                includePhone: showReservasiPhone,
              })
            }
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-extrabold text-rose-700 shadow-xs transition-colors hover:bg-rose-100 whitespace-nowrap shrink-0"
          >
            <FileDown className="h-4 w-4" />
            {isReservasi
              ? 'PDF Reservasi (Hari Ini + 7 Hari)'
              : 'Download PDF Laporan'}
          </button>

          <button
            type="button"
            onClick={() =>
              downloadAllMenusReportPdf({
                allRecords: loadAllSubmissions(),
                outletFilter,
                effectiveToday,
                period,
                dateRange,
                includePhone: showReservasiPhone,
              })
            }
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-indigo-200 bg-[#EEF2FF] px-3.5 py-2 text-xs font-extrabold text-[#1E2A8A] shadow-xs transition-colors hover:bg-indigo-100 whitespace-nowrap shrink-0"
          >
            <Files className="h-4 w-4" />
            PDF Semua Laporan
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
                {scopedMenuRecords.length} data tersimpan
                {outletFilter ? ` · Outlet: ${outletFilter}` : ' di perangkat'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {lockedOutlet ? (
              <div className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-[#C7D2FE] bg-[#EEF2FF] px-3.5 py-2 text-xs font-extrabold text-[#1E2A8A]">
                <Lock className="h-3.5 w-3.5 shrink-0" />
                <span>Outlet: {lockedOutlet}</span>
              </div>
            ) : (
              <select
                aria-label="Filter outlet laporan"
                value={outletFilter}
                onChange={(e) => {
                  const next = e.target.value;
                  setManualOutletFilter(next);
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
            )}
          </div>
        </div>

        <ReportDateFilterBar
          value={dateRange}
          onChange={(next) => {
            setDateRange(next);
            if (next) setDateFilter('');
          }}
        />

        {lockedOutlet && (
          <div
            id="lockedOutletInfo"
            className="mb-5 flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-xl border border-[#C7D2FE] bg-[#EEF2FF] px-3.5 py-2.5 text-xs text-[#1E2A8A]"
          >
            <span className="inline-flex items-center gap-1.5 font-semibold">
              <Lock className="h-3.5 w-3.5 shrink-0" />
              OUTLET LAPORAN: <b id="viewOutletLabel">{lockedOutlet}</b>
            </span>
            <span className="text-slate-400">|</span>
            <span className="text-[11px] font-medium text-slate-600">
              Laporan di menu hanya menampilkan data outlet yang dipilih saat login (seluruh outlet tersedia di Dashboard)
            </span>
          </div>
        )}

        {isSpecialRecapMenuId(menu.id) && (
          <div className="mb-5">
            <DailySpecialRecapEyeTable
              menuId={menu.id}
              records={scopedMenuRecords}
              outletFilter={outletFilter || 'ALL'}
              dateRange={dateRange}
              defaultOpen
            />
          </div>
        )}

        {!isSpecialMenu && (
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
                    {isReservasi && p.id === 'mingguan' ? 'Weekly' : p.label}
                  </button>
                );
              })}
            </div>
            <span className="font-mono text-[11px] font-semibold text-slate-500 tabular-nums">
              {dateRange
                ? `Rentang · ${formatDateRangeLabelID(dateRange)}`
                : dateFilter
                  ? `Tanggal · ${dateFilter}`
                  : getReportPeriodBadgeText(period, effectiveToday)}
            </span>
          </div>
        )}

        {isGsi && (
          <GsiRegionalReportBox
            records={allRecordsForPeriod}
            outletFilter={outletFilter}
            lockOutlet={Boolean(lockedOutlet)}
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

            {dailyDateSummaryData && (
              <ReportPeriodTable
                title={
                  period === 'harian'
                    ? `REKAP GOOGLE REVIEW HARIAN (1 s/d ${effectiveToday.getDate()} ${effectiveToday.toLocaleString('id-ID', { month: 'short' }).toUpperCase()} ${effectiveToday.getFullYear()})`
                    : `REKAP GOOGLE REVIEW BULANAN (${effectiveToday.toLocaleString('id-ID', { month: 'long', year: 'numeric' }).toUpperCase()})`
                }
                headers={[
                  { label: 'TANGGAL', align: 'left' },
                  { label: '5 ★', align: 'center' },
                  { label: '4 ★', align: 'center' },
                  { label: '3 ★', align: 'center' },
                  { label: '2 ★', align: 'center' },
                  { label: '1 ★', align: 'center' },
                  { label: 'TOTAL ULASAN' },
                  { label: 'RATING', align: 'center' },
                ]}
                rows={dailyDateSummaryData.map((d) => ({
                  key: `gr-day-${d.dateISO}`,
                  cells: [
                    `${d.dayLabel} (${d.dayName})`,
                    d.stars[0],
                    d.stars[1],
                    d.stars[2],
                    d.stars[3],
                    d.stars[4],
                    d.grTotal,
                    d.grAvg !== null ? `★ ${d.grAvg.toFixed(1)}` : '-',
                  ],
                }))}
                footer={[
                  period === 'harian' ? 'TOTAL HARIAN' : 'TOTAL BULANAN',
                  dailyDateSummaryData.reduce((s, d) => s + d.stars[0], 0),
                  dailyDateSummaryData.reduce((s, d) => s + d.stars[1], 0),
                  dailyDateSummaryData.reduce((s, d) => s + d.stars[2], 0),
                  dailyDateSummaryData.reduce((s, d) => s + d.stars[3], 0),
                  dailyDateSummaryData.reduce((s, d) => s + d.stars[4], 0),
                  dailyDateSummaryData.reduce((s, d) => s + d.grTotal, 0),
                  '-',
                ]}
              />
            )}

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

            {yearlySummaryData && (() => {
              const yr = now.getFullYear();
              const prevDecGrRecs = scopedMenuRecords.filter((r) =>
                r.date?.startsWith(`${yr - 1}-12`),
              );
              const prevDecStars = [0, 0, 0, 0, 0];
              for (const r of prevDecGrRecs) {
                for (const row of r.matrix?.values ?? []) {
                  for (let ci = 0; ci < 5; ci++) {
                    prevDecStars[ci] += Number(row?.[ci] ?? 0) || 0;
                  }
                }
              }
              const prevDecGrTotal = prevDecStars.reduce((a, b) => a + b, 0);
              const prevDecGrAvg =
                prevDecGrTotal > 0
                  ? (prevDecStars[0] * 5 +
                      prevDecStars[1] * 4 +
                      prevDecStars[2] * 3 +
                      prevDecStars[3] * 2 +
                      prevDecStars[4]) /
                    prevDecGrTotal
                  : null;
              const latestMom = computeLatestActiveMomDelta(
                yearlySummaryData.map((m) => m.grAvg),
                {
                  mode: 'points',
                  prevYearDec: prevDecGrAvg,
                  maxMonthIdx: effectiveToday.getMonth(),
                },
              );
              return (
                <ReportPeriodTable
                  title={`REKAP GOOGLE REVIEW TAHUNAN (JANUARI – DESEMBER ${yr})`}
                  headers={[
                    { label: 'BULAN', align: 'left' },
                    { label: '5 ★', align: 'center' },
                    { label: '4 ★', align: 'center' },
                    { label: '3 ★', align: 'center' },
                    { label: '2 ★', align: 'center' },
                    { label: '1 ★', align: 'center' },
                    { label: 'TOTAL ULASAN' },
                    { label: 'RATING', align: 'center' },
                    { label: 'VS BULAN LALU' },
                  ]}
                  rows={yearlySummaryData.map((mo, mIdx) => {
                    const prevAvg =
                      mIdx === 0
                        ? prevDecGrAvg
                        : yearlySummaryData[mIdx - 1].grAvg;
                    return {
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
                        <MomGrowthBadge
                          key={`gr-mom-${mIdx}`}
                          current={mo.grAvg ?? 0}
                          previous={mo.grAvg !== null ? prevAvg : null}
                          mode="points"
                          unit="★"
                          decimals={1}
                          isFutureEmpty={mo.grAvg === null}
                          prevLabel={
                            mIdx === 0
                              ? `Des ${yr - 1}`
                              : yearlySummaryData[mIdx - 1].monthName
                          }
                        />,
                      ],
                    };
                  })}
                  footer={[
                    `TOTAL ${yr}`,
                    yearlySummaryData.reduce((s, m) => s + m.stars[0], 0),
                    yearlySummaryData.reduce((s, m) => s + m.stars[1], 0),
                    yearlySummaryData.reduce((s, m) => s + m.stars[2], 0),
                    yearlySummaryData.reduce((s, m) => s + m.stars[3], 0),
                    yearlySummaryData.reduce((s, m) => s + m.stars[4], 0),
                    yearlySummaryData.reduce((s, m) => s + m.grTotal, 0),
                    '-',
                    <span
                      key="gr-yr-foot-mom"
                      className={`font-mono font-bold ${getMomColorClass(latestMom.delta)}`}
                    >
                      {latestMom.label === '-'
                        ? '-'
                        : `${latestMom.delta.direction === 'up' ? '▲ +' : latestMom.delta.direction === 'down' ? '▼ ' : '▬ '}${latestMom.delta.diff.toLocaleString('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}★`}
                    </span>,
                  ]}
                />
              );
            })()}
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

            {dailyDateSummaryData && (
              <ReportPeriodTable
                title={
                  period === 'harian'
                    ? `REKAP DAILY REVENUE HARIAN (1 s/d ${effectiveToday.getDate()} ${effectiveToday.toLocaleString('id-ID', { month: 'short' }).toUpperCase()} ${effectiveToday.getFullYear()})`
                    : `REKAP DAILY REVENUE BULANAN (${effectiveToday.toLocaleString('id-ID', { month: 'long', year: 'numeric' }).toUpperCase()})`
                }
                headers={[
                  { label: 'TANGGAL', align: 'left' },
                  { label: 'TARGET' },
                  { label: 'LUNCH REV' },
                  { label: 'DINNER REV' },
                  { label: 'TOTAL COVER' },
                  { label: 'TOTAL REVENUE' },
                  { label: 'AVG CHECK' },
                  { label: 'DISCOUNT' },
                ]}
                rows={dailyDateSummaryData.map((d) => ({
                  key: `dr-day-${d.dateISO}`,
                  cells: [
                    `${d.dayLabel} (${d.dayName})`,
                    d.target > 0 ? formatRupiah(d.target) : '-',
                    d.lr > 0 ? formatRupiah(d.lr) : '-',
                    d.dr > 0 ? formatRupiah(d.dr) : '-',
                    d.tc.toLocaleString('id-ID'),
                    d.tr > 0 ? formatRupiah(d.tr) : '-',
                    d.tac > 0 ? formatRupiah(d.tac) : '-',
                    d.td > 0 ? formatRupiah(d.td) : '-',
                  ],
                }))}
                footer={[
                  period === 'harian' ? 'TOTAL HARIAN' : 'TOTAL BULANAN',
                  formatRupiah(dailyDateSummaryData.reduce((s, d) => s + d.target, 0)),
                  formatRupiah(dailyDateSummaryData.reduce((s, d) => s + d.lr, 0)),
                  formatRupiah(dailyDateSummaryData.reduce((s, d) => s + d.dr, 0)),
                  dailyDateSummaryData.reduce((s, d) => s + d.tc, 0).toLocaleString('id-ID'),
                  formatRupiah(dailyDateSummaryData.reduce((s, d) => s + d.tr, 0)),
                  '-',
                  formatRupiah(dailyDateSummaryData.reduce((s, d) => s + d.td, 0)),
                ]}
              />
            )}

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

            {yearlySummaryData && (() => {
              const yr = now.getFullYear();
              const prevDecRev = scopedMenuRecords
                .filter((r) => r.date?.startsWith(`${yr - 1}-12`))
                .reduce((s, r) => {
                  const vals = r.vals ?? [];
                  const cRev = parseNumericInput(vals[11]);
                  return (
                    s +
                    (cRev > 0
                      ? cRev
                      : parseNumericInput(vals[1]) + parseNumericInput(vals[4]))
                  );
                }, 0);
              const latestMom = computeLatestActiveMomDelta(
                yearlySummaryData.map((m) => m.tr),
                {
                  prevYearDec: prevDecRev > 0 ? prevDecRev : null,
                  maxMonthIdx: effectiveToday.getMonth(),
                },
              );
              return (
                <>
                  <ReportPeriodTable
                    title={`REKAP DAILY REVENUE TAHUNAN (JANUARI – DESEMBER ${yr})`}
                    headers={[
                      { label: 'BULAN', align: 'left' },
                      { label: 'HARI', align: 'center' },
                      { label: 'LUNCH REV' },
                      { label: 'DINNER REV' },
                      { label: 'TOTAL COVER' },
                      { label: 'TOTAL REVENUE' },
                      { label: 'VS BULAN LALU' },
                      { label: 'AVG CHECK' },
                      { label: 'DISCOUNT' },
                    ]}
                    rows={yearlySummaryData.map((mo, mIdx) => {
                      const prevRev =
                        mIdx === 0
                          ? prevDecRev > 0
                            ? prevDecRev
                            : null
                          : yearlySummaryData[mIdx - 1].tr;
                      return {
                        key: `dr-yr-${mo.monthName}`,
                        cells: [
                          mo.monthName,
                          mo.count,
                          formatRupiah(mo.lr),
                          formatRupiah(mo.dr),
                          mo.tc.toLocaleString('id-ID'),
                          formatRupiah(mo.tr),
                          <MomGrowthBadge
                            key={`dr-mom-${mIdx}`}
                            current={mo.tr}
                            previous={prevRev}
                            isFutureEmpty={mIdx > effectiveToday.getMonth() && mo.tr === 0}
                            prevLabel={
                              mIdx === 0
                                ? `Des ${yr - 1}`
                                : yearlySummaryData[mIdx - 1].monthName
                            }
                          />,
                          formatRupiah(mo.tac),
                          formatRupiah(mo.td),
                        ],
                      };
                    })}
                    footer={[
                      `TOTAL ${yr}`,
                      yearlySummaryData.reduce((s, m) => s + m.count, 0),
                      formatRupiah(yearlySummaryData.reduce((s, m) => s + m.lr, 0)),
                      formatRupiah(yearlySummaryData.reduce((s, m) => s + m.dr, 0)),
                      yearlySummaryData.reduce((s, m) => s + m.tc, 0).toLocaleString('id-ID'),
                      formatRupiah(yearlySummaryData.reduce((s, m) => s + m.tr, 0)),
                      <span
                        key="dr-yr-foot-mom"
                        className={`font-mono font-bold ${getMomColorClass(latestMom.delta)}`}
                      >
                        {latestMom.label}
                      </span>,
                      '-',
                      formatRupiah(yearlySummaryData.reduce((s, m) => s + m.td, 0)),
                    ]}
                  />
                  <WeeklyWeekdayWeekendCompareTable
                    mode="yearly"
                    records={scopedMenuRecords}
                    refDate={now}
                    outletLabel={outletFilter || 'Semua Outlet'}
                  />
                </>
              );
            })()}

            {discountRecapTable && (
              <div
                id="reportDiscountRecapBox"
                className="overflow-hidden rounded-[18px] border border-slate-200/80 bg-white shadow-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 bg-[#1E2A8A] px-4 py-3 text-white">
                  <span className="flex items-center gap-2 text-xs font-extrabold tracking-wide uppercase">
                    <Tag className="h-4 w-4 text-[#FBBF24]" />
                    <span>{discountRecapTable.title}</span>
                  </span>
                  <span className="font-mono text-[11px] font-bold text-[#C7D2FE] tabular-nums">
                    Total: {formatRupiah(discountRecapTable.totals.grandTotal)}
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[780px] border-collapse bg-white text-right text-[11px]">
                    <thead>
                      <tr className="bg-[#EEF2FF] text-[10px] font-extrabold tracking-wider text-[#1E2A8A] uppercase">
                        <th className="px-2.5 py-2.5 text-left whitespace-nowrap">
                          {discountRecapTable.firstColHeader}
                        </th>
                        <th className="px-2.5 py-2.5 whitespace-nowrap">
                          CEO (PAK YUDI / REKAN)
                        </th>
                        <th className="px-2.5 py-2.5 whitespace-nowrap">
                          DISCOUNT INVESTOR
                        </th>
                        <th className="px-2.5 py-2.5 whitespace-nowrap">
                          JUSTUS MEMBERSHIP
                        </th>
                        <th className="px-2.5 py-2.5 whitespace-nowrap">
                          DIGIBANK BY DBS
                        </th>
                        <th className="px-2.5 py-2.5 whitespace-nowrap">
                          BANK MEGA
                        </th>
                        <th className="px-2.5 py-2.5 whitespace-nowrap">
                          SATISFACTION
                        </th>
                        {discountRecapTable.bankCols.map((bName) => (
                          <th
                            key={`disc-hdr-bank-${bName}`}
                            className="px-2.5 py-2.5 whitespace-nowrap"
                          >
                            {bName.toUpperCase()}
                          </th>
                        ))}
                        {discountRecapTable.backupCols.map((dName) => (
                          <th
                            key={`disc-hdr-bkp-${dName}`}
                            className="px-2.5 py-2.5 whitespace-nowrap"
                          >
                            {dName.toUpperCase()}
                          </th>
                        ))}
                        <th className="px-2.5 py-2.5 text-[#DC2626] whitespace-nowrap">
                          TOTAL DISCOUNT
                        </th>
                        {discountRecapTable.isYearly && (
                          <th className="px-2.5 py-2.5 whitespace-nowrap">
                            VS BULAN LALU
                          </th>
                        )}
                      </tr>
                    </thead>
                    <tbody className="font-mono tabular-nums text-slate-900">
                      {discountRecapTable.rows.length === 0 ? (
                        <tr>
                          <td
                            colSpan={
                              (discountRecapTable.isYearly ? 9 : 8) +
                              discountRecapTable.bankCols.length +
                              discountRecapTable.backupCols.length
                            }
                            className="px-3 py-4 text-center font-sans text-xs text-slate-400"
                          >
                            Belum ada data pada periode ini.
                          </td>
                        </tr>
                      ) : (
                        discountRecapTable.rows.map((row, idx) => {
                          const bg = idx % 2 === 1 ? 'bg-[#F4F5F9]' : 'bg-white';
                          const a = row.agg;
                          return (
                            <tr
                              key={row.key}
                              className={`${bg} border-b border-slate-100 align-top`}
                            >
                              <td className="px-2.5 py-2 text-left font-sans font-extrabold text-[#1E2A8A] whitespace-nowrap">
                                <span>{row.label}</span>
                                {row.subLabel && (
                                  <span className="ml-1.5 text-[10px] font-medium text-slate-500">
                                    {row.subLabel}
                                  </span>
                                )}
                              </td>
                              <td className="px-2.5 py-2 whitespace-nowrap">
                                {a.ceo > 0 ? (
                                  <div>
                                    <div className="font-bold text-slate-900">
                                      {formatRupiah(a.ceo)}
                                    </div>
                                    <div className="mt-0.5 flex flex-wrap justify-end gap-1 font-sans">
                                      {a.ceoNames.map((cn) => (
                                        <span
                                          key={`${row.key}-ceo-${cn.name}`}
                                          className="rounded-full bg-[#EEF2FF] px-1.5 py-0.5 text-[9px] font-bold text-[#1E2A8A]"
                                        >
                                          {cn.name}
                                        </span>
                                      ))}
                                    </div>
                                  </div>
                                ) : (
                                  <span className="text-slate-400">-</span>
                                )}
                              </td>
                              <td className="px-2.5 py-2 whitespace-nowrap">
                                {a.investor > 0 ? (
                                  <div>
                                    <div className="font-bold text-slate-900">
                                      {formatRupiah(a.investor)}
                                    </div>
                                    {a.investorNames.length > 0 && (
                                      <div className="mt-0.5 space-y-0.5 font-sans text-[10px] text-[#3B5BDB]">
                                        {a.investorNames.map((inv) => (
                                          <div
                                            key={`${row.key}-inv-${inv.name}`}
                                            className="font-semibold"
                                          >
                                            {inv.name}
                                            {a.investorNames.length > 1
                                              ? `: ${formatRupiah(inv.amount)}`
                                              : ''}
                                          </div>
                                        ))}
                                      </div>
                                    )}
                                  </div>
                                ) : (
                                  <span className="text-slate-400">-</span>
                                )}
                              </td>
                              <td className="px-2.5 py-2 whitespace-nowrap">
                                {a.justusMember > 0 ? formatRupiah(a.justusMember) : '-'}
                              </td>
                              <td className="px-2.5 py-2 whitespace-nowrap">
                                {a.dbs > 0 ? formatRupiah(a.dbs) : '-'}
                              </td>
                              <td className="px-2.5 py-2 whitespace-nowrap">
                                {a.mega > 0 ? formatRupiah(a.mega) : '-'}
                              </td>
                              <td className="px-2.5 py-2 whitespace-nowrap">
                                {a.satisfaction > 0 ? formatRupiah(a.satisfaction) : '-'}
                              </td>
                              {discountRecapTable.bankCols.map((bName) => {
                                const info = a.bankMap.get(
                                  discountRecapTable.normalizeKey(bName),
                                );
                                return (
                                  <td
                                    key={`${row.key}-bank-${bName}`}
                                    className="px-2.5 py-2 whitespace-nowrap"
                                  >
                                    {info && info.amount > 0 ? (
                                      <div>
                                        <div>{formatRupiah(info.amount)}</div>
                                        {info.cover > 0 && (
                                          <div className="font-sans text-[9px] font-semibold text-slate-500">
                                            {info.cover} Pax
                                          </div>
                                        )}
                                      </div>
                                    ) : (
                                      <span className="text-slate-400">-</span>
                                    )}
                                  </td>
                                );
                              })}
                              {discountRecapTable.backupCols.map((dName) => {
                                const amt =
                                  a.backupMap.get(
                                    discountRecapTable.normalizeKey(dName),
                                  ) ?? 0;
                                return (
                                  <td
                                    key={`${row.key}-bkp-${dName}`}
                                    className="px-2.5 py-2 whitespace-nowrap"
                                  >
                                    {amt > 0 ? formatRupiah(amt) : '-'}
                                  </td>
                                );
                              })}
                              <td className="px-2.5 py-2 font-extrabold text-[#DC2626] whitespace-nowrap">
                                {a.rowTotal > 0 ? formatRupiah(a.rowTotal) : '-'}
                              </td>
                              {discountRecapTable.isYearly && (
                                <td className="px-2.5 py-2 text-right whitespace-nowrap">
                                  <MomGrowthBadge
                                    current={a.rowTotal}
                                    previous={
                                      idx === 0
                                        ? discountRecapTable.prevDecDiscountTotal > 0
                                          ? discountRecapTable.prevDecDiscountTotal
                                          : null
                                        : discountRecapTable.rows[idx - 1].agg.rowTotal
                                    }
                                    invertColor
                                    isFutureEmpty={
                                      idx > effectiveToday.getMonth() && a.rowTotal === 0
                                    }
                                    prevLabel={
                                      idx === 0
                                        ? `Des ${effectiveToday.getFullYear() - 1}`
                                        : discountRecapTable.rows[idx - 1].label
                                    }
                                  />
                                </td>
                              )}
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                    <tfoot>
                      <tr className="bg-[#1E2A8A] font-mono font-extrabold text-white tabular-nums">
                        <td className="px-2.5 py-2.5 text-left font-sans whitespace-nowrap">
                          TOTAL
                        </td>
                        <td className="px-2.5 py-2.5 whitespace-nowrap">
                          {formatRupiah(discountRecapTable.totals.totalCeo)}
                        </td>
                        <td className="px-2.5 py-2.5 whitespace-nowrap">
                          {formatRupiah(discountRecapTable.totals.totalInvestor)}
                        </td>
                        <td className="px-2.5 py-2.5 whitespace-nowrap">
                          {formatRupiah(discountRecapTable.totals.totalJustus)}
                        </td>
                        <td className="px-2.5 py-2.5 whitespace-nowrap">
                          {formatRupiah(discountRecapTable.totals.totalDbs)}
                        </td>
                        <td className="px-2.5 py-2.5 whitespace-nowrap">
                          {formatRupiah(discountRecapTable.totals.totalMega)}
                        </td>
                        <td className="px-2.5 py-2.5 whitespace-nowrap">
                          {formatRupiah(discountRecapTable.totals.totalSatisfaction)}
                        </td>
                        {discountRecapTable.totals.totalBanks.map((amt, bi) => (
                          <td
                            key={`disc-tot-bank-${bi}`}
                            className="px-2.5 py-2.5 whitespace-nowrap"
                          >
                            <div>{formatRupiah(amt)}</div>
                            {discountRecapTable.totals.totalBankCovers[bi] > 0 && (
                              <div className="font-sans text-[9px] font-semibold text-[#C7D2FE]">
                                {discountRecapTable.totals.totalBankCovers[bi]} Pax
                              </div>
                            )}
                          </td>
                        ))}
                        {discountRecapTable.totals.totalBackups.map((amt, bi) => (
                          <td
                            key={`disc-tot-bkp-${bi}`}
                            className="px-2.5 py-2.5 whitespace-nowrap"
                          >
                            {formatRupiah(amt)}
                          </td>
                        ))}
                        <td className="px-2.5 py-2.5 text-[#FBBF24] whitespace-nowrap">
                          {formatRupiah(discountRecapTable.totals.grandTotal)}
                        </td>
                        {discountRecapTable.isYearly && (
                          <td className="px-2.5 py-2.5 text-right whitespace-nowrap text-[#C7D2FE]">
                            {
                              computeLatestActiveMomDelta(
                                discountRecapTable.rows.map((r) => r.agg.rowTotal),
                                {
                                  prevYearDec:
                                    discountRecapTable.prevDecDiscountTotal > 0
                                      ? discountRecapTable.prevDecDiscountTotal
                                      : null,
                                  maxMonthIdx: effectiveToday.getMonth(),
                                },
                              ).label
                            }
                          </td>
                        )}
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>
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

              {period !== 'tahunan' && (
                <div className="mt-4">
                  <WeeklyWeekdayWeekendCompareTable
                    mode="monthly"
                    records={scopedMenuRecords}
                    refDate={effectiveToday}
                    outletLabel={outletFilter || 'Semua Outlet'}
                  />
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
                              <th className="px-2.5 py-2.5">HARI TERLEWATI (DR TGL 1)</th>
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
                                {revenueExtraData.elapsedDays} hari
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
                          <span className="text-slate-600">Actual Revenue (MTD)</span>
                          <span className="font-mono font-extrabold text-slate-900 tabular-nums">
                            {formatRupiah(revenueExtraData.total)}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                          <span className="text-slate-600">
                            Periode {revenueExtraData.monthLong} {revenueExtraData.year}
                          </span>
                          <span className="font-bold text-slate-900 tabular-nums">
                            {revenueExtraData.daysInMonth} Hari (
                            {revenueExtraData.monthWeekdayCount} Weekday +{' '}
                            {revenueExtraData.monthWeekendCount} Weekend)
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                          <span className="text-slate-600">
                            Sisa Weekday ({revenueExtraData.weekdaySisa} hr x rata-rata {revenueExtraData.weekdayCount} WD terlewati)
                          </span>
                          <span className="font-mono font-bold text-slate-900 tabular-nums">
                            {revenueExtraData.weekdaySisa} x{' '}
                            {formatRupiah(revenueExtraData.avgWeekday)} ={' '}
                            {formatRupiah(revenueExtraData.forecastWeekday)}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                          <span className="text-slate-600">
                            Sisa Weekend ({revenueExtraData.weekendSisa} hr x rata-rata {revenueExtraData.weekendCount} WE terlewati)
                          </span>
                          <span className="font-mono font-bold text-slate-900 tabular-nums">
                            {revenueExtraData.weekendSisa} x{' '}
                            {formatRupiah(revenueExtraData.avgWeekend)} ={' '}
                            {formatRupiah(revenueExtraData.forecastWeekend)}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                          <span className="text-slate-600">
                            Estimasi Revenue Sisa Hari ({revenueExtraData.sisaHari} Hari)
                          </span>
                          <span className="font-mono font-bold text-slate-700 tabular-nums">
                            +{formatRupiah(revenueExtraData.forecastRemaining)}
                          </span>
                        </div>
                      </div>
                      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#EEF2FF] px-3.5 py-3">
                        <span className="text-xs font-extrabold text-[#1E2A8A] sm:text-sm">
                          Projected Forecast Revenue (MTD + Sisa Hari)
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
                    <span className="flex flex-wrap items-center gap-2">
                      <User className="h-3.5 w-3.5 text-[#3B5BDB]" />
                      <span>Ceo</span>
                      {dailyReportDetail.ceoNames.length > 0 && (
                        <span className="rounded-full bg-[#EEF2FF] px-2 py-0.5 text-[10px] font-bold text-[#1E2A8A]">
                          {dailyReportDetail.ceoNames.join(', ')}
                        </span>
                      )}
                    </span>
                    <span className="font-mono font-bold text-[#DC2626] tabular-nums">
                      Rp {dailyReportDetail.discCeo.toLocaleString('id-ID')}
                    </span>
                  </div>
                  {dailyReportDetail.investorItems.length > 0 ? (
                    <>
                      {dailyReportDetail.investorItems.map((inv, invIdx) => (
                        <div
                          key={`investor-disc-summary-${invIdx}-${inv.name}`}
                          className="flex items-center justify-between gap-4 border-b border-dashed border-slate-200 py-2.5 text-sm text-slate-600"
                        >
                          <span className="flex flex-wrap items-center gap-2">
                            <Users className="h-3.5 w-3.5 text-[#3B5BDB]" />
                            <span>Investor</span>
                            <span className="rounded-full bg-[#EEF2FF] px-2 py-0.5 text-[10px] font-bold text-[#1E2A8A]">
                              {inv.name}
                            </span>
                          </span>
                          <span className="font-mono font-bold text-[#DC2626] tabular-nums">
                            Rp {inv.amount.toLocaleString('id-ID')}
                          </span>
                        </div>
                      ))}
                      {dailyReportDetail.investorItems.length > 1 && (
                        <div className="flex items-center justify-between gap-4 border-b border-dashed border-slate-200 bg-slate-50/70 px-2 py-1.5 text-xs font-semibold text-slate-600">
                          <span>Total Discount Investor</span>
                          <span className="font-mono font-bold text-[#DC2626] tabular-nums">
                            Rp {dailyReportDetail.discInvestor.toLocaleString('id-ID')}
                          </span>
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="flex items-center justify-between gap-4 border-b border-dashed border-slate-200 py-2.5 text-sm text-slate-600">
                      <span className="flex flex-wrap items-center gap-2">
                        <Users className="h-3.5 w-3.5 text-[#3B5BDB]" />
                        <span>Investor</span>
                      </span>
                      <span className="font-mono font-bold text-[#DC2626] tabular-nums">
                        Rp {dailyReportDetail.discInvestor.toLocaleString('id-ID')}
                      </span>
                    </div>
                  )}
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
                  {dailyReportDetail.bankItems.length > 0 &&
                    dailyReportDetail.bankItems.map((bkItem, bIdx) => (
                      <div
                        key={`bank-disc-summary-${bIdx}-${bkItem.name}`}
                        className="flex items-center justify-between gap-4 border-b border-dashed border-slate-200 py-2.5 text-sm text-slate-600"
                      >
                        <span className="flex items-center gap-2">
                          <Landmark className="h-3.5 w-3.5 text-[#6C3BFF]" />
                          {bkItem.name}
                          {bkItem.cover > 0 && (
                            <span className="rounded-full bg-[#EEF2FF] px-2 py-0.5 text-[10px] font-bold text-[#1E2A8A]">
                              {bkItem.cover} Pax
                            </span>
                          )}
                        </span>
                        <span className="font-mono font-bold text-[#DC2626] tabular-nums">
                          Rp {bkItem.amount.toLocaleString('id-ID')}
                        </span>
                      </div>
                    ))}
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
                      Customer Satisfaction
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

        {isMtdBudgetMenu && mtdBudgetRecapTable && (
          <div className="mb-5 space-y-4">
            <div className="rounded-[18px] border border-[#C7D2FE] bg-[#EEF2FF] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-[11px] font-extrabold tracking-wide text-[#1E2A8A] uppercase">
                    PENGATURAN MTD BUDGET &amp; PATTY CASH ({mtdBudgetRecapTable.currentBudgetData.period})
                  </span>
                  <div className="mt-1 font-mono text-lg font-black text-[#1E2A8A] tabular-nums">
                    {formatRupiah(parseNumericInput(mtdBudgetRecapTable.currentBudgetData.mtdBudget))}
                  </div>
                </div>
                <span className="rounded-lg bg-white px-3 py-1.5 font-mono text-xs font-extrabold text-[#1E2A8A] tabular-nums">
                  Budget Patty Cash:{' '}
                  {mtdBudgetRecapTable.currentBudgetData.pattyCashPercent
                    ? `${mtdBudgetRecapTable.currentBudgetData.pattyCashPercent}% MTD Rev`
                    : 'Default (Rp 1.500.000)'}
                </span>
              </div>
            </div>

            <ReportPeriodTable
              title={mtdBudgetRecapTable.title}
              headers={mtdBudgetRecapTable.headers}
              rows={mtdBudgetRecapTable.rows}
              footer={mtdBudgetRecapTable.footer}
            />
          </div>
        )}

        {isManPower && (
          <div className="mb-5 space-y-4">
            {manpowerRecapTable && (
              <ReportPeriodTable
                title={manpowerRecapTable.title}
                headers={manpowerRecapTable.headers}
                rows={manpowerRecapTable.rows}
                footer={manpowerRecapTable.footer}
              />
            )}
            <ManpowerTableSection outlet={outletFilter || defaultOutlet} />
          </div>
        )}

        {isOvertime && (
          <div className="mb-5 space-y-4">
            {overtimeRecapTable && (
              <ReportPeriodTable
                title={overtimeRecapTable.title}
                headers={overtimeRecapTable.headers}
                rows={overtimeRecapTable.rows}
                footer={overtimeRecapTable.footer}
              />
            )}
            <WeeklyOvertimeSection outlet={outletFilter || defaultOutlet} />
          </div>
        )}

        {isLostFound && (
          <div className="mb-5">
            <LostFoundSection
              outlet={outletFilter || defaultOutlet}
              mode="report"
              editable={Boolean(!lockedOutlet || !outletFilter || outletFilter === lockedOutlet)}
              onDataChange={onDataChange}
            />
          </div>
        )}

        {isMenuStrategi && (
          <div className="mb-5">
            <MenuStrategiSection
              outlet={outletFilter}
              date={dateFilter}
              mode="report"
              editable={Boolean(!lockedOutlet || !outletFilter || outletFilter === lockedOutlet)}
              period={period}
              dateRange={dateRange}
              effectiveToday={effectiveToday}
              onDataChange={onDataChange}
            />
          </div>
        )}

        {isMenuProjection && (
          <div className="mb-5">
            <MenuProjectionSection
              outlet={outletFilter}
              date={dateFilter}
              mode="report"
              editable={Boolean(!lockedOutlet || !outletFilter || outletFilter === lockedOutlet)}
              defaultPeriod={period}
              dateRange={dateRange}
              effectiveToday={effectiveToday}
              onDataChange={onDataChange}
            />
          </div>
        )}

        {isManagerTableVisit && (
          <div className="mb-5">
            <ManagerTableVisitSection
              outlet={outletFilter}
              date={dateFilter}
              mode="report"
              editable={Boolean(!lockedOutlet || !outletFilter || outletFilter === lockedOutlet)}
              dateRange={dateRange}
              onDataChange={onDataChange}
            />
          </div>
        )}

        {isOperationalIssue && (
          <div className="mb-5">
            <OperationalIssueSection
              outlet={outletFilter}
              date={dateFilter}
              mode="report"
              editable={Boolean(!lockedOutlet || !outletFilter || outletFilter === lockedOutlet)}
              dateRange={dateRange}
              onDataChange={onDataChange}
            />
          </div>
        )}

        {isGuestComplaintReport && (
          <div className="mb-5">
            <GuestComplaintReportSection
              outlet={outletFilter}
              date={dateFilter}
              mode="report"
              editable={Boolean(!lockedOutlet || !outletFilter || outletFilter === lockedOutlet)}
              dateRange={dateRange}
              onDataChange={onDataChange}
            />
          </div>
        )}

        {isQualityAssurance && (
          <div className="mb-5">
            <QualityAssuranceSection
              outlet={outletFilter}
              mode="report"
              editable={Boolean(!lockedOutlet || !outletFilter || outletFilter === lockedOutlet)}
              onDataChange={onDataChange}
            />
          </div>
        )}

        {isListAsset && (
          <div className="mb-5">
            <ListAssetSection
              outlet={outletFilter}
              mode="report"
              editable={Boolean(!lockedOutlet || !outletFilter || outletFilter === lockedOutlet)}
              onDataChange={onDataChange}
            />
          </div>
        )}

        {isCompetencyTest && (
          <div className="mb-5">
            <CompetencyTestSection
              outlet={outletFilter}
              mode="report"
              editable={Boolean(!lockedOutlet || !outletFilter || outletFilter === lockedOutlet)}
              onDataChange={onDataChange}
            />
          </div>
        )}

        {isReservasi && reservasiSummaryData && (
          <div className="mb-5 space-y-4">
            <div className="rounded-[18px] border border-sky-200/90 bg-gradient-to-br from-sky-50/80 to-white p-4 shadow-xs">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-extrabold tracking-wide text-[#1E2A8A] uppercase">
                  Summary Reservasi
                </h3>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowAiReservasiModal(true)}
                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-gradient-to-r from-[#6C3BFF] to-[#1E2A8A] px-3 py-1.5 text-[11px] font-extrabold text-white shadow-xs transition-opacity hover:opacity-95 whitespace-nowrap"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    AI Upload Reservasi
                  </button>
                  <span className="font-mono text-[11px] font-bold text-sky-700 tabular-nums">
                    {outletFilter || 'Semua Outlet'} ·{' '}
                    {dateRange
                      ? formatDateRangeLabelID(dateRange)
                      : dateFilter
                        ? formatReservasiDateLabel(dateFilter).headline
                        : period === 'tahunan'
                          ? `Tahun ${effectiveToday.getFullYear()}`
                          : period === 'mingguan'
                            ? 'Weekly'
                            : effectiveToday.toLocaleString('id-ID', {
                                month: 'long',
                                year: 'numeric',
                              })}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                <div className="rounded-xl border border-slate-200/80 bg-white p-3">
                  <p className="text-[10px] font-bold tracking-wider text-slate-500 uppercase">
                    Total Reservasi
                  </p>
                  <p className="mt-1 font-mono text-lg font-black text-[#1E2A8A] tabular-nums">
                    {reservasiSummaryData.totalCount}
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200/80 bg-white p-3">
                  <p className="text-[10px] font-bold tracking-wider text-slate-500 uppercase">
                    Total Cover
                  </p>
                  <p className="mt-1 font-mono text-lg font-black text-sky-600 tabular-nums">
                    {reservasiSummaryData.totalPax} Pax
                  </p>
                </div>

                <div className="rounded-xl border border-amber-200/80 bg-amber-50/60 p-3">
                  <p className="text-[10px] font-bold tracking-wider text-amber-800 uppercase">
                    Lunch
                  </p>
                  <p className="mt-1 font-mono text-sm font-extrabold text-amber-950 tabular-nums">
                    {reservasiSummaryData.lunchCount} Res · {reservasiSummaryData.lunchPax} Pax
                  </p>
                </div>

                <div className="rounded-xl border border-indigo-200/80 bg-indigo-50/60 p-3">
                  <p className="text-[10px] font-bold tracking-wider text-indigo-800 uppercase">
                    Dinner
                  </p>
                  <p className="mt-1 font-mono text-sm font-extrabold text-indigo-950 tabular-nums">
                    {reservasiSummaryData.dinnerCount} Res · {reservasiSummaryData.dinnerPax} Pax
                  </p>
                </div>

                <div className="rounded-xl border border-orange-200/80 bg-orange-50/60 p-3">
                  <p className="text-[10px] font-bold tracking-wider text-orange-800 uppercase">
                    Area Smoking
                  </p>
                  <p className="mt-1 font-mono text-sm font-extrabold text-orange-950 tabular-nums">
                    {reservasiSummaryData.smokingCount} Res · {reservasiSummaryData.smokingPax} Pax
                  </p>
                </div>

                <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/60 p-3">
                  <p className="text-[10px] font-bold tracking-wider text-emerald-800 uppercase">
                    Area Non Smoking
                  </p>
                  <p className="mt-1 font-mono text-sm font-extrabold text-emerald-950 tabular-nums">
                    {reservasiSummaryData.nonSmokingCount} Res · {reservasiSummaryData.nonSmokingPax} Pax
                  </p>
                </div>

                <div className="rounded-xl border border-violet-200/80 bg-violet-50/60 p-3">
                  <p className="text-[10px] font-bold tracking-wider text-violet-800 uppercase">
                    Sales Manager
                  </p>
                  <p className="mt-1 font-mono text-sm font-extrabold text-violet-950 tabular-nums">
                    {reservasiSummaryData.salesManagerCount} Res · {reservasiSummaryData.salesManagerPax} Pax
                  </p>
                </div>

                <div className="rounded-xl border border-sky-200/80 bg-sky-50/60 p-3">
                  <p className="text-[10px] font-bold tracking-wider text-sky-800 uppercase">
                    Regular
                  </p>
                  <p className="mt-1 font-mono text-sm font-extrabold text-sky-950 tabular-nums">
                    {reservasiSummaryData.regularCount} Res · {reservasiSummaryData.regularPax} Pax
                  </p>
                </div>
              </div>
            </div>

            {reservasiRecapTable && (() => {
              const populatedItems = reservasiRecapTable.items.filter(
                (i) => i.dayRecords.length > 0,
              );
              const allPopulatedOpen =
                populatedItems.length > 0 &&
                populatedItems.every((i) => expandedReservasiKeys[i.key]);

              return (
                <ReportPeriodTable
                  title={reservasiRecapTable.title}
                  headers={reservasiRecapTable.headers}
                  headerAction={
                    populatedItems.length > 0 ? (
                      <button
                        type="button"
                        onClick={() => {
                          setExpandedReservasiKeys((prev) => {
                            const next = { ...prev };
                            for (const it of populatedItems) {
                              next[it.key] = !allPopulatedOpen;
                            }
                            return next;
                          });
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-[#EEF2FF] px-2.5 py-1 text-[11px] font-bold text-[#1E2A8A] transition-colors hover:bg-indigo-100"
                      >
                        {allPopulatedOpen ? (
                          <ChevronDown className="h-3.5 w-3.5" />
                        ) : (
                          <ChevronRight className="h-3.5 w-3.5" />
                        )}
                        {allPopulatedOpen
                          ? 'Tutup Semua List'
                          : `Buka Semua List (${populatedItems.length})`}
                      </button>
                    ) : null
                  }
                  rows={reservasiRecapTable.items.map((item) => {
                    const isExpanded = Boolean(expandedReservasiKeys[item.key]);
                    return {
                      key: item.key,
                      cells: [item.label, ...item.cells],
                      expandable: true,
                      expanded: isExpanded,
                      onToggleExpand: () =>
                        setExpandedReservasiKeys((prev) => ({
                          ...prev,
                          [item.key]: !prev[item.key],
                        })),
                      expandedContent:
                        item.dayRecords.length === 0 ? (
                          <p className="py-1 font-sans text-xs text-slate-500">
                            Belum ada data reservasi pada periode ini.
                          </p>
                        ) : (
                          <div className="overflow-x-auto rounded-xl border border-sky-200/80 bg-white">
                            <table className="w-full min-w-[1120px] border-collapse font-sans text-[11px]">
                              <thead>
                                <tr className="bg-sky-100/80 text-[10px] font-bold tracking-wider text-sky-950 uppercase">
                                  <th className="px-2.5 py-1.5 text-center">NO</th>
                                  <th className="px-2.5 py-1.5 text-left">NAMA TAMU</th>
                                  <th className="px-2.5 py-1.5 text-left">KATEGORI</th>
                                  {showReservasiPhone && (
                                    <th className="px-2.5 py-1.5 text-left">NO. TELP</th>
                                  )}
                                  <th className="px-2.5 py-1.5 text-left">STAFF INPUT</th>
                                  <th className="px-2.5 py-1.5 text-left">PENERIMA RESERVASI</th>
                                  <th className="px-2.5 py-1.5 text-left">TABLE</th>
                                  <th className="px-2.5 py-1.5 text-left">WAKTU</th>
                                  <th className="px-2.5 py-1.5 text-center">COVER</th>
                                  <th className="px-2.5 py-1.5 text-left">AREA</th>
                                  <th className="px-2.5 py-1.5 text-left">PILIHAN MENU</th>
                                  <th className="px-2.5 py-1.5 text-left">GUEST REQUEST</th>
                                  <th className="px-2.5 py-1.5 text-left">REMARK</th>
                                  <th className="px-2.5 py-1.5 text-right">AKSI</th>
                                </tr>
                              </thead>
                              <tbody>
                                {item.dayRecords.map((rec, rIdx) => {
                                  const guestName = rec.vals?.[0]?.trim() || '-';
                                  const kategoriReservasi = rec.vals?.[13]?.trim() || '-';
                                  const phoneNo = rec.vals?.[8]?.trim() || '-';
                                  const staffInput = rec.submittedByName?.trim() || '-';
                                  const inputTime = new Date(rec.ts).toLocaleTimeString(
                                    'id-ID',
                                    { hour: '2-digit', minute: '2-digit', hour12: false },
                                  );
                                  const penerima = rec.vals?.[6]?.trim() || '-';
                                  const tableNo = rec.vals?.[1]?.trim() || '-';
                                  const waktuDisp = formatWaktuReservasiDisplay(
                                    rec.vals?.[2],
                                    rec.vals?.[7],
                                  );
                                  const pax = parseNumericInput(rec.vals?.[3]);
                                  const area = rec.vals?.[4]?.trim() || '-';
                                  const pilihanMenu = rec.vals?.[9]?.trim() || '-';
                                  const req = rec.vals?.[5]?.trim() || '-';
                                  const resStatus = getReservasiStatus(rec);
                                  const isRescheduling = rescheduleTargetTs === rec.ts;
                                  return (
                                    <Fragment key={`res-sub-${rec.ts}-${rIdx}`}>
                                      <tr
                                        className={`border-t border-slate-100 hover:bg-slate-50/70 ${
                                          resStatus === 'cancel' ? 'bg-red-50/40 opacity-75' : ''
                                        }`}
                                      >
                                        <td className="px-2.5 py-2 text-center font-mono text-slate-500 tabular-nums">
                                          {rIdx + 1}
                                        </td>
                                        <td
                                          className={`px-2.5 py-2 font-bold ${
                                            resStatus === 'cancel'
                                              ? 'text-red-700 line-through'
                                              : 'text-[#1E2A8A]'
                                          }`}
                                        >
                                          {guestName}
                                        </td>
                                        <td className="px-2.5 py-2 whitespace-nowrap">
                                          {kategoriReservasi !== '-' ? (
                                            <span
                                              className={`inline-block rounded-md px-2 py-0.5 text-[10px] font-bold ${
                                                kategoriReservasi.toLowerCase().includes('sales')
                                                  ? 'bg-violet-100 text-violet-800'
                                                  : 'bg-sky-100 text-sky-800'
                                              }`}
                                            >
                                              {kategoriReservasi}
                                            </span>
                                          ) : (
                                            <span className="text-slate-400">-</span>
                                          )}
                                        </td>
                                        {showReservasiPhone && (
                                          <td className="px-2.5 py-2 font-mono text-slate-700 tabular-nums whitespace-nowrap">
                                            {phoneNo}
                                          </td>
                                        )}
                                        <td className="px-2.5 py-2 text-slate-800">
                                          <span className="font-semibold">{staffInput}</span>
                                          <span className="ml-1 font-mono text-[10px] text-slate-400 tabular-nums">
                                            ({inputTime})
                                          </span>
                                        </td>
                                        <td className="px-2.5 py-2 font-medium text-slate-700">
                                          {penerima}
                                        </td>
                                        <td className="px-2.5 py-2 font-semibold text-slate-800 whitespace-nowrap">
                                          {tableNo}
                                        </td>
                                        <td className="px-2.5 py-2 font-semibold text-slate-700 whitespace-nowrap">
                                          {waktuDisp}
                                        </td>
                                        <td className="px-2.5 py-2 text-center font-mono font-bold text-sky-700 tabular-nums whitespace-nowrap">
                                          {pax} Pax
                                        </td>
                                        <td className="px-2.5 py-2 whitespace-nowrap">
                                          {area}
                                        </td>
                                        <td className="px-2.5 py-2 font-medium text-slate-700 whitespace-nowrap">
                                          {pilihanMenu}
                                        </td>
                                        <td className="max-w-[180px] px-2.5 py-2 text-slate-600 break-words">
                                          {req}
                                        </td>
                                        <td className="px-2.5 py-2 whitespace-nowrap">
                                          {renderReservasiRemark(rec)}
                                        </td>
                                        <td className="px-2.5 py-2 text-right whitespace-nowrap">
                                          <div className="inline-flex flex-wrap items-center justify-end gap-1">
                                            <button
                                              type="button"
                                              onClick={() =>
                                                handleUpdateReservasiStatus(rec, 'checkin')
                                              }
                                              title="Tamu sudah datang (Check in · Table terkunci 3 jam)"
                                              className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[10px] font-bold transition-colors ${
                                                resStatus === 'checkin'
                                                  ? 'border-emerald-500 bg-emerald-600 text-white'
                                                  : 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                                              }`}
                                            >
                                              <CheckCircle2 className="h-3 w-3" />
                                              Check in
                                            </button>
                                            <button
                                              type="button"
                                              onClick={() =>
                                                isRescheduling
                                                  ? setRescheduleTargetTs(null)
                                                  : openRescheduleEditor(rec)
                                              }
                                              title="Reschedule tanggal reservasi"
                                              className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[10px] font-bold transition-colors ${
                                                isRescheduling || resStatus === 'reschedule'
                                                  ? 'border-amber-400 bg-amber-100 text-amber-900'
                                                  : 'border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100'
                                              }`}
                                            >
                                              <ArrowRight className="h-3 w-3" />
                                              Reschedule
                                            </button>
                                            <button
                                              type="button"
                                              onClick={() =>
                                                handleUpdateReservasiStatus(rec, 'cancel')
                                              }
                                              title="Tamu membatalkan reservasi (Cancel)"
                                              className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[10px] font-bold transition-colors ${
                                                resStatus === 'cancel'
                                                  ? 'border-red-500 bg-red-600 text-white'
                                                  : 'border-red-200 bg-red-50 text-red-700 hover:bg-red-100'
                                              }`}
                                            >
                                              <X className="h-3 w-3" />
                                              Cancel
                                            </button>
                                            {onEditRecord && (
                                              <button
                                                type="button"
                                                onClick={() => onEditRecord(rec)}
                                                className="inline-flex items-center gap-1 rounded-md border border-indigo-200 bg-white px-2 py-1 text-[10px] font-bold text-[#1E2A8A] hover:bg-[#EEF2FF]"
                                              >
                                                <Pencil className="h-3 w-3" />
                                                Edit
                                              </button>
                                            )}
                                            <button
                                              type="button"
                                              onClick={() => handleDelete(rec.ts)}
                                              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[10px] font-semibold text-slate-500 hover:bg-red-50 hover:text-red-600"
                                            >
                                              <Trash2 className="h-3 w-3" />
                                              Hapus
                                            </button>
                                          </div>
                                        </td>
                                      </tr>
                                      {isRescheduling && (
                                        <tr className="border-t border-amber-200 bg-amber-50/80">
                                          <td colSpan={showReservasiPhone ? 14 : 13} className="px-3 py-2.5">
                                            <div className="flex flex-wrap items-center gap-2.5">
                                              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-900">
                                                <ArrowRight className="h-3.5 w-3.5 text-amber-600" />
                                                Reschedule {guestName} (Table {tableNo}):
                                              </span>
                                              <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-700">
                                                Tanggal Baru
                                                <input
                                                  type="date"
                                                  value={rescheduleDate}
                                                  onChange={(e) => {
                                                    setRescheduleDate(e.target.value);
                                                    setRescheduleError('');
                                                  }}
                                                  className="rounded-lg border border-amber-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-900 focus:border-[#6C3BFF] focus:outline-none"
                                                />
                                              </label>
                                              <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-700">
                                                Jam (24j opsional)
                                                <input
                                                  type="text"
                                                  inputMode="decimal"
                                                  placeholder="13.00"
                                                  maxLength={5}
                                                  value={rescheduleJam}
                                                  onChange={(e) => {
                                                    setRescheduleJam(e.target.value);
                                                    setRescheduleError('');
                                                  }}
                                                  className="w-24 rounded-lg border border-amber-300 bg-white px-2.5 py-1 font-mono text-xs font-semibold text-slate-900 focus:border-[#6C3BFF] focus:outline-none"
                                                />
                                              </label>
                                              <button
                                                type="button"
                                                onClick={() => submitRescheduleEditor(rec)}
                                                className="rounded-lg bg-amber-600 px-3 py-1 text-[11px] font-bold text-white hover:bg-amber-700"
                                              >
                                                Simpan Reschedule
                                              </button>
                                              <button
                                                type="button"
                                                onClick={() => {
                                                  setRescheduleTargetTs(null);
                                                  setRescheduleError('');
                                                }}
                                                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                                              >
                                                Batal
                                              </button>
                                              {rescheduleError && (
                                                <span className="text-[11px] font-semibold text-red-600">
                                                  {rescheduleError}
                                                </span>
                                              )}
                                            </div>
                                          </td>
                                        </tr>
                                      )}
                                    </Fragment>
                                  );
                                })}
                              </tbody>
                            </table>
                          </div>
                        ),
                    };
                  })}
                  footer={reservasiRecapTable.footer}
                />
              );
            })()}
          </div>
        )}

        {genericPeriodRecap && (
          <div className="mb-5 space-y-4">
            <ReportPeriodTable
              title={genericPeriodRecap.title}
              headers={genericPeriodRecap.headers}
              rows={genericPeriodRecap.rows}
              footer={genericPeriodRecap.footer}
            />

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
                          if (isSpecialMenuWithTax(menu.id) && idx === 2) {
                            const n = getSpecialMenuRecordNominal(item);
                            return n > 0 || raw === '0'
                              ? n.toLocaleString('id-ID')
                              : raw;
                          }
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
                    /nominal|biaya|target|actual|harga/i.test(f.label)
                  ) {
                    const priceLookup = isSpecialMenuWithTax(menu.id)
                      ? buildMenuBasePriceLookup()
                      : undefined;
                    const total = filteredRecords.reduce(
                      (sum, item) =>
                        sum +
                        (isSpecialMenuWithTax(menu.id) && idx === 2
                          ? getSpecialMenuRecordNominal(item, priceLookup)
                          : parseNumericInput(item.vals?.[idx])),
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

            {yearlySummaryData && (() => {
              const fmtPctId = (val: number) =>
                `${val.toLocaleString('id-ID', {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })}%`;
              const renderPerfVsBudget = (
                expense: number,
                revenue: number,
                budgetNominal: number,
                budgetPct: number | null,
              ) => {
                if (revenue > 0) {
                  const actualPct = (expense / revenue) * 100;
                  if (budgetPct !== null && budgetPct > 0) {
                    const diff = actualPct - budgetPct;
                    const diffLabel = `${diff > 0 ? '+' : ''}${fmtPctId(diff)}`;
                    const colorCls =
                      actualPct <= budgetPct
                        ? 'text-emerald-700'
                        : actualPct <= budgetPct * 1.2
                          ? 'text-amber-700'
                          : 'text-rose-700';
                    const targetLabel = `${budgetPct.toLocaleString('id-ID', {
                      maximumFractionDigits: 2,
                    })}%`;
                    return (
                      <span
                        className={`font-bold ${colorCls}`}
                        title={`Realisasi ${fmtPctId(actualPct)} dari revenue vs Target ${targetLabel} (selisih ${diffLabel})`}
                      >
                        {fmtPctId(actualPct)} vs {targetLabel} ({diffLabel})
                      </span>
                    );
                  }
                  return (
                    <span className="font-bold text-slate-700">
                      {fmtPctId(actualPct)}
                    </span>
                  );
                }
                if (expense > 0 && budgetNominal > 0) {
                  const ratioPct = (expense / budgetNominal) * 100;
                  const colorCls =
                    ratioPct <= 100 ? 'text-emerald-700' : 'text-rose-700';
                  return (
                    <span className={`font-bold ${colorCls}`}>
                      {fmtPctId(ratioPct)} Budget
                    </span>
                  );
                }
                return <span className="text-slate-400">-</span>;
              };

              const categoryCols = [
                { key: 'commodity' as const, label: 'COMMODITY' },
                { key: 'nonCommodity' as const, label: 'NON COMMODITY' },
                { key: 'maintenance' as const, label: 'MAINTENANCE' },
                { key: 'atk' as const, label: 'ATK' },
                { key: 'asset' as const, label: 'ASSET' },
                { key: 'casual' as const, label: 'CASUAL' },
                { key: 'pettyLain' as const, label: 'PETTY CASH LAIN' },
                { key: 'thirdParty' as const, label: 'THIRD PARTY' },
              ];

              const totalNominal = yearlySummaryData.reduce((s, m) => s + m.nominal, 0);
              const totalMtdRevenue = yearlySummaryData.reduce(
                (s, m) => s + m.mtdRevenue,
                0,
              );
              const totalNominalBudget = yearlySummaryData.reduce(
                (s, m) => s + m.nominalBudget,
                0,
              );
              const totalByCategory = categoryCols.map((col) =>
                yearlySummaryData.reduce((s, m) => s + m.catTotals[col.key], 0),
              );
              const activeMonthPct =
                yearlySummaryData.find((m) => m.budgetPct !== null)?.budgetPct ?? null;
              const totalBudgetPct =
                totalMtdRevenue > 0 && totalNominalBudget > 0
                  ? Number(((totalNominalBudget / totalMtdRevenue) * 100).toFixed(2))
                  : activeMonthPct;
              const yr = now.getFullYear();
              const prevDecPc = scopedMenuRecords
                .filter((r) => r.date?.startsWith(`${yr - 1}-12`))
                .reduce((s, r) => s + parseNumericInput(r.vals?.[2]), 0);
              const latestPcMom = computeLatestActiveMomDelta(
                yearlySummaryData.map((m) => m.nominal),
                {
                  prevYearDec: prevDecPc > 0 ? prevDecPc : null,
                  maxMonthIdx: effectiveToday.getMonth(),
                },
              );

              return (
                <ReportPeriodTable
                  title={`REKAP TAHUNAN PATTY CASH (JANUARI – DESEMBER ${yr})`}
                  headers={[
                    { label: 'BULAN', align: 'left' },
                    { label: 'MTD REVENUE' },
                    ...categoryCols.map((c) => ({ label: c.label })),
                    { label: 'TOTAL PENGELUARAN' },
                    { label: 'VS BULAN LALU' },
                    { label: 'NOMINAL BUDGET PATTY CASH' },
                    { label: 'PERFORMANCE VS PERSENTASE BUDGET' },
                  ]}
                  rows={yearlySummaryData.map((mo, mIdx) => {
                    const hasItems = mo.pcItems.length > 0;
                    const rowKey = `pc-yr-${mo.monthName}`;
                    const isExpanded = Boolean(expandedPattyYearMonths[rowKey]);
                    const prevNominal =
                      mIdx === 0
                        ? prevDecPc > 0
                          ? prevDecPc
                          : null
                        : yearlySummaryData[mIdx - 1].nominal;
                    const budgetLabel =
                      mo.nominalBudget > 0
                        ? mo.budgetPct !== null
                          ? `${formatRupiah(mo.nominalBudget)} (${mo.budgetPct.toLocaleString('id-ID', { maximumFractionDigits: 2 })}%)`
                          : formatRupiah(mo.nominalBudget)
                        : mo.budgetPct !== null
                          ? `Rp 0 (${mo.budgetPct.toLocaleString('id-ID', { maximumFractionDigits: 2 })}%)`
                          : '-';

                    return {
                      key: rowKey,
                      expandable: hasItems,
                      expanded: isExpanded,
                      onToggleExpand: hasItems
                        ? () =>
                            setExpandedPattyYearMonths((prev) => ({
                              ...prev,
                              [rowKey]: !prev[rowKey],
                            }))
                        : undefined,
                      expandedContent: hasItems ? (
                        <div className="overflow-x-auto rounded-xl border border-indigo-100 bg-white p-2.5">
                          <div className="mb-1.5 text-[10px] font-extrabold tracking-wide text-[#1E2A8A] uppercase">
                            Detail Item Patty Cash · {mo.monthName} {yr} ({mo.pcItems.length} baris)
                          </div>
                          <table className="w-full border-collapse text-[11px]">
                            <thead>
                              <tr className="bg-[#EEF2FF] text-[10px] font-bold text-[#1E2A8A]">
                                <th className="px-2 py-1.5 text-left whitespace-nowrap">TANGGAL</th>
                                <th className="px-2 py-1.5 text-left whitespace-nowrap">OUTLET</th>
                                <th className="px-2 py-1.5 text-left whitespace-nowrap">KATEGORI</th>
                                <th className="px-2 py-1.5 text-left whitespace-nowrap">NAMA ITEM</th>
                                <th className="px-2 py-1.5 text-right whitespace-nowrap">NOMINAL</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 font-mono tabular-nums text-slate-800">
                              {mo.pcItems.map((it) => (
                                <tr key={it.key}>
                                  <td className="px-2 py-1 text-left whitespace-nowrap">{it.date}</td>
                                  <td className="px-2 py-1 text-left font-sans whitespace-nowrap">{it.outlet}</td>
                                  <td className="px-2 py-1 text-left font-sans whitespace-nowrap">{it.category}</td>
                                  <td className="px-2 py-1 text-left font-sans font-semibold whitespace-nowrap">
                                    {it.itemName}
                                    {it.source === 'manual' && (
                                      <span className="ml-1.5 rounded bg-slate-100 px-1 py-0.5 text-[9px] font-bold text-slate-500">
                                        Manual
                                      </span>
                                    )}
                                  </td>
                                  <td className="px-2 py-1 text-right font-bold whitespace-nowrap">
                                    {formatRupiah(it.nominal)}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      ) : undefined,
                      cells: [
                        mo.monthName,
                        mo.mtdRevenue > 0 ? formatRupiah(mo.mtdRevenue) : '-',
                        ...categoryCols.map((col) => {
                          const catVal = mo.catTotals[col.key];
                          return catVal > 0 ? (
                            formatRupiah(catVal)
                          ) : (
                            <span key={`${rowKey}-${col.key}`} className="text-slate-400">
                              -
                            </span>
                          );
                        }),
                        formatRupiah(mo.nominal),
                        <MomGrowthBadge
                          key={`pc-mom-${mIdx}`}
                          current={mo.nominal}
                          previous={prevNominal}
                          invertColor
                          isFutureEmpty={mIdx > effectiveToday.getMonth() && mo.nominal === 0}
                          prevLabel={
                            mIdx === 0
                              ? `Des ${yr - 1}`
                              : yearlySummaryData[mIdx - 1].monthName
                          }
                        />,
                        budgetLabel,
                        renderPerfVsBudget(
                          mo.nominal,
                          mo.mtdRevenue,
                          mo.nominalBudget,
                          mo.budgetPct,
                        ),
                      ],
                    };
                  })}
                  footer={[
                    `TOTAL ${yr}`,
                    totalMtdRevenue > 0 ? formatRupiah(totalMtdRevenue) : '-',
                    ...totalByCategory.map((catSum) =>
                      catSum > 0 ? formatRupiah(catSum) : '-',
                    ),
                    formatRupiah(totalNominal),
                    <span
                      key="pc-yr-foot-mom"
                      className={`font-mono font-bold ${getMomColorClass(latestPcMom.delta, true)}`}
                    >
                      {latestPcMom.label}
                    </span>,
                    totalNominalBudget > 0
                      ? totalBudgetPct !== null
                        ? `${formatRupiah(totalNominalBudget)} (${totalBudgetPct.toLocaleString('id-ID', { maximumFractionDigits: 2 })}%)`
                        : formatRupiah(totalNominalBudget)
                      : '-',
                    renderPerfVsBudget(
                      totalNominal,
                      totalMtdRevenue,
                      totalNominalBudget,
                      totalBudgetPct,
                    ),
                  ]}
                />
              );
            })()}

            <ReportPeriodTable
              title="PATTY CASH PER OUTLET"
              headers={[
                { label: 'OUTLET', align: 'left' },
                { label: 'EXPENSES TODAY' },
                { label: 'EXPENSES PERIODE' },
                { label: 'BUDGET' },
                { label: 'SISA BUDGET' },
                { label: 'PATTY CASH' },
              ]}
              rows={periodData.cards.map((r) => ({
                key: `pc-out-${r.name}`,
                cells: [
                  r.name,
                  formatRupiah(r.pattyTodayExp),
                  formatRupiah(r.pattyMtdExp),
                  r.pattyCashPercent !== null
                    ? `${formatRupiah(r.pattyBudget)} (${r.pattyCashPercent}%)`
                    : formatRupiah(r.pattyBudget),
                  formatRupiah(r.pattyRemaining),
                  formatRupiah(r.pattyCash),
                ],
              }))}
              footer={[
                'TOTAL',
                formatRupiah(periodData.totals.totalPattyTodayExp),
                formatRupiah(periodData.totals.totalPattyMtdExp),
                formatRupiah(periodData.totals.totalPattyBudget),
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
        ) : isManPower ||
          isOvertime ||
          isLostFound ||
          isMenuStrategi ||
          isMenuProjection ||
          isQualityAssurance ||
          isListAsset ||
          isCompetencyTest ||
          isManagerTableVisit ||
          isOperationalIssue ||
          isGuestComplaintReport ||
          isMtdBudgetMenu ? (
          filteredRecords.length > 0 ? (
            <div className="space-y-3">
              {filteredRecords.map((item) => {
                const submittedTime = new Date(item.ts).toLocaleTimeString('id-ID', {
                  hour: '2-digit',
                  minute: '2-digit',
                });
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
                    <dl className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      {(menu.fields ?? []).map((field, idx) => {
                        const val = item.vals?.[idx];
                        const displayVal =
                          isSpecialMenuWithTax(menu.id) && idx === 2 && val && val.trim() !== ''
                            ? formatRupiah(getSpecialMenuRecordNominal(item))
                            : val && val.trim() !== ''
                              ? val
                              : '-';
                        return (
                          <div
                            key={`${field.label}-${idx}`}
                            className="rounded-lg border border-slate-200/70 bg-white px-3 py-2"
                          >
                            <dt className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
                              {field.label}
                            </dt>
                            <dd className="mt-0.5 text-sm font-semibold text-slate-900 tabular-nums break-words">
                              {displayVal}
                            </dd>
                          </div>
                        );
                      })}
                    </dl>
                  </article>
                );
              })}
            </div>
          ) : null
        ) : filteredRecords.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 bg-[#F4F5F9]/60 p-8 text-center">
            <p className="text-sm font-bold text-slate-800">
              {scopedMenuRecords.length === 0
                ? `Belum ada laporan ${menu.label}`
                : 'Tidak ada laporan untuk filter tanggal tersebut'}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {scopedMenuRecords.length === 0
                ? 'Kirim data melalui form Input agar tampil di daftar laporan ini.'
                : 'Coba pilih periode atau tanggal lain.'}
            </p>
            <button
              type="button"
              onClick={
                scopedMenuRecords.length === 0
                  ? onOpenInput
                  : () => {
                      if (!lockedOutlet) setManualOutletFilter('');
                      setDateFilter('');
                      setDateRange(null);
                      setReportDateFilter(null);
                    }
              }
              className="mt-4 inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#6C3BFF] px-4 py-2 text-xs font-bold text-white hover:bg-[#5B2BE8]"
            >
              {scopedMenuRecords.length === 0 ? 'Buka Form Input' : 'Reset Filter'}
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

              if (isReservasi) {
                const resDateFmt = formatReservasiDateLabel(item.date);
                const guestName = item.vals?.[0]?.trim() || '-';
                const tableNo = item.vals?.[1]?.trim() || '-';
                const waktu = item.vals?.[2]?.trim() || '-';
                const pax = parseNumericInput(item.vals?.[3]);
                const area = item.vals?.[4]?.trim() || '-';
                const request = item.vals?.[5]?.trim() || '-';
                const penerima = item.vals?.[6]?.trim() || '-';
                const jam = item.vals?.[7]?.trim();
                const phoneNo = item.vals?.[8]?.trim() || '-';
                const pilihanMenu = item.vals?.[9]?.trim() || '-';
                const kategoriReservasi = item.vals?.[13]?.trim() || '';
                const waktuDisp = formatWaktuReservasiDisplay(waktu, jam);
                const waktuKind = classifyWaktuReservasi(waktu, jam);
                const areaLower = area.toLowerCase();
                const isNonSmoking = areaLower.includes('non');
                const resStatus = getReservasiStatus(item);
                const isRescheduling = rescheduleTargetTs === item.ts;

                return (
                  <article
                    key={`${item.menu}-${item.ts}`}
                    className={`rounded-xl border p-4 ${
                      resStatus === 'cancel'
                        ? 'border-red-200/80 bg-red-50/30'
                        : 'border-slate-200/80 bg-[#F4F5F9]/50'
                    }`}
                  >
                    <div className="mb-3 flex flex-wrap items-start justify-between gap-3 border-b border-slate-200/70 pb-2.5">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h2
                            className={`text-sm font-extrabold ${
                              resStatus === 'cancel'
                                ? 'text-red-700 line-through'
                                : 'text-[#1E2A8A]'
                            }`}
                          >
                            {guestName}
                          </h2>
                          {kategoriReservasi && (
                            <span
                              className={`rounded-md px-2 py-0.5 text-[11px] font-bold ${
                                kategoriReservasi.toLowerCase().includes('sales')
                                  ? 'bg-violet-100 text-violet-900'
                                  : 'bg-sky-100 text-sky-900'
                              }`}
                            >
                              {kategoriReservasi}
                            </span>
                          )}
                          <span className="rounded-md bg-sky-100 px-2 py-0.5 font-mono text-[11px] font-extrabold text-sky-900 tabular-nums">
                            {pax > 0 ? `${pax} Pax` : '0 Pax'}
                          </span>
                          <span
                            className={`rounded-md px-2 py-0.5 text-[11px] font-bold ${
                              waktuKind === 'lunch'
                                ? 'bg-amber-100 text-amber-900'
                                : waktuKind === 'dinner'
                                  ? 'bg-indigo-100 text-indigo-900'
                                  : 'bg-slate-200 text-slate-700'
                            }`}
                          >
                            {waktuDisp}
                          </span>
                          <span
                            className={`rounded-md px-2 py-0.5 text-[11px] font-bold ${
                              isNonSmoking
                                ? 'bg-emerald-100 text-emerald-900'
                                : 'bg-orange-100 text-orange-900'
                            }`}
                          >
                            {area}
                          </span>
                        </div>
                        <p className="mt-1 text-xs font-semibold text-slate-700">
                          {resDateFmt.headline} ({resDateFmt.idFull}) · {item.outlet}
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                          Diinput {submittedTime} · Oleh:{' '}
                          <span className="font-semibold text-slate-700">
                            {item.submittedByName?.trim() || '-'}
                          </span>
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleUpdateReservasiStatus(item, 'checkin')}
                          className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
                            resStatus === 'checkin'
                              ? 'border-emerald-500 bg-emerald-600 text-white'
                              : 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                          }`}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Check in
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            isRescheduling
                              ? setRescheduleTargetTs(null)
                              : openRescheduleEditor(item)
                          }
                          className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
                            isRescheduling || resStatus === 'reschedule'
                              ? 'border-amber-400 bg-amber-100 text-amber-900'
                              : 'border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100'
                          }`}
                        >
                          <ArrowRight className="h-3.5 w-3.5" />
                          Reschedule
                        </button>
                        <button
                          type="button"
                          onClick={() => handleUpdateReservasiStatus(item, 'cancel')}
                          className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
                            resStatus === 'cancel'
                              ? 'border-red-500 bg-red-600 text-white'
                              : 'border-red-200 bg-red-50 text-red-700 hover:bg-red-100'
                          }`}
                        >
                          <X className="h-3.5 w-3.5" />
                          Cancel
                        </button>
                        {onEditRecord && (
                          <button
                            type="button"
                            onClick={() => onEditRecord(item)}
                            aria-label={`Edit reservasi ${guestName}`}
                            className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-indigo-200 bg-white px-2.5 py-1.5 text-xs font-bold text-[#1E2A8A] transition-colors hover:bg-[#EEF2FF] whitespace-nowrap shrink-0"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            Edit
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleDelete(item.ts)}
                          aria-label={`Hapus reservasi ${guestName}`}
                          className="inline-flex min-h-[36px] items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-500 transition-colors hover:bg-red-50 hover:text-red-600 whitespace-nowrap shrink-0"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Hapus
                        </button>
                      </div>
                    </div>

                    {isRescheduling && (
                      <div className="mb-3 rounded-xl border border-amber-200 bg-amber-50/80 p-3">
                        <div className="flex flex-wrap items-center gap-2.5">
                          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-900">
                            <ArrowRight className="h-3.5 w-3.5 text-amber-600" />
                            Reschedule Tanggal &amp; Waktu:
                          </span>
                          <input
                            type="date"
                            value={rescheduleDate}
                            onChange={(e) => {
                              setRescheduleDate(e.target.value);
                              setRescheduleError('');
                            }}
                            className="rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900 focus:border-[#6C3BFF] focus:outline-none"
                          />
                          <input
                            type="text"
                            inputMode="decimal"
                            placeholder="Jam 00.01 - 23.59"
                            maxLength={5}
                            value={rescheduleJam}
                            onChange={(e) => {
                              setRescheduleJam(e.target.value);
                              setRescheduleError('');
                            }}
                            className="w-36 rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 font-mono text-xs font-semibold text-slate-900 focus:border-[#6C3BFF] focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => submitRescheduleEditor(item)}
                            className="rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-amber-700"
                          >
                            Simpan Reschedule
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setRescheduleTargetTs(null);
                              setRescheduleError('');
                            }}
                            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            Batal
                          </button>
                        </div>
                        {rescheduleError && (
                          <p className="mt-1.5 text-xs font-semibold text-red-600">
                            {rescheduleError}
                          </p>
                        )}
                      </div>
                    )}

                    <dl className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-6">
                      <div className="rounded-lg border border-slate-200/70 bg-white px-3 py-2">
                        <dt className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
                          Table
                        </dt>
                        <dd className="mt-0.5 text-sm font-bold text-slate-900">
                          {tableNo}
                        </dd>
                      </div>
                      <div className="rounded-lg border border-slate-200/70 bg-white px-3 py-2">
                        <dt className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
                          Nomor Telepon
                        </dt>
                        <dd className="mt-0.5 font-mono text-sm font-bold text-slate-900 tabular-nums">
                          {phoneNo}
                        </dd>
                      </div>
                      <div className="rounded-lg border border-slate-200/70 bg-white px-3 py-2">
                        <dt className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
                          Pilihan Menu
                        </dt>
                        <dd className="mt-0.5 text-sm font-bold text-slate-900">
                          {pilihanMenu}
                        </dd>
                      </div>
                      <div className="rounded-lg border border-slate-200/70 bg-white px-3 py-2">
                        <dt className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
                          Penerima Reservasi
                        </dt>
                        <dd className="mt-0.5 text-sm font-bold text-slate-900">
                          {penerima}
                        </dd>
                      </div>
                      <div className="rounded-lg border border-slate-200/70 bg-white px-3 py-2">
                        <dt className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
                          Guest Request
                        </dt>
                        <dd className="mt-0.5 text-sm font-semibold text-slate-900 break-words">
                          {request}
                        </dd>
                      </div>
                      <div className="rounded-lg border border-slate-200/70 bg-white px-3 py-2">
                        <dt className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
                          Remark
                        </dt>
                        <dd className="mt-0.5 text-xs">
                          {renderReservasiRemark(item)}
                        </dd>
                      </div>
                    </dl>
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
                        const displayVal =
                          isSpecialMenuWithTax(menu.id) && idx === 2 && val && val.trim() !== ''
                            ? formatRupiah(getSpecialMenuRecordNominal(item))
                            : val && val.trim() !== ''
                              ? val
                              : '-';
                        return (
                          <div
                            key={`${field.label}-${idx}`}
                            className="rounded-lg border border-slate-200/70 bg-white px-3 py-2"
                          >
                            <dt className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
                              {field.label}
                            </dt>
                            <dd className="mt-0.5 text-sm font-semibold text-slate-900 tabular-nums break-words">
                              {displayVal}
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

      {isReservasi && (
        <ReservasiAiUploadModal
          open={showAiReservasiModal}
          initialOutlet={lockedOutlet || outletFilter}
          isOutletLocked={Boolean(lockedOutlet)}
          defaultDate={dateFilter || getTodayDateISO(effectiveToday)}
          onClose={() => setShowAiReservasiModal(false)}
          onSaved={() => {
            setRecords(loadReportsForMenu(menu.id));
            onDataChange?.();
          }}
        />
      )}
    </section>
  );
}
