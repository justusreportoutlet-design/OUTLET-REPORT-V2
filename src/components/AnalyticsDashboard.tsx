import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  CalendarCheck,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  CreditCard,
  Eye,
  EyeOff,
  ExternalLink,
  FileCode2,
  FileDown,
  Files,
  ImageDown,
  Lock,
  Menu,
  Smile,
  Sparkles,
  Star,
  Store,
  Target,
  TrendingUp,
  X,
} from 'lucide-react';
import { MENUS, OUTLETS } from '../data/menus';
import type { SubmissionRecord } from '../types/report';
import {
  REPORT_FILTER_EVENT,
  computeAnalytics,
  computeOutletPeriodData,
  formatDateRangeLabelID,
  formatRupiah,
  formatVarianceRupiah,
  getReportDateFilter,
  getTodayDateISO,
  parseNumericInput,
  resolveEffectiveTodayDate,
  type ReportDateRange,
} from '../utils/analytics';
import { getCurrentMtdPeriod } from '../utils/mtdBudgetPeriod';
import { useCurrentDayDate } from '../utils/useCurrentDayDate';
import { ReportDateFilterBar } from './ReportDateFilterBar';
import {
  RESERVASI_CHECKIN_LOCK_MS,
  buildWaReservasiText,
  buildWaReservasiTomorrowText,
  classifyWaktuReservasi,
  format24hFromEpoch,
  formatLockRemaining,
  formatReservasiDateLabel,
  formatWaktuReservasiDisplay,
  getReservasiStatus,
} from './ReservasiFormFields';
import { SpecialMenuRecapSection } from './SpecialMenuRecapSection';
import {
  getOvertimeCutOffPeriod,
  loadOvertimeSummaryStrict,
} from './WeeklyOvertimeSection';
import {
  downloadAllMenusReportHtml,
  downloadAllMenusReportPdf,
  downloadMenuReportHtml,
  downloadMenuReportPdf,
} from '../utils/pdfReport';
import { ReportExportButtons } from './ReportExportButtons';
import {
  loadAllOutletsDashboardData,
  loadDashboardOutletData,
} from '../utils/cloudSync';
import {
  copyPlainTextSyncOrAsync,
  copyReservasiImageToClipboard,
  downloadHtmlFile,
  exportReservasiRecapImageAndShare,
  exportReservasiTomorrowImageAndShare,
  loadReservasiShowPhonePref,
  saveReservasiShowPhonePref,
  type ReservasiImageExportResult,
  type ReservasiTomorrowImageExportResult,
} from '../utils/reservasiImageExport';
import { ReservasiAiUploadModal } from './ReservasiAiUploadModal';
import { DashboardMenuAndLostFoundSection } from './DashboardMenuAndLostFoundSection';
import { DashboardMenuProjectionSection } from './DashboardMenuProjectionSection';
import { DashboardManagerTableVisitSection } from './DashboardManagerTableVisitSection';
import { DashboardManpowerAndCompetencySection } from './DashboardManpowerAndCompetencySection';
import { DashboardRevenueVsLastMonthChart } from './DashboardRevenueVsLastMonthChart';
import { MigrationButtonCard } from './MigrationButtonCard';
import { getManpowerRegularVsCasualCounts } from './ManpowerTableSection';

interface AnalyticsDashboardProps {
  records: SubmissionRecord[];
  inputOutlet?: string;
  onOpenDrawer: () => void;
  onOpenMenuReport: (menuId: string) => void;
  onDataChange?: () => void;
}

function MetricRow({
  label,
  value,
  tone = 'default',
}: {
  label: string;
  value: string;
  tone?: 'default' | 'positive' | 'negative';
}) {
  const toneClass =
    tone === 'positive'
      ? 'text-emerald-600'
      : tone === 'negative'
        ? 'text-red-600'
        : 'text-slate-900';

  return (
    <div className="flex items-center justify-between gap-4 border-b border-dashed border-slate-200/80 py-2 text-sm last:border-b-0">
      <span className="text-slate-600">{label}</span>
      <span className={`font-mono font-bold tabular-nums ${toneClass}`}>{value}</span>
    </div>
  );
}

function SectionBand({
  title,
  bgClass,
  textClass,
  icon,
}: {
  title: string;
  bgClass: string;
  textClass: string;
  icon: React.ReactNode;
}) {
  return (
    <div
      className={`mt-4 mb-1 flex items-center gap-2 rounded-xl px-3.5 py-2.5 text-xs font-extrabold tracking-wider uppercase first:mt-2 ${bgClass} ${textClass}`}
    >
      {icon}
      <span>{title}</span>
    </div>
  );
}

export function AnalyticsDashboard({
  records,
  inputOutlet = '',
  onOpenDrawer,
  onOpenMenuReport,
  onDataChange,
}: AnalyticsDashboardProps) {
  const [selectedOutlet, setSelectedOutlet] = useState<string>(
    () => inputOutlet.trim() || 'ALL',
  );
  const [budgetVersion, setBudgetVersion] = useState(0);
  const [dateRange, setDateRange] = useState<ReportDateRange | null>(() =>
    getReportDateFilter(),
  );
  const [copiedWaReservasi, setCopiedWaReservasi] = useState(false);
  const [copiedWaTomorrow, setCopiedWaTomorrow] = useState(false);
  const [copiedHtmlImg, setCopiedHtmlImg] = useState(false);
  const [copiedTomorrowImg, setCopiedTomorrowImg] = useState(false);
  const [showReservasiPhone, setShowReservasiPhone] = useState<boolean>(() =>
    loadReservasiShowPhonePref(),
  );
  const [htmlImageExport, setHtmlImageExport] =
    useState<ReservasiImageExportResult | null>(null);
  const [tomorrowHtmlExport, setTomorrowHtmlExport] =
    useState<ReservasiTomorrowImageExportResult | null>(null);
  const [showAiReservasiModal, setShowAiReservasiModal] = useState(false);
  const [resNowMs, setResNowMs] = useState<number>(() => Date.now());
  const [reservasiDayOffset, setReservasiDayOffset] = useState<number>(0);
  const now = useCurrentDayDate();

  useEffect(() => {
    const timer = window.setInterval(() => setResNowMs(Date.now()), 15000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    setReservasiDayOffset(0);
  }, [dateRange?.start, dateRange?.end]);

  useEffect(() => {
    const nextDefault = inputOutlet.trim() || 'ALL';
    setSelectedOutlet(nextDefault);
    try {
      localStorage.setItem(
        'viewOutlet',
        nextDefault === 'ALL' ? 'Semua Outlet' : nextDefault,
      );
    } catch {
      // Ignore storage errors
    }
  }, [inputOutlet]);

  useEffect(() => {
    const refreshBudget = () => {
      setBudgetVersion((v) => v + 1);
    };
    const syncDateRange = () => setDateRange(getReportDateFilter());
    window.addEventListener('storage', refreshBudget);
    window.addEventListener('focus', refreshBudget);
    window.addEventListener('overtime-updated', refreshBudget);
    window.addEventListener('manpower-updated', refreshBudget);
    window.addEventListener(REPORT_FILTER_EVENT, syncDateRange);
    return () => {
      window.removeEventListener('storage', refreshBudget);
      window.removeEventListener('focus', refreshBudget);
      window.removeEventListener('overtime-updated', refreshBudget);
      window.removeEventListener('manpower-updated', refreshBudget);
      window.removeEventListener(REPORT_FILTER_EVENT, syncDateRange);
    };
  }, []);

  const handleSelectOutlet = (next: string) => {
    setSelectedOutlet(next);
    setBudgetVersion((v) => v + 1);
    try {
      localStorage.setItem(
        'viewOutlet',
        next === 'ALL' ? 'Semua Outlet' : next,
      );
    } catch {
      // Ignore storage errors
    }
    const loader =
      next === 'ALL'
        ? loadAllOutletsDashboardData(outletOptions, inputOutlet)
        : loadDashboardOutletData(next, inputOutlet);
    void loader.then(() => {
      setBudgetVersion((v) => v + 1);
      onDataChange?.();
    });
  };

  const formattedDate = useMemo(
    () =>
      now.toLocaleDateString('id-ID', {
        day: '2-digit',
        month: 'long',
        year: 'numeric',
      }),
    [now],
  );

  const summary = useMemo(
    () => computeAnalytics(records, selectedOutlet, now, dateRange),
    [records, selectedOutlet, now, budgetVersion, dateRange],
  );

  const effectiveTodayLabel = useMemo(() => {
    const iso = summary.effectiveTodayISO;
    const dt = new Date(
      Number(iso.slice(0, 4)),
      Number(iso.slice(5, 7)) - 1,
      Number(iso.slice(8, 10)),
    );
    return Number.isNaN(dt.getTime())
      ? formattedDate
      : dt.toLocaleDateString('id-ID', {
          day: '2-digit',
          month: 'long',
          year: 'numeric',
        });
  }, [summary.effectiveTodayISO, formattedDate]);

  const outletOptions = useMemo(() => {
    const merged = new Set<string>([...OUTLETS, ...summary.outlets]);
    return Array.from(merged);
  }, [summary.outlets]);

  const currentPeriod = useMemo(
    () => getCurrentMtdPeriod(new Date(summary.effectiveTodayISO + 'T00:00:00')),
    [summary.effectiveTodayISO],
  );

  const targetOutlets = useMemo(
    () => (selectedOutlet === 'ALL' ? outletOptions : [selectedOutlet]),
    [selectedOutlet, outletOptions],
  );

  const outletBudgetCards = useMemo(
    () =>
      computeOutletPeriodData(
        records,
        targetOutlets,
        'bulanan',
        now,
        summary.budgetPattyCash,
        dateRange,
      ).cards,
    [
      records,
      targetOutlets,
      now,
      budgetVersion,
      summary.budgetPattyCash,
      dateRange,
    ],
  );

  const cardTotals = useMemo(() => {
    let totalMtdRev = 0;
    let totalMtdBudget = 0;
    let totalMtdCover = 0;
    let totalForecastProjected = 0;
    let totalForecastRemaining = 0;
    let totalAvgWeekday = 0;
    let totalAvgWeekend = 0;
    let sisaHari = 0;
    let weekdaySisa = 0;
    let weekendSisa = 0;
    for (const card of outletBudgetCards) {
      totalMtdRev += card.mtdRev;
      totalMtdBudget += card.mtdBudget;
      totalMtdCover += card.totalCover;
      totalForecastProjected += card.forecastProjected;
      totalForecastRemaining += card.forecastRemaining;
      totalAvgWeekday += card.avgWeekday;
      totalAvgWeekend += card.avgWeekend;
      sisaHari = card.sisaHari;
      weekdaySisa = card.weekdaySisa;
      weekendSisa = card.weekendSisa;
    }
    return {
      totalMtdRev,
      totalMtdBudget,
      totalMtdCover,
      totalForecastProjected,
      totalForecastRemaining,
      totalAvgWeekday,
      totalAvgWeekend,
      sisaHari,
      weekdaySisa,
      weekendSisa,
      totalVariance: totalMtdRev - totalMtdBudget,
    };
  }, [outletBudgetCards]);

  const overtimeSummary = useMemo(() => {
    const effectiveDate = resolveEffectiveTodayDate(now, dateRange, '');
    const cutOff = getOvertimeCutOffPeriod(effectiveDate);
    let totalHours = 0;
    let serviceHours = 0;
    let barHours = 0;
    let kitchenHours = 0;
    let totalBudget = 0;
    let totalCost = 0;

    const mtdRevByOutlet = new Map<string, number>();
    for (const card of outletBudgetCards) {
      mtdRevByOutlet.set(card.name, card.mtdRev);
    }

    let totalMpAll = 0;

    const rows = targetOutlets.map((outletName) => {
      const ot = loadOvertimeSummaryStrict(outletName, effectiveDate);
      const weeks = ot.weeks ?? [];
      const svc = weeks.reduce((s, w) => s + w.service, 0);
      const bar = weeks.reduce((s, w) => s + w.bar, 0);
      const kit = weeks.reduce((s, w) => s + w.kitchen, 0);
      const hours = svc + bar + kit;
      const budget = weeks.reduce((s, w) => s + (w.budget || 0), 0);
      const cost = hours * (ot.rate || 0);
      const mtdRev = mtdRevByOutlet.get(outletName) ?? 0;
      const pctVsMtdRev = mtdRev > 0 ? (cost / mtdRev) * 100 : 0;
      const mpCounts = getManpowerRegularVsCasualCounts(outletName);
      const totalMp = mpCounts.regular;
      const avgOvertime = totalMp > 0 ? hours / totalMp : 0;

      totalHours += hours;
      serviceHours += svc;
      barHours += bar;
      kitchenHours += kit;
      totalBudget += budget;
      totalCost += cost;
      totalMpAll += totalMp;

      return {
        outletName,
        totalMp,
        hours,
        avgOvertime,
        cost,
        budget,
        mtdRev,
        pctVsMtdRev,
      };
    });

    const mtdRevenue = summary.mtdRevenue;
    const percentVsMtdRev = mtdRevenue > 0 ? (totalCost / mtdRevenue) * 100 : 0;
    const budgetVariance = totalBudget - totalCost;
    const avgOvertimeAll = totalMpAll > 0 ? totalHours / totalMpAll : 0;

    return {
      cutOff,
      totalHours,
      totalMp: totalMpAll,
      avgOvertime: avgOvertimeAll,
      serviceHours,
      barHours,
      kitchenHours,
      totalBudget,
      totalCost,
      budgetVariance,
      mtdRevenue,
      percentVsMtdRev,
      rows,
    };
  }, [targetOutlets, outletBudgetCards, summary.mtdRevenue, now, dateRange, budgetVersion]);

  const activeOutletLabel =
    selectedOutlet === 'ALL' ? 'Semua Outlet' : selectedOutlet;

  const reservasiDashboardData = useMemo(() => {
    const todayISO = summary.effectiveTodayISO;
    const [y, m, d] = todayISO.split('-').map(Number);
    const getOffsetISO = (offset: number) =>
      getTodayDateISO(new Date(y, (m || 1) - 1, (d || 1) + offset));
    const getSlideTitle = (offset: number, slotNo: number) => {
      if (offset === 0) return `${slotNo}. Reservasi Today`;
      if (offset === 1) return `${slotNo}. Reservasi Tomorrow`;
      if (offset === -1) return `${slotNo}. Reservasi Kemarin`;
      if (offset === 2) return `${slotNo}. Reservasi Lusa`;
      if (offset > 2) return `${slotNo}. Reservasi H+${offset}`;
      return `${slotNo}. Reservasi H${offset}`;
    };

    const tomorrowISO = getOffsetISO(1);
    const slide1Offset = reservasiDayOffset;
    const slide2Offset = reservasiDayOffset + 1;
    const slide1ISO = getOffsetISO(slide1Offset);
    const slide2ISO = getOffsetISO(slide2Offset);

    const scoped = records.filter(
      (r) =>
        r.menu === 'reservasi' &&
        (selectedOutlet === 'ALL' || (r.outlet ?? '').trim() === selectedOutlet),
    );

    const sortReservations = (list: SubmissionRecord[]) =>
      list.slice().sort((a, b) => {
        const slotWeight = (rec: SubmissionRecord) => {
          const kind = classifyWaktuReservasi(rec.vals?.[2], rec.vals?.[7]);
          return kind === 'lunch' ? 0 : kind === 'dinner' ? 1 : 2;
        };
        const sw = slotWeight(a) - slotWeight(b);
        if (sw !== 0) return sw;
        const jamA = (a.vals?.[7] ?? '').trim();
        const jamB = (b.vals?.[7] ?? '').trim();
        if (jamA !== jamB) return jamA.localeCompare(jamB);
        return a.ts - b.ts;
      });

    const sumPax = (list: SubmissionRecord[]) =>
      list.reduce((s, r) => s + parseNumericInput(r.vals?.[3]), 0);

    const todayList = sortReservations(scoped.filter((r) => r.date === todayISO));
    const tomorrowList = sortReservations(
      scoped.filter((r) => r.date === tomorrowISO),
    );
    const slide1List = sortReservations(scoped.filter((r) => r.date === slide1ISO));
    const slide2List = sortReservations(scoped.filter((r) => r.date === slide2ISO));

    const activeToday = todayList.filter((r) => getReservasiStatus(r) !== 'cancel');
    const activeTomorrow = tomorrowList.filter(
      (r) => getReservasiStatus(r) !== 'cancel',
    );
    const activeSlide1 = slide1List.filter((r) => getReservasiStatus(r) !== 'cancel');
    const activeSlide2 = slide2List.filter((r) => getReservasiStatus(r) !== 'cancel');

    const formatShortDate = (iso: string) => {
      const [sy, sm, sd] = iso.split('-').map(Number);
      const dt = new Date(sy, (sm || 1) - 1, sd || 1);
      return dt.toLocaleDateString('id-ID', {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
      });
    };

    const hasDateRange = Boolean(dateRange?.start && dateRange?.end);
    const rangeStartISO = hasDateRange ? dateRange!.start : '';
    const rangeEndISO = hasDateRange ? dateRange!.end : '';

    const headingText = hasDateRange
      ? rangeStartISO === rangeEndISO
        ? `Reservasi ${formatShortDate(rangeStartISO)}`
        : `Reservasi ${formatDateRangeLabelID(dateRange!).replace(' to ', ' - ')}`
      : reservasiDayOffset === 0
        ? 'Reservasi Today & Tomorrow'
        : `Reservasi ${formatShortDate(slide1ISO)} & ${formatShortDate(slide2ISO)}`;

    const slide1 = {
      iso: slide1ISO,
      title: getSlideTitle(slide1Offset, 1),
      label: formatReservasiDateLabel(slide1ISO).headline,
      list: slide1List,
      activeCount: activeSlide1.length,
      pax: sumPax(activeSlide1),
    };
    const slide2 = {
      iso: slide2ISO,
      title: getSlideTitle(slide2Offset, 2),
      label: formatReservasiDateLabel(slide2ISO).headline,
      list: slide2List,
      activeCount: activeSlide2.length,
      pax: sumPax(activeSlide2),
    };

    let slides = [slide1, slide2];
    let rangeFilteredList: SubmissionRecord[] = [];
    if (hasDateRange) {
      rangeFilteredList = sortReservations(
        scoped.filter((r) => r.date >= rangeStartISO && r.date <= rangeEndISO),
      );
      const uniqueDates = Array.from(
        new Set(rangeFilteredList.map((r) => r.date).filter(Boolean)),
      ).sort();
      if (uniqueDates.length > 0) {
        slides = uniqueDates.map((iso, idx) => {
          const list = sortReservations(
            rangeFilteredList.filter((r) => r.date === iso),
          );
          const active = list.filter((r) => getReservasiStatus(r) !== 'cancel');
          return {
            iso,
            title: `${idx + 1}. Reservasi ${formatShortDate(iso)}`,
            label: formatReservasiDateLabel(iso).headline,
            list,
            activeCount: active.length,
            pax: sumPax(active),
          };
        });
      } else if (rangeStartISO === rangeEndISO) {
        slides = [
          {
            iso: rangeStartISO,
            title: `1. Reservasi ${formatShortDate(rangeStartISO)}`,
            label: formatReservasiDateLabel(rangeStartISO).headline,
            list: [],
            activeCount: 0,
            pax: 0,
          },
        ];
      } else {
        slides = [
          {
            iso: `${rangeStartISO} - ${rangeEndISO}`,
            title: `Reservasi ${formatDateRangeLabelID(dateRange!).replace(' to ', ' - ')}`,
            label: 'Rentang Filter Tanggal',
            list: [],
            activeCount: 0,
            pax: 0,
          },
        ];
      }
    }

    return {
      todayISO,
      tomorrowISO,
      todayLabel: formatReservasiDateLabel(todayISO).headline,
      tomorrowLabel: formatReservasiDateLabel(tomorrowISO).headline,
      todayList,
      tomorrowList,
      todayActiveCount: activeToday.length,
      tomorrowActiveCount: activeTomorrow.length,
      todayPax: sumPax(activeToday),
      tomorrowPax: sumPax(activeTomorrow),
      headingText,
      rangeShortLabel: hasDateRange
        ? formatDateRangeLabelID(dateRange!).replace(' to ', ' - ')
        : `${formatShortDate(slide1ISO)} — ${formatShortDate(slide2ISO)}`,
      isFilteredByDateRange: hasDateRange,
      rangeFilteredList,
      slide1,
      slide2,
      slides,
    };
  }, [records, selectedOutlet, summary.effectiveTodayISO, reservasiDayOffset, dateRange]);

  const renderDashReservasiBadge = (rec: SubmissionRecord) => {
    const status = getReservasiStatus(rec);
    if (status === 'cancel') {
      return (
        <span className="mt-0.5 inline-flex items-center gap-1 text-[10px] font-bold text-red-600">
          <span className="inline-flex h-4 w-4 items-center justify-center rounded bg-red-100 text-red-600">
            <X className="h-3 w-3 stroke-[2.75]" />
          </span>
          Cancel
        </span>
      );
    }
    if (status === 'reschedule') {
      return (
        <span className="mt-0.5 inline-flex items-center gap-1 text-[10px] font-bold text-amber-700">
          <span className="inline-flex h-4 w-4 items-center justify-center rounded bg-amber-100 text-amber-600">
            <ArrowRight className="h-3 w-3 stroke-[2.75]" />
          </span>
          Reschedule
        </span>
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
        <span className="mt-0.5 inline-flex flex-wrap items-center gap-1 text-[10px] font-bold text-emerald-700">
          <span className="inline-flex h-4 w-4 items-center justify-center rounded bg-emerald-100 text-emerald-600">
            <CheckCircle2 className="h-3 w-3 stroke-[2.5]" />
          </span>
          <span>Check in</span>
          {isLocked && (
            <span className="font-semibold text-amber-700">
              · Terkunci s/d {format24hFromEpoch(unlockAtMs)} ({formatLockRemaining(unlockAtMs - resNowMs)})
            </span>
          )}
        </span>
      );
    }
    return null;
  };

  const chartItems = useMemo(
    () => [
      {
        label: 'MTD Forecast',
        value: summary.mtdForecastRevenue,
        color: '#F59E0B',
      },
      {
        label: 'Today Target',
        value: summary.todayTarget,
        color: '#94A3B8',
      },
      {
        label: 'MTD Rev',
        value: summary.mtdRevenue,
        color: '#6C3BFF',
      },
      {
        label: 'MTD Budget',
        value: summary.mtdBudget,
        color: '#3B82F6',
      },
    ],
    [summary],
  );

  const maxChartValue = Math.max(1, ...chartItems.map((item) => item.value));

  return (
    <div id="dashboardPage" data-page="dashboard" className="space-y-4">
      {/* Header Row */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-black tracking-tight text-slate-900 sm:text-2xl">
            Dashboard Analitik
          </h1>
          <p className="mt-0.5 text-xs font-medium text-slate-500 tabular-nums">
            {effectiveTodayLabel} · {activeOutletLabel}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            aria-label="Filter outlet"
            value={selectedOutlet}
            onChange={(e) => handleSelectOutlet(e.target.value)}
            className="min-h-[40px] rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-xs focus:border-[#6C3BFF] focus:outline-none"
          >
            <option value="ALL">Semua Outlet ({outletOptions.length})</option>
            {outletOptions.map((outlet) => (
              <option key={outlet} value={outlet}>
                {outlet}
              </option>
            ))}
          </select>

          <button
            type="button"
            title="Mengikuti filter tanggal utama (default tanggal 1 – akhir bulan; Overtime tetap cut-off 26 – 25)"
            onClick={() =>
              downloadAllMenusReportPdf({
                allRecords: records,
                outletFilter: selectedOutlet === 'ALL' ? '' : selectedOutlet,
                effectiveToday: resolveEffectiveTodayDate(now, dateRange, ''),
                period: 'bulanan',
                dateRange,
                includePhone: showReservasiPhone,
              })
            }
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-extrabold text-rose-700 shadow-xs transition-colors hover:bg-rose-100 whitespace-nowrap shrink-0"
          >
            <Files className="h-3.5 w-3.5" />
            PDF Semua Laporan
          </button>

          <button
            type="button"
            title="Mengikuti filter tanggal utama (default tanggal 1 – akhir bulan; Overtime tetap cut-off 26 – 25)"
            onClick={() =>
              downloadAllMenusReportHtml({
                allRecords: records,
                outletFilter: selectedOutlet === 'ALL' ? '' : selectedOutlet,
                effectiveToday: resolveEffectiveTodayDate(now, dateRange, ''),
                period: 'bulanan',
                dateRange,
                includePhone: showReservasiPhone,
              })
            }
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-indigo-200 bg-[#EEF2FF] px-3.5 py-2 text-xs font-extrabold text-[#1E2A8A] shadow-xs transition-colors hover:bg-indigo-100 whitespace-nowrap shrink-0"
          >
            <FileCode2 className="h-3.5 w-3.5" />
            HTML Semua Laporan
          </button>

          <button
            type="button"
            onClick={onOpenDrawer}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-full bg-[#6C3BFF] px-4 py-2 text-xs font-bold text-white shadow-xs transition-colors hover:bg-[#5B2BE8] whitespace-nowrap shrink-0"
          >
            <Menu className="h-3.5 w-3.5" />
            MENU
          </button>
        </div>
      </div>

      {/* Quick Outlet Selector Bar for Cross-Outlet Dashboard Viewing */}
      <div className="rounded-xl border border-slate-200/80 bg-white px-3.5 py-2.5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 inline-flex items-center gap-1 text-[11px] font-bold tracking-wide text-slate-500 uppercase">
              <Store className="h-3.5 w-3.5 text-[#1E2A8A]" />
              Pilih Outlet Dashboard:
            </span>
            <button
              type="button"
              onClick={() => handleSelectOutlet('ALL')}
              className={`rounded-lg border px-2.5 py-1 text-xs font-bold transition-colors ${
                selectedOutlet === 'ALL'
                  ? 'border-[#1E2A8A] bg-[#1E2A8A] text-white'
                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
              }`}
            >
              Semua Outlet
            </button>
            {outletOptions.map((outlet) => {
              const isSelected = selectedOutlet === outlet;
              const isLoggedOutlet = inputOutlet.trim() === outlet;
              return (
                <button
                  key={`dash-outlet-btn-${outlet}`}
                  type="button"
                  onClick={() => handleSelectOutlet(outlet)}
                  className={`rounded-lg border px-2.5 py-1 text-xs font-bold transition-colors ${
                    isSelected
                      ? 'border-[#6C3BFF] bg-[#6C3BFF] text-white'
                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {outlet}
                  {isLoggedOutlet ? ' (Login)' : ''}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <MigrationButtonCard
        onMigrated={() => {
          setBudgetVersion((v) => v + 1);
          onDataChange?.();
        }}
      />

      {inputOutlet.trim() && (
        <div
          id="lockedOutletInfo"
          className="flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-xl border border-[#C7D2FE] bg-[#EEF2FF] px-3.5 py-2.5 text-xs text-[#1E2A8A]"
        >
          <span className="inline-flex items-center gap-1.5 font-semibold">
            <Lock className="h-3.5 w-3.5 shrink-0" />
            LOGIN OUTLET: <b>{inputOutlet.trim()}</b>
          </span>
          <span className="text-slate-400">|</span>
          <span className="inline-flex items-center gap-1.5 font-semibold">
            <Eye className="h-3.5 w-3.5 shrink-0" />
            DASHBOARD: <b id="viewOutletLabel">{activeOutletLabel}</b>
          </span>
          <span className="text-[11px] font-medium text-slate-600">
            - Pilih nama outlet di atas untuk melihat dashboard &amp; data yang sudah diinput oleh outlet tersebut (Data Man Power tetap terpisah per outlet)
          </span>
        </div>
      )}

      <div
        id="dashNoInputNote"
        className="flex items-center gap-2 rounded-xl border border-[#C7D2FE] bg-[#EEF2FF] px-3.5 py-2.5 text-xs font-medium text-[#1E2A8A]"
      >
        <Eye className="h-4 w-4 shrink-0" />
        <span>
          Dashboard hanya menampilkan ringkasan otomatis dari hasil penginputan. Input &amp; edit data dilakukan melalui menu{' '}
          <b>INPUT DATA</b>.
        </span>
      </div>

      <ReportDateFilterBar value={dateRange} onChange={setDateRange} />

      {/* Budget Revenue & MTD Revenue vs Budget Per Outlet */}
      <section
        id="outletBudgetDashboard"
        className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs sm:p-5"
      >
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2">
            <Store className="h-4 w-4 text-[#1E2A8A]" />
            <h2 className="text-sm font-extrabold tracking-wide text-[#1E2A8A] uppercase sm:text-base">
              MTD REVENUE &amp; BUDGET PER OUTLET - {currentPeriod}
            </h2>
          </div>

          <span className="text-xs font-bold text-[#1E2A8A] tabular-nums">
            {outletBudgetCards.length} Outlet
          </span>
        </div>

        {/* Summary Total Strip */}
        <div className="mb-4 grid grid-cols-2 gap-3 border-y border-slate-200/80 py-3 sm:grid-cols-3 lg:grid-cols-6">
          <div className="flex flex-col justify-between">
            <span className="text-[11px] font-bold tracking-wider text-slate-500 uppercase">
              Total MTD Revenue
            </span>
            <span
              id="totalMtdRevenue"
              className="mt-0.5 font-mono text-base font-extrabold text-[#2563EB] tabular-nums sm:text-lg"
            >
              {formatRupiah(cardTotals.totalMtdRev)}
            </span>
          </div>
          <div className="flex flex-col justify-between">
            <span className="text-[11px] font-bold tracking-wider text-slate-500 uppercase">
              Total MTD Budget
            </span>
            <span className="mt-0.5 font-mono text-base font-extrabold text-[#16A34A] tabular-nums sm:text-lg">
              {formatRupiah(cardTotals.totalMtdBudget)}
            </span>
          </div>
          <div className="flex flex-col justify-between">
            <span className="text-[11px] font-bold tracking-wider text-slate-500 uppercase">
              Total MTD Cover
            </span>
            <span className="mt-0.5 font-mono text-base font-extrabold text-slate-900 tabular-nums sm:text-lg">
              {cardTotals.totalMtdCover.toLocaleString('id-ID')} Pax
            </span>
          </div>
          <div className="flex flex-col justify-between">
            <span className="text-[11px] font-bold tracking-wider text-slate-500 uppercase">
              Variance (MTD vs Budget)
            </span>
            <span
              id="totalVariance"
              className={`mt-0.5 font-mono text-base font-extrabold tabular-nums sm:text-lg ${
                cardTotals.totalMtdBudget === 0 && cardTotals.totalMtdRev === 0
                  ? 'text-slate-900'
                  : cardTotals.totalVariance >= 0
                    ? 'text-[#16A34A]'
                    : 'text-[#DC2626]'
              }`}
            >
              {cardTotals.totalMtdBudget === 0 && cardTotals.totalMtdRev === 0
                ? formatRupiah(0)
                : formatVarianceRupiah(cardTotals.totalVariance)}
            </span>
          </div>
          <div className="flex flex-col justify-between">
            <span className="text-[11px] font-bold tracking-wider text-slate-500 uppercase">
              Forecast Revenue ({cardTotals.sisaHari} Hari Sisa)
            </span>
            <span className="mt-0.5 font-mono text-base font-extrabold text-[#D97706] tabular-nums sm:text-lg">
              {formatRupiah(summary.mtdForecastRevenue)}
            </span>
          </div>
          <div className="flex flex-col justify-between">
            <span className="text-[11px] font-bold tracking-wider text-slate-500 uppercase">
              Day Remaining to Achieved ({cardTotals.sisaHari} Hari)
            </span>
            <span
              className={`mt-0.5 font-mono text-base font-extrabold tabular-nums sm:text-lg ${
                cardTotals.totalMtdBudget === 0
                  ? 'text-[#0284C7]'
                  : cardTotals.totalForecastProjected >= cardTotals.totalMtdBudget
                    ? 'text-[#16A34A]'
                    : 'text-[#DC2626]'
              }`}
            >
              {formatRupiah(cardTotals.totalForecastRemaining)}
            </span>
            <span className="mt-0.5 font-mono text-[10px] font-medium text-slate-500 tabular-nums">
              {cardTotals.weekdaySisa} WD + {cardTotals.weekendSisa} WE s/d akhir bulan
            </span>
            <span className="font-mono text-[10px] font-medium text-slate-400 tabular-nums">
              Avg WD {formatRupiah(cardTotals.totalAvgWeekday)} · WE{' '}
              {formatRupiah(cardTotals.totalAvgWeekend)}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {outletBudgetCards.map((item) => {
            const mtdRev = item.mtdRev;
            const mtdBudget = item.mtdBudget;
            const mtdCover = item.totalCover;
            const variance = mtdRev - mtdBudget;
            const persen = mtdBudget > 0 ? (mtdRev / mtdBudget) * 100 : 0;
            const hasData = mtdRev > 0 || mtdBudget > 0;
            const isAboveBudget = variance >= 0;

            return (
              <div
                key={item.name}
                data-outlet={item.name}
                className="outlet-card rounded-2xl border border-slate-200/80 bg-[#F1F5F9] p-4"
              >
                <div className="text-base font-extrabold text-[#0A2A6B]">
                  {item.name}
                </div>

                {/* MTD REVENUE */}
                <div className="mt-3 text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
                  MTD REVENUE
                </div>
                <div className="font-mono text-[22px] leading-tight font-extrabold text-[#2563EB] tabular-nums">
                  {formatRupiah(mtdRev)}
                </div>

                {/* MTD BUDGET */}
                <div className="mt-3 text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
                  MTD BUDGET
                </div>
                <div className="font-mono text-[22px] leading-tight font-extrabold text-[#16A34A] tabular-nums">
                  {formatRupiah(mtdBudget)}
                </div>

                {/* MTD COVER */}
                <div className="mt-3 text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
                  MTD COVER
                </div>
                <div className="font-mono text-[22px] leading-tight font-extrabold text-slate-900 tabular-nums">
                  {mtdCover.toLocaleString('id-ID')} Pax
                </div>

                {/* VARIANCE (MTD REVENUE VS BUDGET) */}
                <div className="mt-3 text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
                  VARIANCE (MTD REVENUE VS BUDGET)
                </div>
                <div
                  className={`variance-text font-mono text-[22px] leading-tight font-extrabold tabular-nums ${
                    !hasData
                      ? 'text-slate-900'
                      : isAboveBudget
                        ? 'text-[#16A34A]'
                        : 'text-[#DC2626]'
                  }`}
                >
                  {!hasData ? 'Rp 0' : formatVarianceRupiah(variance)}
                </div>

                <div
                  className={`variance-label mt-0.5 flex items-center gap-1 text-[11px] font-bold ${
                    !hasData
                      ? 'text-slate-500'
                      : mtdBudget === 0
                        ? 'text-slate-600'
                        : isAboveBudget
                          ? 'text-[#16A34A]'
                          : 'text-[#DC2626]'
                  }`}
                >
                  {!hasData ? (
                    <span>Belum ada data MTD Revenue &amp; Budget</span>
                  ) : mtdBudget === 0 ? (
                    <span>MTD Budget belum diatur</span>
                  ) : isAboveBudget ? (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                      <span>DI ATAS BUDGET</span>
                    </>
                  ) : (
                    <>
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                      <span>
                        DI BAWAH BUDGET - Kurang {formatRupiah(Math.abs(variance))}
                      </span>
                    </>
                  )}
                </div>

                {/* PROGRESS BAR */}
                <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-slate-200">
                  <div
                    className="variance-bar h-full rounded-full transition-[width,background-color] duration-200"
                    style={{
                      width: `${mtdBudget > 0 ? Math.min(persen, 100) : 0}%`,
                      backgroundColor:
                        !hasData || mtdBudget === 0
                          ? '#2563EB'
                          : isAboveBudget
                            ? '#16A34A'
                            : '#DC2626',
                    }}
                  />
                </div>
                <div className="variance-persen mt-1 font-mono text-[11px] font-medium text-slate-500 tabular-nums">
                  {mtdBudget > 0
                    ? `${persen.toFixed(1)}% dari MTD Budget`
                    : '0% dari MTD Budget'}
                </div>

                {/* FORECAST REVENUE (SISA HARI) */}
                <div className="mt-3 border-t border-slate-200/80 pt-3">
                  <div className="text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
                    FORECAST REVENUE (SISA {item.sisaHari} HARI)
                  </div>
                  <div className="font-mono text-[22px] leading-tight font-extrabold text-[#D97706] tabular-nums">
                    {formatRupiah(item.forecastProjected)}
                  </div>
                  <div className="mt-0.5 font-mono text-[11px] font-medium text-slate-500 tabular-nums">
                    Sisa: {item.weekdaySisa} WD ({formatRupiah(item.avgWeekday)}) +{' '}
                    {item.weekendSisa} WE ({formatRupiah(item.avgWeekend)})
                  </div>
                  <div className="mt-0.5 font-mono text-[11px] font-medium text-slate-400 tabular-nums">
                    MTD + sisa {item.sisaHari} hari (+{formatRupiah(item.forecastRemaining)})
                  </div>
                </div>

                {/* DAY REMAINING TO BE ACHIEVED REVENUE */}
                {(() => {
                  const hasBudget = mtdBudget > 0;
                  const projVar = item.forecastProjected - mtdBudget;
                  const gapNow = Math.max(0, mtdBudget - mtdRev);
                  const dailyTargetRem =
                    item.sisaHari > 0 && gapNow > 0
                      ? Math.ceil(gapNow / item.sisaHari)
                      : 0;
                  const valueColor = !hasBudget
                    ? 'text-[#0284C7]'
                    : projVar >= 0
                      ? 'text-[#16A34A]'
                      : 'text-[#DC2626]';
                  return (
                    <div className="mt-3 border-t border-slate-200/80 pt-3">
                      <div className="text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
                        DAY REMAINING TO BE ACHIEVED REVENUE (SISA {item.sisaHari} HARI)
                      </div>
                      <div
                        className={`font-mono text-[22px] leading-tight font-extrabold tabular-nums ${valueColor}`}
                      >
                        {formatRupiah(item.forecastRemaining)}
                      </div>
                      <div className="mt-0.5 font-mono text-[11px] font-medium text-slate-500 tabular-nums">
                        Sisa s/d akhir bulan: {item.weekdaySisa} WD (
                        {formatRupiah(item.avgWeekday)}) + {item.weekendSisa} WE (
                        {formatRupiah(item.avgWeekend)})
                      </div>
                      <div className="mt-0.5 font-mono text-[11px] font-medium text-slate-400 tabular-nums">
                        {!hasBudget
                          ? 'MTD Budget belum diatur'
                          : projVar >= 0
                            ? `Proyeksi akhir bulan tercapai (+${formatRupiah(projVar)})`
                            : `Proyeksi akhir bulan kurang ${formatRupiah(Math.abs(projVar))}`}
                        {hasBudget && dailyTargetRem > 0
                          ? ` · Target/hr: ${formatRupiah(dailyTargetRem)}`
                          : ''}
                      </div>
                    </div>
                  );
                })()}
              </div>
            );
          })}
        </div>
      </section>

      {/* Grafik Revenue - MTD & Forecast */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs sm:p-5">
        <div className="mb-4 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <BarChart3 className="h-4 w-4 text-[#6C3BFF]" />
            <h2 className="text-sm font-extrabold text-slate-900 sm:text-base">
              Grafik Revenue — MTD &amp; Forecast
            </h2>
          </div>
          <span className="font-mono text-xs text-slate-400 tabular-nums">
            {summary.dailySeries.length} hari terinput
          </span>
        </div>

        <div className="rounded-xl bg-[#F4F5F9]/70 p-4">
          <div className="grid h-44 grid-cols-4 items-end gap-4 sm:gap-8">
            {chartItems.map((bar) => {
              const heightPct =
                bar.value > 0
                  ? Math.max(8, Math.round((bar.value / maxChartValue) * 100))
                  : 2;
              return (
                <div
                  key={bar.label}
                  className="flex h-full flex-col items-center justify-end gap-2"
                >
                  <span className="text-center font-mono text-[11px] font-bold text-slate-700 tabular-nums">
                    {formatRupiah(bar.value)}
                  </span>
                  <div className="flex w-full max-w-[64px] flex-1 items-end">
                    <div
                      className="w-full rounded-t-lg transition-all duration-300"
                      style={{
                        height: `${heightPct}%`,
                        backgroundColor: bar.value > 0 ? bar.color : '#CBD5E1',
                      }}
                    />
                  </div>
                  <span className="text-center text-[11px] font-semibold text-slate-600">
                    {bar.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Grafik Pendapatan Revenue vs Bulan Lalu (Hari Berjalan) */}
      <DashboardRevenueVsLastMonthChart
        records={records}
        selectedOutlet={selectedOutlet}
        refDateISO={summary.effectiveTodayISO}
      />

      {/* 1 MATA, 1 AREA: Laporan Analitik Revenue (TODAY FB REVENUE, TARGET TODAY, MTD FB REVENUE, MTD BUDGET) */}
      <section className="relative rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs sm:p-6">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <BarChart3 className="h-4 w-4 text-[#1E2A8A]" />
            <h2 className="text-base font-extrabold text-slate-900">
              Laporan Analitik Revenue
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <ReportExportButtons
              menuId="dailyRevenue"
              records={records}
              outletFilter={selectedOutlet}
              effectiveToday={resolveEffectiveTodayDate(now, dateRange, '')}
              period="bulanan"
              dateRange={dateRange}
              compact
            />
            <button
              type="button"
              onClick={() => onOpenMenuReport('dailyRevenue')}
              aria-label="Lihat Laporan Analitik Revenue"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-white text-[#1E2A8A] shadow-xs transition-colors hover:bg-[#EEF2FF]"
            >
              <Eye className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* TODAY FB REVENUE */}
        <SectionBand
          title={`TODAY FB REVENUE · ${effectiveTodayLabel}`}
          bgClass="bg-[#F0FDF4]"
          textClass="text-emerald-800"
          icon={<TrendingUp className="h-3.5 w-3.5 text-emerald-600" />}
        />
        <div className="px-1">
          <MetricRow
            label="Today FB Revenue"
            value={formatRupiah(summary.todayRevenue)}
          />
          <MetricRow
            label="Cover"
            value={`${summary.todayCover.toLocaleString('id-ID')} Pax`}
          />
          <MetricRow
            label="Average Check"
            value={formatRupiah(summary.todayAvgCheck)}
          />
        </div>

        {/* TARGET TODAY */}
        <SectionBand
          title="TARGET TODAY"
          bgClass="bg-[#F0F9FF]"
          textClass="text-sky-900"
          icon={<Target className="h-3.5 w-3.5 text-sky-600" />}
        />
        <div className="px-1">
          <MetricRow label="Target Today" value={formatRupiah(summary.todayTarget)} />
          <MetricRow
            label="Variance"
            value={formatVarianceRupiah(summary.todayVariance)}
            tone={
              summary.todayVariance > 0
                ? 'positive'
                : summary.todayVariance < 0
                  ? 'negative'
                  : 'default'
            }
          />
          <MetricRow
            label="Performance"
            value={`${summary.todayPerformance.toFixed(1)}%`}
            tone={
              summary.todayTarget > 0
                ? summary.todayPerformance >= 100
                  ? 'positive'
                  : 'negative'
                : 'default'
            }
          />
        </div>

        {/* MTD FB REVENUE */}
        <SectionBand
          title="MTD FB REVENUE"
          bgClass="bg-[#EFF6FF]"
          textClass="text-blue-900"
          icon={<CalendarDays className="h-3.5 w-3.5 text-[#3B5BDB]" />}
        />
        <div className="px-1">
          <MetricRow
            label="MTD FB Revenue"
            value={formatRupiah(summary.mtdRevenue)}
          />
          <MetricRow
            label="MTD Cover"
            value={`${summary.mtdCover.toLocaleString('id-ID')} Pax`}
          />
          <MetricRow
            label="Average Check"
            value={formatRupiah(summary.mtdAvgCheck)}
          />
        </div>

        {/* MTD BUDGET */}
        <SectionBand
          title="MTD BUDGET"
          bgClass="bg-[#FEFCE8]"
          textClass="text-amber-900"
          icon={<Target className="h-3.5 w-3.5 text-amber-600" />}
        />
        <div className="px-1">
          <MetricRow label="MTD Budget" value={formatRupiah(summary.mtdBudget)} />
          <MetricRow
            label="Variance"
            value={formatVarianceRupiah(summary.mtdVariance)}
            tone={
              summary.mtdVariance > 0
                ? 'positive'
                : summary.mtdVariance < 0
                  ? 'negative'
                  : 'default'
            }
          />
          <MetricRow
            label="MTD Performance"
            value={`${summary.mtdPerformance.toFixed(1)}%`}
            tone={
              summary.mtdBudget > 0
                ? summary.mtdPerformance >= 100
                  ? 'positive'
                  : 'negative'
                : 'default'
            }
          />
        </div>

      </section>

      {/* MTD PATTY CASH */}
      <section className="relative rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs sm:p-5">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CreditCard className="h-4 w-4 text-[#EA580C]" />
            <h2 className="text-sm font-extrabold text-slate-900 sm:text-base">
              MTD Patty Cash
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <ReportExportButtons
              menuId="pettyCash"
              records={records}
              outletFilter={selectedOutlet}
              effectiveToday={resolveEffectiveTodayDate(now, dateRange, '')}
              period="bulanan"
              dateRange={dateRange}
              compact
            />
            <button
              type="button"
              onClick={() => onOpenMenuReport('pettyCash')}
              aria-label="Lihat MTD Patty Cash"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-white text-[#1E2A8A] shadow-xs transition-colors hover:bg-[#EEF2FF]"
            >
              <Eye className="h-4 w-4" />
            </button>
          </div>
        </div>
        <MetricRow
          label="Today Patty Cash Expense"
          value={formatRupiah(summary.todayPattyExpenses)}
        />
        <MetricRow
          label="MTD Patty Cash Expense"
          value={formatRupiah(summary.mtdPattyExpenses)}
        />
        <MetricRow
          label={
            summary.pattyCashPercent !== null
              ? `MTD Patty Cash Budget (${summary.pattyCashPercent}% MTD Rev)`
              : 'MTD Patty Cash Budget'
          }
          value={formatRupiah(summary.budgetPattyCash)}
        />
        <MetricRow
          label="Remaining Patty Cash Budget"
          value={formatRupiah(summary.remainingPattyBudget)}
          tone={summary.remainingPattyBudget < 0 ? 'negative' : 'positive'}
        />
      </section>

      {/* OVERTIME VS MTD REVENUE */}
      <section className="relative rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs sm:p-5">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <Clock className="h-4 w-4 text-[#1E2A8A]" />
            <h2 className="text-sm font-extrabold text-slate-900 sm:text-base">
              Overtime vs MTD Revenue
            </h2>
            <span className="rounded-md bg-[#EEF2FF] px-2 py-0.5 text-[10px] font-bold text-[#1E2A8A]">
              Cut-off {overtimeSummary.cutOff.shortLabel}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <ReportExportButtons
              menuId="overtime"
              records={records}
              outletFilter={selectedOutlet}
              effectiveToday={resolveEffectiveTodayDate(now, dateRange, '')}
              period="bulanan"
              dateRange={dateRange}
              compact
            />
            <button
              type="button"
              onClick={() => onOpenMenuReport('overtime')}
              aria-label="Lihat Overtime"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-white text-[#1E2A8A] shadow-xs transition-colors hover:bg-[#EEF2FF]"
            >
              <Eye className="h-4 w-4" />
            </button>
          </div>
        </div>

        <MetricRow
          label="Total Overtime (Estimasi Biaya)"
          value={formatRupiah(overtimeSummary.totalCost)}
        />
        <MetricRow
          label={`Total Jam Overtime (Svc ${overtimeSummary.serviceHours}h · Bar ${overtimeSummary.barHours}h · Kit ${overtimeSummary.kitchenHours}h)`}
          value={`${overtimeSummary.totalHours} Jam`}
        />
        <MetricRow
          label="Budget Overtime"
          value={formatRupiah(overtimeSummary.totalBudget)}
        />
        <MetricRow
          label="Sisa / Varian Budget OT"
          value={formatVarianceRupiah(overtimeSummary.budgetVariance)}
          tone={
            overtimeSummary.budgetVariance < 0
              ? 'negative'
              : overtimeSummary.budgetVariance > 0
                ? 'positive'
                : 'default'
          }
        />
        <MetricRow
          label={
            overtimeSummary.mtdRevenue > 0
              ? `% Total Overtime vs MTD Revenue (${formatRupiah(overtimeSummary.mtdRevenue)})`
              : '% Total Overtime vs MTD Revenue'
          }
          value={`${overtimeSummary.percentVsMtdRev.toFixed(2)}%`}
          tone={
            overtimeSummary.mtdRevenue <= 0
              ? 'default'
              : overtimeSummary.percentVsMtdRev <= 2
                ? 'positive'
                : overtimeSummary.percentVsMtdRev > 5
                  ? 'negative'
                  : 'default'
          }
        />

        {selectedOutlet === 'ALL' && overtimeSummary.rows.length > 1 && (
          <div className="mt-3 overflow-x-auto border-t border-slate-100 pt-3">
            <div className="mb-1.5 text-[11px] font-bold tracking-wide text-slate-500 uppercase">
              Rincian Overtime per Outlet
            </div>
            <table className="w-full min-w-[640px] border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200/80 text-[10px] font-bold tracking-wider text-slate-500 uppercase">
                  <th className="py-1.5 pr-2 text-left">Outlet</th>
                  <th className="px-2 py-1.5 text-right whitespace-nowrap">Total MP</th>
                  <th className="px-2 py-1.5 text-right whitespace-nowrap">Jam OT</th>
                  <th className="px-2 py-1.5 text-right whitespace-nowrap">Rata&quot; Overtime</th>
                  <th className="px-2 py-1.5 text-right whitespace-nowrap">Biaya OT</th>
                  <th className="px-2 py-1.5 text-right whitespace-nowrap">MTD Revenue</th>
                  <th className="py-1.5 pl-2 text-right whitespace-nowrap">% vs MTD Rev</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {overtimeSummary.rows.map((row) => (
                  <tr key={row.outletName} className="hover:bg-slate-50/70">
                    <td className="py-1.5 pr-2 font-bold text-slate-800 whitespace-nowrap">
                      {row.outletName}
                    </td>
                    <td className="px-2 py-1.5 text-right font-mono text-slate-700 tabular-nums whitespace-nowrap">
                      {row.totalMp > 0 ? `${row.totalMp} Org` : '-'}
                    </td>
                    <td className="px-2 py-1.5 text-right font-mono text-slate-700 tabular-nums whitespace-nowrap">
                      {row.hours} Jam
                    </td>
                    <td className="px-2 py-1.5 text-right font-mono font-semibold text-[#1E2A8A] tabular-nums whitespace-nowrap">
                      {row.totalMp > 0 ? `${row.avgOvertime.toFixed(1)} Jam` : '-'}
                    </td>
                    <td className="px-2 py-1.5 text-right font-mono font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                      {formatRupiah(row.cost)}
                    </td>
                    <td className="px-2 py-1.5 text-right font-mono text-slate-600 tabular-nums whitespace-nowrap">
                      {formatRupiah(row.mtdRev)}
                    </td>
                    <td
                      className={`py-1.5 pl-2 text-right font-mono font-extrabold tabular-nums whitespace-nowrap ${
                        row.mtdRev <= 0
                          ? 'text-slate-400'
                          : row.pctVsMtdRev <= 2
                            ? 'text-emerald-600'
                            : row.pctVsMtdRev > 5
                              ? 'text-rose-600'
                              : 'text-amber-600'
                      }`}
                    >
                      {row.pctVsMtdRev.toFixed(2)}%
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-slate-200 bg-slate-50/90 font-mono font-extrabold text-slate-900 tabular-nums">
                  <td className="py-2 pr-2 text-left font-sans text-[11px] text-[#1E2A8A] uppercase">
                    Total
                  </td>
                  <td className="px-2 py-2 text-right whitespace-nowrap">
                    {overtimeSummary.totalMp > 0 ? `${overtimeSummary.totalMp} Org` : '-'}
                  </td>
                  <td className="px-2 py-2 text-right whitespace-nowrap">
                    {overtimeSummary.totalHours} Jam
                  </td>
                  <td className="px-2 py-2 text-right text-[#1E2A8A] whitespace-nowrap">
                    {overtimeSummary.totalMp > 0
                      ? `${overtimeSummary.avgOvertime.toFixed(1)} Jam`
                      : '-'}
                  </td>
                  <td className="px-2 py-2 text-right whitespace-nowrap">
                    {formatRupiah(overtimeSummary.totalCost)}
                  </td>
                  <td className="px-2 py-2 text-right whitespace-nowrap">
                    {formatRupiah(overtimeSummary.mtdRevenue)}
                  </td>
                  <td
                    className={`py-2 pl-2 text-right whitespace-nowrap ${
                      overtimeSummary.mtdRevenue <= 0
                        ? 'text-slate-400'
                        : overtimeSummary.percentVsMtdRev <= 2
                          ? 'text-emerald-600'
                          : overtimeSummary.percentVsMtdRev > 5
                            ? 'text-rose-600'
                            : 'text-amber-600'
                    }`}
                  >
                    {overtimeSummary.percentVsMtdRev.toFixed(2)}%
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </section>

      {/* GSI REVIEW & GOOGLE REVIEW */}
      <div className="space-y-3.5">
        <section className="like-card relative rounded-[20px] border border-slate-200/70 bg-white p-[18px] shadow-[0_2px_12px_rgba(0,0,0,0.04)]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-2.5 text-[18px] font-extrabold text-slate-900 sm:text-[19px]">
              <Smile className="h-5 w-5 shrink-0 text-emerald-600" />
              <span>GSI Review</span>
            </h3>
            <div className="flex items-center gap-2">
              <ReportExportButtons
                menuId="gsi"
                records={records}
                outletFilter={selectedOutlet}
                effectiveToday={resolveEffectiveTodayDate(now, dateRange, '')}
                period="bulanan"
                dateRange={dateRange}
                compact
              />
              <button
                type="button"
                onClick={() => onOpenMenuReport('gsi')}
                aria-label="Lihat GSI Review"
                className="like-eye flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-white text-[#1E2A8A] shadow-[0_2px_8px_rgba(0,0,0,0.05)] transition-colors hover:bg-[#EEF2FF]"
              >
                <Eye className="h-[18px] w-[18px] shrink-0" />
              </button>
            </div>
          </div>
          <div className="mt-1">
            <div className="flex items-center justify-between gap-4 py-3.5 text-[15px] text-slate-600 sm:text-[16px]">
              <span>Today GSI Review</span>
              <span className="font-mono font-bold text-slate-900 tabular-nums">
                {summary.gsiTodayScore !== null
                  ? `${summary.gsiTodayScore.toFixed(1)}% (${summary.gsiTodayResponses})`
                  : '-'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-4 border-t border-dashed border-slate-200 py-3.5 pb-1 text-[15px] text-slate-600 sm:text-[16px]">
              <span>MTD GSI Review</span>
              <span className="font-mono font-bold text-slate-900 tabular-nums">
                {summary.gsiMtdScore !== null
                  ? `${summary.gsiMtdScore.toFixed(1)}% (${summary.gsiMtdResponses})`
                  : '-'}
              </span>
            </div>
          </div>
        </section>

        <section className="like-card relative rounded-[20px] border border-slate-200/70 bg-white p-[18px] shadow-[0_2px_12px_rgba(0,0,0,0.04)]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-2.5 text-[18px] font-extrabold text-slate-900 sm:text-[19px]">
              <Star className="h-5 w-5 shrink-0 text-amber-500" />
              <span>Google Review</span>
            </h3>
            <div className="flex items-center gap-2">
              <ReportExportButtons
                menuId="googleReview"
                records={records}
                outletFilter={selectedOutlet}
                effectiveToday={resolveEffectiveTodayDate(now, dateRange, '')}
                period="bulanan"
                dateRange={dateRange}
                compact
              />
              <button
                type="button"
                onClick={() => onOpenMenuReport('googleReview')}
                aria-label="Lihat Google Review"
                className="like-eye flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-white text-[#1E2A8A] shadow-[0_2px_8px_rgba(0,0,0,0.05)] transition-colors hover:bg-[#EEF2FF]"
              >
                <Eye className="h-[18px] w-[18px] shrink-0" />
              </button>
            </div>
          </div>
          <div className="mt-1">
            <div className="flex items-center justify-between gap-4 py-3.5 text-[15px] text-slate-600 sm:text-[16px]">
              <span>Today Google Review</span>
              <span className="font-mono font-bold text-slate-900 tabular-nums">
                {summary.grTodayRating !== null
                  ? `★ ${summary.grTodayRating.toFixed(1)} (${summary.grTodayCount})`
                  : '★ -'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-4 border-t border-dashed border-slate-200 py-3.5 pb-1 text-[15px] text-slate-600 sm:text-[16px]">
              <span>MTD Google Review</span>
              <span className="font-mono font-bold text-slate-900 tabular-nums">
                {summary.grMtdRating !== null
                  ? `★ ${summary.grMtdRating.toFixed(1)} (${summary.grMtdCount})`
                  : '★ -'}
              </span>
            </div>
          </div>
        </section>
      </div>

      {/* RESERVASI TODAY & TOMORROW */}
      <section
        id="dashboardReservasi"
        className="relative rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs sm:p-5"
      >
        <button
          type="button"
          onClick={() => onOpenMenuReport('reservasi')}
          aria-label="Lihat Laporan Reservasi"
          className="absolute top-3 right-3 z-10 flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 bg-white text-[#1E2A8A] shadow-xs transition-colors hover:bg-[#EEF2FF]"
        >
          <Eye className="h-4 w-4" />
        </button>

        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3 pr-11">
          <div className="flex flex-wrap items-center gap-2">
            <CalendarCheck className="h-4 w-4 text-sky-600" />
            <h2 className="text-sm font-extrabold tracking-wide text-slate-900 uppercase sm:text-base">
              {reservasiDashboardData.headingText}
            </h2>
            {reservasiDashboardData.isFilteredByDateRange ? (
              <span className="ml-1 inline-flex items-center rounded-lg border border-indigo-200 bg-[#EEF2FF] px-2.5 py-1 text-[11px] font-bold text-[#1E2A8A] whitespace-nowrap">
                Filter: {reservasiDashboardData.rangeShortLabel}
              </span>
            ) : (
              <div className="ml-1 inline-flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setReservasiDayOffset((prev) => prev - 1)}
                  aria-label="Slide reservasi hari sebelumnya"
                  title="Lihat hari sebelumnya"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-blue-600 text-white shadow-xs transition-colors hover:bg-blue-700 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
                >
                  <ChevronLeft className="h-4 w-4 stroke-[2.75]" />
                </button>
                <button
                  type="button"
                  onClick={() => setReservasiDayOffset((prev) => prev + 1)}
                  aria-label="Slide reservasi hari berikutnya"
                  title="Lihat hari berikutnya"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-blue-600 text-white shadow-xs transition-colors hover:bg-blue-700 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
                >
                  <ChevronRight className="h-4 w-4 stroke-[2.75]" />
                </button>
                {reservasiDayOffset !== 0 && (
                  <button
                    type="button"
                    onClick={() => setReservasiDayOffset(0)}
                    className="rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-bold text-blue-700 transition-colors hover:bg-blue-100 whitespace-nowrap"
                  >
                    Hari Ini
                  </button>
                )}
              </div>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="text-xs font-medium text-slate-500 tabular-nums">
              {activeOutletLabel}
            </span>
            <button
              type="button"
              onClick={() => setShowAiReservasiModal(true)}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-gradient-to-r from-[#6C3BFF] to-[#1E2A8A] px-3 py-1.5 text-xs font-extrabold text-white shadow-xs transition-opacity hover:opacity-95 whitespace-nowrap shrink-0"
            >
              <Sparkles className="h-3.5 w-3.5" />
              AI Upload Reservasi
            </button>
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
              className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
                showReservasiPhone
                  ? 'border-sky-200 bg-sky-50 text-sky-800 hover:bg-sky-100'
                  : 'border-slate-300 bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {showReservasiPhone ? (
                <Eye className="h-3.5 w-3.5" />
              ) : (
                <EyeOff className="h-3.5 w-3.5" />
              )}
              {showReservasiPhone ? 'No. Telp' : 'Tanpa Telp'}
            </button>
            <button
              type="button"
              onClick={() => {
                const reservasiMenu = MENUS.find((m) => m.id === 'reservasi');
                if (!reservasiMenu) return;
                downloadMenuReportPdf({
                  menu: reservasiMenu,
                  allRecords: records,
                  outletFilter: selectedOutlet === 'ALL' ? '' : selectedOutlet,
                  effectiveToday: resolveEffectiveTodayDate(now, dateRange, ''),
                  period: 'harian',
                  dateRange,
                  includePhone: showReservasiPhone,
                });
              }}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-700 transition-colors hover:bg-rose-100 whitespace-nowrap shrink-0"
            >
              <FileDown className="h-3.5 w-3.5" />
              {reservasiDashboardData.isFilteredByDateRange
                ? 'PDF Reservasi (Filter Tanggal)'
                : 'PDF Reservasi (Hari Ini + 7 Hari)'}
            </button>
            <button
              type="button"
              onClick={() => {
                const reservasiMenu = MENUS.find((m) => m.id === 'reservasi');
                if (!reservasiMenu) return;
                downloadMenuReportHtml({
                  menu: reservasiMenu,
                  allRecords: records,
                  outletFilter: selectedOutlet === 'ALL' ? '' : selectedOutlet,
                  effectiveToday: resolveEffectiveTodayDate(now, dateRange, ''),
                  period: 'harian',
                  dateRange,
                  includePhone: showReservasiPhone,
                });
              }}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-indigo-200 bg-[#EEF2FF] px-3 py-1.5 text-xs font-bold text-[#1E2A8A] transition-colors hover:bg-indigo-100 whitespace-nowrap shrink-0"
            >
              <FileCode2 className="h-3.5 w-3.5" />
              {reservasiDashboardData.isFilteredByDateRange
                ? 'HTML Reservasi (Filter Tanggal)'
                : 'HTML Reservasi'}
            </button>
            <button
              type="button"
              onClick={() => {
                const waText = buildWaReservasiText({
                  todayISO: reservasiDashboardData.todayISO,
                  tomorrowISO: reservasiDashboardData.tomorrowISO,
                  todayList: reservasiDashboardData.todayList,
                  tomorrowList: reservasiDashboardData.tomorrowList,
                });
                const res = exportReservasiRecapImageAndShare({
                  records,
                  selectedOutlet,
                  effectiveTodayISO: reservasiDashboardData.todayISO,
                  waText,
                  includePhone: showReservasiPhone,
                });
                setHtmlImageExport(res);
              }}
              title="Download gambar layout seluruh rekapan reservasi & arahkan ke WhatsApp"
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-indigo-200 bg-[#EEF2FF] px-3 py-1.5 text-xs font-extrabold text-[#1E2A8A] transition-colors hover:bg-indigo-100 whitespace-nowrap shrink-0"
            >
              <ImageDown className="h-3.5 w-3.5" />
              HTML Gambar &rarr; WA
            </button>
            <button
              type="button"
              onClick={async () => {
                const txt = buildWaReservasiText({
                  todayISO: reservasiDashboardData.todayISO,
                  tomorrowISO: reservasiDashboardData.tomorrowISO,
                  todayList: reservasiDashboardData.todayList,
                  tomorrowList: reservasiDashboardData.tomorrowList,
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
                setCopiedWaReservasi(true);
                window.setTimeout(() => setCopiedWaReservasi(false), 2500);
              }}
              className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
                copiedWaReservasi
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                  : 'border-emerald-200 bg-emerald-600 text-white hover:bg-emerald-700'
              }`}
            >
              {copiedWaReservasi ? (
                <Check className="h-3.5 w-3.5" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              {copiedWaReservasi ? 'WA Reservasi Tersalin' : 'Copy WA Reservasi'}
            </button>
            <button
              type="button"
              onClick={() => {
                const res = exportReservasiTomorrowImageAndShare({
                  tomorrowISO: reservasiDashboardData.tomorrowISO,
                  tomorrowList: reservasiDashboardData.tomorrowList,
                  selectedOutlet,
                  includePhone: showReservasiPhone,
                });
                setTomorrowHtmlExport(res);
                setCopiedWaTomorrow(true);
                window.setTimeout(() => setCopiedWaTomorrow(false), 2500);
              }}
              title="Download Gambar PNG Reservasi Tomorrow & HTML (berisi gambar + Template Copy WA Tomorrow), serta otomatis menyalin teks WA"
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-extrabold text-amber-900 transition-colors hover:bg-amber-100 whitespace-nowrap shrink-0"
            >
              <ImageDown className="h-3.5 w-3.5" />
              HTML Gambar Tomorrow &amp; WA
            </button>
            <button
              type="button"
              onClick={() => {
                const txt = buildWaReservasiTomorrowText({
                  tomorrowISO: reservasiDashboardData.tomorrowISO,
                  tomorrowList: reservasiDashboardData.tomorrowList,
                  selectedOutlet,
                });
                copyPlainTextSyncOrAsync(txt);
                setCopiedWaTomorrow(true);
                window.setTimeout(() => setCopiedWaTomorrow(false), 2500);
              }}
              title="Salin ringkasan WA Report Tomorrow (Lunch, Dinner, Total Reservation)"
              className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
                copiedWaTomorrow
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                  : 'border-amber-200 bg-amber-500 text-white hover:bg-amber-600'
              }`}
            >
              {copiedWaTomorrow ? (
                <Check className="h-3.5 w-3.5" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              {copiedWaTomorrow ? 'WA Tomorrow Tersalin' : 'Copy WA Tomorrow'}
            </button>
          </div>
        </div>

        {tomorrowHtmlExport && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-amber-200 bg-amber-50/90 px-3.5 py-2.5 text-xs text-amber-950">
            <div className="flex items-center gap-2 font-semibold">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-amber-600" />
              <span>
                Gambar Reservasi Tomorrow (<b>{tomorrowHtmlExport.fileName}</b>) berhasil di-download &amp; digabung dengan Template Copy WA Tomorrow (teks WA sudah otomatis tersalin).
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <a
                href={tomorrowHtmlExport.waUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-extrabold text-white transition-colors hover:bg-emerald-700"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Buka WhatsApp
              </a>
              <button
                type="button"
                onClick={() => {
                  copyPlainTextSyncOrAsync(tomorrowHtmlExport.waText);
                  setCopiedWaTomorrow(true);
                  window.setTimeout(() => setCopiedWaTomorrow(false), 2500);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 text-xs font-bold text-amber-900 hover:bg-amber-100"
              >
                {copiedWaTomorrow ? (
                  <Check className="h-3.5 w-3.5" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                {copiedWaTomorrow ? 'WA Tomorrow Tersalin' : 'Copy WA Tomorrow'}
              </button>
              <button
                type="button"
                onClick={async () => {
                  const ok = await copyReservasiImageToClipboard(
                    tomorrowHtmlExport.dataUrl,
                  );
                  if (ok) {
                    setCopiedTomorrowImg(true);
                    window.setTimeout(() => setCopiedTomorrowImg(false), 2500);
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-white px-2.5 py-1.5 text-xs font-bold text-[#1E2A8A] hover:bg-indigo-50"
              >
                {copiedTomorrowImg ? (
                  <Check className="h-3.5 w-3.5" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                {copiedTomorrowImg ? 'Gambar Tersalin' : 'Copy Gambar'}
              </button>
              <a
                href={tomorrowHtmlExport.dataUrl}
                download={tomorrowHtmlExport.fileName}
                className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-white px-2.5 py-1.5 text-xs font-bold text-[#1E2A8A] hover:bg-indigo-50"
              >
                <ImageDown className="h-3.5 w-3.5" />
                Download Ulang Gambar
              </a>
              <button
                type="button"
                onClick={() =>
                  downloadHtmlFile(
                    tomorrowHtmlExport.htmlContent,
                    tomorrowHtmlExport.htmlFileName,
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 text-xs font-bold text-amber-900 hover:bg-amber-100"
              >
                <FileCode2 className="h-3.5 w-3.5" />
                Download HTML (Gambar + WA)
              </button>
              <button
                type="button"
                onClick={() => setTomorrowHtmlExport(null)}
                aria-label="Tutup info HTML Tomorrow"
                className="rounded-lg p-1 text-amber-800 hover:bg-amber-100"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        {htmlImageExport && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50/90 px-3.5 py-2.5 text-xs text-emerald-900">
            <div className="flex items-center gap-2 font-semibold">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
              <span>
                Gambar layout rekapan reservasi (<b>{htmlImageExport.fileName}</b>) berhasil di-download &amp; teks WA lengkap sudah disalin (tanpa terpotong).
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <a
                href={htmlImageExport.waUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-extrabold text-white transition-colors hover:bg-emerald-700"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Buka WhatsApp
              </a>
              <button
                type="button"
                onClick={() => {
                  copyPlainTextSyncOrAsync(htmlImageExport.waText);
                  setCopiedWaReservasi(true);
                  window.setTimeout(() => setCopiedWaReservasi(false), 2500);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-white px-2.5 py-1.5 text-xs font-bold text-emerald-800 hover:bg-emerald-100"
              >
                {copiedWaReservasi ? (
                  <Check className="h-3.5 w-3.5" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                {copiedWaReservasi ? 'Teks WA Tersalin' : 'Copy Teks WA Lengkap'}
              </button>
              <button
                type="button"
                onClick={async () => {
                  const ok = await copyReservasiImageToClipboard(
                    htmlImageExport.dataUrl,
                  );
                  if (ok) {
                    setCopiedHtmlImg(true);
                    window.setTimeout(() => setCopiedHtmlImg(false), 2500);
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-white px-2.5 py-1.5 text-xs font-bold text-[#1E2A8A] hover:bg-indigo-50"
              >
                {copiedHtmlImg ? (
                  <Check className="h-3.5 w-3.5" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                {copiedHtmlImg ? 'Gambar Tersalin' : 'Copy Gambar'}
              </button>
              <a
                href={htmlImageExport.dataUrl}
                download={htmlImageExport.fileName}
                className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-white px-2.5 py-1.5 text-xs font-bold text-[#1E2A8A] hover:bg-indigo-50"
              >
                <ImageDown className="h-3.5 w-3.5" />
                Download Ulang Gambar
              </a>
              <button
                type="button"
                onClick={() => setHtmlImageExport(null)}
                aria-label="Tutup info download gambar"
                className="rounded-lg p-1 text-emerald-700 hover:bg-emerald-100"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        <div
          className={`grid grid-cols-1 gap-6 ${
            reservasiDashboardData.slides.length === 1
              ? 'lg:grid-cols-1'
              : 'lg:grid-cols-2'
          }`}
        >
          {reservasiDashboardData.slides.map((slide, slideIdx) => (
            <div key={`dash-res-slide-${slideIdx}-${slide.iso}`}>
                <div className="mb-2.5 flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-200 pb-2">
                  <h3 className="text-sm font-extrabold text-[#1E2A8A]">
                    {slide.title}
                  </h3>
                  <span className="font-mono text-xs font-semibold text-slate-500 tabular-nums">
                    {slide.label} · {slide.activeCount} Res · {slide.pax} Pax
                  </span>
                </div>

                {slide.list.length === 0 ? (
                  <p className="py-4 text-xs text-slate-400">
                    Belum ada reservasi untuk tanggal ({slide.iso}).
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[460px] border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 text-[10px] font-bold tracking-wider text-slate-500 uppercase">
                          <th className="py-2 pr-3 text-left">Guest Name</th>
                          <th className="px-2 py-2 text-center">Cover</th>
                          <th className="px-2 py-2 text-left">Waktu Reservasi</th>
                          <th className="px-2 py-2 text-left">Nomor Table</th>
                          <th className="py-2 pl-2 text-left">Area</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {slide.list.map((rec) => {
                          const guestName = rec.vals?.[0]?.trim() || '-';
                          const kategori = rec.vals?.[13]?.trim() || '';
                          const pax = parseNumericInput(rec.vals?.[3]);
                          const waktuDisp = formatWaktuReservasiDisplay(
                            rec.vals?.[2],
                            rec.vals?.[7],
                          );
                          const tableNo = rec.vals?.[1]?.trim() || '-';
                          const area = rec.vals?.[4]?.trim() || '-';
                          const isCancelled = getReservasiStatus(rec) === 'cancel';
                          return (
                            <tr
                              key={`dash-res-${slide.iso}-${rec.ts}`}
                              className={isCancelled ? 'bg-red-50/40 opacity-75' : ''}
                            >
                              <td className="py-2.5 pr-3 font-bold text-slate-900">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span
                                    className={
                                      isCancelled ? 'text-red-700 line-through' : ''
                                    }
                                  >
                                    {guestName}
                                  </span>
                                  {kategori && (
                                    <span
                                      className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                                        kategori.toLowerCase().includes('sales')
                                          ? 'bg-violet-100 text-violet-800'
                                          : 'bg-sky-100 text-sky-800'
                                      }`}
                                    >
                                      {kategori}
                                    </span>
                                  )}
                                </div>
                                {renderDashReservasiBadge(rec)}
                                {selectedOutlet === 'ALL' && (
                                  <div className="text-[11px] font-normal text-slate-400">
                                    {rec.outlet}
                                  </div>
                                )}
                              </td>
                              <td className="px-2 py-2.5 text-center font-mono font-bold text-sky-700 tabular-nums whitespace-nowrap">
                                {pax} Pax
                              </td>
                              <td className="px-2 py-2.5 font-semibold text-slate-700 whitespace-nowrap">
                                {waktuDisp}
                              </td>
                              <td className="px-2 py-2.5 font-semibold text-slate-800 whitespace-nowrap">
                                {tableNo}
                              </td>
                              <td className="py-2.5 pl-2 text-slate-700 whitespace-nowrap">
                                {area}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
          ))}
        </div>
      </section>

      {/* TABEL REKAP HARIAN DI TANDA MATA (Klik Mata masuk ke halamannya) */}
      <SpecialMenuRecapSection
        records={records}
        selectedOutlet={selectedOutlet}
        dateRange={dateRange}
        onOpenMenuReport={(menuId) => onOpenMenuReport(menuId)}
      />

      {/* MENU TERJUAL HARI INI & LOST & FOUND (TODAY / SEMUA PERIODE) */}
      <DashboardMenuAndLostFoundSection
        records={records}
        dateRange={dateRange}
        selectedOutlet={selectedOutlet}
        todayISO={summary.effectiveTodayISO}
        todayRevenue={summary.todayRevenue}
        mtdRevenue={summary.mtdRevenue}
        onOpenMenuReport={(menuId) => onOpenMenuReport(menuId)}
      />

      {/* MENU PROJECTION & ACHIEVEMENT STAFF */}
      <DashboardMenuProjectionSection
        selectedOutlet={selectedOutlet}
        todayISO={summary.effectiveTodayISO}
        dateRange={dateRange}
        onOpenMenuReport={(menuId) => onOpenMenuReport(menuId)}
      />

      {/* MANAGER TABLE VISIT */}
      <DashboardManagerTableVisitSection
        selectedOutlet={selectedOutlet}
        todayISO={summary.effectiveTodayISO}
        dateRange={dateRange}
        onOpenMenuReport={(menuId) => onOpenMenuReport(menuId)}
      />

      {/* MAN POWER INCHARGE TOMORROW & HASIL UJI COMPETENCY & RANKING */}
      <DashboardManpowerAndCompetencySection
        records={records}
        dateRange={dateRange}
        selectedOutlet={selectedOutlet}
        todayISO={summary.effectiveTodayISO}
        onOpenMenuReport={(menuId) => onOpenMenuReport(menuId)}
      />

      {/* MTD FORECAST VS BUDGET */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs sm:p-5">
        <div className="mb-2 flex items-center gap-2">
          <TrendingUp className="h-4 w-4 text-[#D97706]" />
          <h2 className="text-sm font-extrabold text-slate-900 sm:text-base">
            MTD Forecast
          </h2>
        </div>
        <MetricRow label="MTD Budget" value={formatRupiah(summary.mtdBudget)} />
        <MetricRow label="MTD Forecast" value={formatRupiah(summary.mtdForecastRevenue)} />
        <MetricRow
          label="Kurang / Lebih"
          value={formatVarianceRupiah(summary.mtdForecastVariance)}
          tone={
            summary.mtdForecastVariance > 0
              ? 'positive'
              : summary.mtdForecastVariance < 0
                ? 'negative'
                : 'default'
          }
        />
      </section>

      <button
        type="button"
        onClick={onOpenDrawer}
        className="flex min-h-[52px] w-full items-center justify-center gap-2.5 rounded-xl bg-gradient-to-r from-[#6C3BFF] to-[#3B82F6] px-6 py-3.5 text-sm font-extrabold tracking-wide text-white shadow-sm transition-transform hover:brightness-105 active:scale-[0.99]"
      >
        <Menu className="h-4 w-4" />
        BUKA MENU (GESER) - INPUT / LAPORAN
      </button>

      <ReservasiAiUploadModal
        open={showAiReservasiModal}
        initialOutlet={
          inputOutlet.trim() ||
          (selectedOutlet !== 'ALL' ? selectedOutlet : '')
        }
        isOutletLocked={Boolean(inputOutlet.trim())}
        defaultDate={reservasiDashboardData.todayISO}
        onClose={() => setShowAiReservasiModal(false)}
        onSaved={() => onDataChange?.()}
      />
    </div>
  );
}
