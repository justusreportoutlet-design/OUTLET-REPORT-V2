import { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  Eye,
  EyeOff,
  Gift,
  Star,
} from 'lucide-react';
import { MENU_STRATEGI_UPDATED_EVENT } from '../data/menuStrategiCatalog';
import type { SubmissionRecord } from '../types/report';
import {
  EYE_REPORT_PERIODS,
  MONTH_NAMES_ID,
  formatDateRangeLabelID,
  formatRupiah,
  getMonthWeekNumber,
  getMonthWeekRanges,
  getReportPeriodBadgeText,
  getTodayDateISO,
  matchesReportDateRange,
  matchesReportPeriod,
  resolveEffectiveTodayDate,
  type EyeReportPeriod,
  type ReportDateRange,
} from '../utils/analytics';
import {
  buildMenuBasePriceLookup,
  getSpecialMenuRecordNominal,
} from '../utils/specialMenuPricing';
import { useCurrentDayDate } from '../utils/useCurrentDayDate';
import { ReportExportButtons } from './ReportExportButtons';

export type SpecialRecapMenuId =
  | 'cityLedger'
  | 'customerSatisfaction'
  | 'complimentary';

interface SpecialMenuMeta {
  id: SpecialRecapMenuId;
  label: string;
  cardTitle: string;
  recapTitle: string;
}

const SPECIAL_MENUS: SpecialMenuMeta[] = [
  {
    id: 'cityLedger',
    label: 'CITY LEDGER',
    cardTitle: 'City Ledger',
    recapTitle: 'REKAP CITY LEDGER',
  },
  {
    id: 'complimentary',
    label: 'COMPLIMENTARY',
    cardTitle: 'Complimentary',
    recapTitle: 'REKAP COMPLIMENTARY',
  },
  {
    id: 'customerSatisfaction',
    label: 'CUSTOMER SATISFACTION',
    cardTitle: 'Customer Satisfaction',
    recapTitle: 'REKAP CUSTOMER SATISFACTION',
  },
];

function MenuBadgeIcon({ id, className }: { id: SpecialRecapMenuId; className?: string }) {
  if (id === 'cityLedger') return <Building2 className={`text-[#3B5BDB] ${className ?? ''}`} />;
  if (id === 'customerSatisfaction') return <Star className={`text-amber-500 ${className ?? ''}`} />;
  return <Gift className={`text-[#EA580C] ${className ?? ''}`} />;
}

export function isSpecialRecapMenuId(id: string): id is SpecialRecapMenuId {
  return (
    id === 'cityLedger' ||
    id === 'customerSatisfaction' ||
    id === 'complimentary'
  );
}

interface DailySpecialRecapEyeTableProps {
  menuId: SpecialRecapMenuId;
  records: SubmissionRecord[];
  outletFilter?: string;
  dateRange?: ReportDateRange | null;
  isOpen?: boolean;
  defaultOpen?: boolean;
  onToggle?: () => void;
  onOpenPage?: () => void;
}

function formatDateCompact(dateStr: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr || '-';
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const mShort = dt.toLocaleString('id-ID', { month: 'short' });
  return `${d} ${mShort} ${y}`;
}

export function DailySpecialRecapEyeTable({
  menuId,
  records,
  outletFilter = 'ALL',
  dateRange = null,
  isOpen: controlledOpen,
  defaultOpen = false,
  onToggle,
  onOpenPage,
}: DailySpecialRecapEyeTableProps) {
  const [internalOpen, setInternalOpen] = useState(defaultOpen);
  const [period, setPeriod] = useState<EyeReportPeriod>('bulanan');
  const open = onOpenPage
    ? false
    : controlledOpen !== undefined
      ? controlledOpen
      : internalOpen;
  const handleToggle =
    onOpenPage ?? onToggle ?? (() => setInternalOpen((prev) => !prev));

  const meta =
    SPECIAL_MENUS.find((m) => m.id === menuId) ?? SPECIAL_MENUS[0];

  const liveNow = useCurrentDayDate();
  const [catalogVersion, setCatalogVersion] = useState(0);

  useEffect(() => {
    const bump = () => setCatalogVersion((v) => v + 1);
    window.addEventListener(MENU_STRATEGI_UPDATED_EVENT, bump);
    window.addEventListener('storage', bump);
    return () => {
      window.removeEventListener(MENU_STRATEGI_UPDATED_EVENT, bump);
      window.removeEventListener('storage', bump);
    };
  }, []);

  const {
    periodBadge,
    rows,
    weeklySummary,
    yearlyMonthlySummary,
    todayTotal,
    todayCount,
    mtdTotal,
    mtdCount,
    periodTotal,
    footerLabel,
  } = useMemo(() => {
    void catalogVersion;
    const menuPriceLookup = buildMenuBasePriceLookup();
    const now = resolveEffectiveTodayDate(liveNow, dateRange);
    const y = now.getFullYear();
    const m = now.getMonth();
    const days = new Date(y, m + 1, 0).getDate();
    const currentMonthPrefix = `${y}-${String(m + 1).padStart(2, '0')}`;
    const todayISO = getTodayDateISO(now);
    const mShort = now.toLocaleString('id-ID', { month: 'short' });
    const mLong = now.toLocaleString('id-ID', { month: 'long' });

    const menuOutletRecords = records.filter((rec) => {
      if (rec.menu !== menuId) return false;
      if (
        outletFilter &&
        outletFilter !== 'ALL' &&
        rec.outlet?.trim() !== outletFilter
      ) {
        return false;
      }
      return true;
    });

    // Front summary: Today (tanggal berjalan / tanggal terpilih) & MTD (atau rentang filter)
    let todaySum = 0;
    let todayEntries = 0;
    let mtdSum = 0;
    let mtdEntries = 0;

    for (const rec of menuOutletRecords) {
      const nominal = getSpecialMenuRecordNominal(rec, menuPriceLookup);
      if (rec.date === todayISO) {
        todaySum += nominal;
        todayEntries += 1;
      }
      const inMtdScope = dateRange
        ? matchesReportDateRange(rec.date, dateRange)
        : rec.date?.startsWith(currentMonthPrefix);
      if (inMtdScope) {
        mtdSum += nominal;
        mtdEntries += 1;
      }
    }

    const periodRecords = menuOutletRecords
      .filter((rec) =>
        dateRange
          ? matchesReportDateRange(rec.date, dateRange)
          : matchesReportPeriod(rec.date, period, now),
      )
      .slice()
      .sort((a, b) => a.date.localeCompare(b.date) || a.ts - b.ts);

    const periodSum = periodRecords.reduce(
      (sum, rec) => sum + getSpecialMenuRecordNominal(rec, menuPriceLookup),
      0,
    );

    const builtRows: Array<{
      key: string;
      dayLabel: string;
      weekNum?: 1 | 2 | 3 | 4;
      staff: string;
      outlet: string;
      itemMenu: string;
      harga: number | null;
      masalah: string;
      pic: string;
      submittedByName: string;
      rowTotal: number;
    }> = [];

    if (!dateRange && (period === 'bulanan' || period === 'harian')) {
      const byDay = new Map<number, SubmissionRecord[]>();
      for (const rec of periodRecords) {
        const dayNum = Number(rec.date.slice(8, 10));
        if (!Number.isFinite(dayNum) || dayNum < 1 || dayNum > days) continue;
        const list = byDay.get(dayNum) ?? [];
        list.push(rec);
        byDay.set(dayNum, list);
      }

      const maxDay = period === 'harian' ? Math.max(1, now.getDate()) : days;
      for (let d = 1; d <= maxDay; d++) {
        const dayLabel = `${d} ${mShort}`;
        const list = byDay.get(d);
        if (!list || list.length === 0) {
          builtRows.push({
            key: `empty-${d}`,
            dayLabel,
            staff: '-',
            outlet: '',
            itemMenu: '-',
            harga: null,
            masalah: '-',
            pic: '-',
            submittedByName: '-',
            rowTotal: 0,
          });
        } else {
          for (const rec of list) {
            const vals = rec.vals ?? [];
            const harga = getSpecialMenuRecordNominal(rec, menuPriceLookup);
            builtRows.push({
              key: `rec-${d}-${rec.ts}`,
              dayLabel,
              staff: vals[0]?.trim() || '-',
              outlet: rec.outlet?.trim() || '',
              itemMenu: vals[1]?.trim() || '-',
              harga,
              masalah: vals[3]?.trim() || '-',
              pic: vals[4]?.trim() || '-',
              submittedByName: rec.submittedByName?.trim() || '-',
              rowTotal: harga,
            });
          }
        }
      }
    } else if (!dateRange && period === 'mingguan') {
      const weekRanges = getMonthWeekRanges(now);
      for (const wk of weekRanges) {
        const wkRecs = periodRecords.filter(
          (rec) => getMonthWeekNumber(rec.date) === wk.weekNum,
        );
        if (wkRecs.length === 0) {
          builtRows.push({
            key: `empty-wk-${wk.weekNum}`,
            dayLabel: `${wk.label} (${wk.rangeLabel})`,
            weekNum: wk.weekNum,
            staff: '-',
            outlet: '',
            itemMenu: 'Belum ada data',
            harga: null,
            masalah: '-',
            pic: '-',
            submittedByName: '-',
            rowTotal: 0,
          });
        } else {
          for (const rec of wkRecs) {
            const vals = rec.vals ?? [];
            const harga = getSpecialMenuRecordNominal(rec, menuPriceLookup);
            builtRows.push({
              key: `rec-wk-${wk.weekNum}-${rec.ts}`,
              dayLabel: formatDateCompact(rec.date),
              weekNum: wk.weekNum,
              staff: vals[0]?.trim() || '-',
              outlet: rec.outlet?.trim() || '',
              itemMenu: vals[1]?.trim() || '-',
              harga,
              masalah: vals[3]?.trim() || '-',
              pic: vals[4]?.trim() || '-',
              submittedByName: rec.submittedByName?.trim() || '-',
              rowTotal: harga,
            });
          }
        }
      }
    } else if (periodRecords.length === 0) {
      builtRows.push({
        key: `empty-${period}`,
        dayLabel: '-',
        staff: '-',
        outlet: '',
        itemMenu: 'Belum ada data',
        harga: null,
        masalah: '-',
        pic: '-',
        submittedByName: '-',
        rowTotal: 0,
      });
    } else {
      for (const rec of periodRecords) {
        const vals = rec.vals ?? [];
        const harga = getSpecialMenuRecordNominal(rec, menuPriceLookup);
        builtRows.push({
          key: `rec-${period}-${rec.ts}`,
          dayLabel: formatDateCompact(rec.date),
          staff: vals[0]?.trim() || '-',
          outlet: rec.outlet?.trim() || '',
          itemMenu: vals[1]?.trim() || '-',
          harga,
          masalah: vals[3]?.trim() || '-',
          pic: vals[4]?.trim() || '-',
          submittedByName: rec.submittedByName?.trim() || '-',
          rowTotal: harga,
        });
      }
    }

    const weeklySummary =
      !dateRange && period === 'mingguan'
        ? getMonthWeekRanges(now).map((wk) => {
            const wkRecs = periodRecords.filter(
              (rec) => getMonthWeekNumber(rec.date) === wk.weekNum,
            );
            return {
              ...wk,
              count: wkRecs.length,
              total: wkRecs.reduce(
                (s, rec) => s + getSpecialMenuRecordNominal(rec, menuPriceLookup),
                0,
              ),
            };
          })
        : [];

    const yearlyMonthlySummary =
      !dateRange && period === 'tahunan'
        ? MONTH_NAMES_ID.map((monthName, mIdx) => {
            const prefix = `${y}-${String(mIdx + 1).padStart(2, '0')}`;
            const moRecs = periodRecords.filter((rec) =>
              rec.date?.startsWith(prefix),
            );
            return {
              monthName,
              count: moRecs.length,
              total: moRecs.reduce(
                (s, rec) => s + getSpecialMenuRecordNominal(rec, menuPriceLookup),
                0,
              ),
            };
          })
        : [];

    const totalTitle = dateRange
      ? `TOTAL (${formatDateRangeLabelID(dateRange)})`
      : period === 'harian'
        ? `TOTAL HARIAN (1 s/d ${now.getDate()} ${mShort.toUpperCase()} ${y})`
        : period === 'mingguan'
          ? `TOTAL MINGGUAN (WEEK 1–4 · ${mLong.toUpperCase()} ${y})`
          : period === 'bulanan'
            ? `TOTAL BULANAN (${mLong.toUpperCase()} ${y})`
            : `TOTAL TAHUNAN (JAN–DES ${y})`;

    return {
      periodBadge: dateRange
        ? formatDateRangeLabelID(dateRange)
        : getReportPeriodBadgeText(period, now),
      rows: builtRows,
      weeklySummary,
      yearlyMonthlySummary,
      todayTotal: todaySum,
      todayCount: todayEntries,
      mtdTotal: mtdSum,
      mtdCount: mtdEntries,
      periodTotal: periodSum,
      footerLabel: totalTitle,
    };
  }, [records, menuId, outletFilter, period, dateRange, liveNow, catalogVersion]);

  const showOutletSubtext = !outletFilter || outletFilter === 'ALL';

  if (onOpenPage) {
    return (
      <section className="like-card relative rounded-[20px] border border-slate-200/70 bg-white p-[18px] shadow-[0_2px_12px_rgba(0,0,0,0.04)]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex items-center gap-2.5 text-[18px] font-extrabold text-slate-900 sm:text-[19px]">
            <MenuBadgeIcon id={menuId} className="h-5 w-5 shrink-0" />
            <span>{meta.cardTitle}</span>
          </h3>
          <div className="flex items-center gap-2">
            <ReportExportButtons
              menuId={menuId}
              records={records}
              outletFilter={outletFilter}
              effectiveToday={resolveEffectiveTodayDate(liveNow, dateRange, '')}
              period="bulanan"
              dateRange={dateRange}
              compact
            />
            <button
              id={`eye_${menuId}`}
              type="button"
              aria-label={`Lihat ${meta.recapTitle}`}
              onClick={onOpenPage}
              className="like-eye flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-white text-[#1E2A8A] shadow-[0_2px_8px_rgba(0,0,0,0.05)] transition-colors hover:bg-[#EEF2FF]"
            >
              <Eye className="h-[18px] w-[18px] shrink-0" />
            </button>
          </div>
        </div>

        <div className="mt-1">
          <div className="flex items-center justify-between gap-4 py-3.5 text-[15px] text-slate-600 sm:text-[16px]">
            <span>Today</span>
            <span className="font-mono font-bold text-slate-900 tabular-nums">
              {todayTotal > 0 ? formatRupiah(todayTotal) : '-'}
            </span>
          </div>
          <div className="flex items-center justify-between gap-4 border-t border-dashed border-slate-200 py-3.5 pb-1 text-[15px] text-slate-600 sm:text-[16px]">
            <span>MTD</span>
            <span className="font-mono font-bold text-slate-900 tabular-nums">
              {mtdTotal > 0 ? formatRupiah(mtdTotal) : '-'}
            </span>
          </div>
        </div>
      </section>
    );
  }

  return (
    <div
      className={`ana-nominal-card relative rounded-[18px] border border-slate-200/80 bg-white p-3.5 space-y-2.5 ${
        open ? 'md:col-span-3' : ''
      }`}
    >
      <div id={`wrap_${menuId}`}>
        <button
          id={`eye_${menuId}`}
          type="button"
          aria-expanded={open}
          aria-controls={`recap_${menuId}`}
          aria-label={open ? `Sembunyikan ${meta.recapTitle}` : `Lihat ${meta.recapTitle}`}
          onClick={handleToggle}
          className={`absolute top-3 right-3 z-10 flex h-9 w-9 items-center justify-center rounded-full border shadow-xs transition-colors ${
            open
              ? 'border-[#1E2A8A] bg-[#1E2A8A] text-white hover:bg-[#192373]'
              : 'border-slate-200 bg-white text-[#1E2A8A] hover:bg-[#EEF2FF]'
          }`}
        >
          {open ? (
            <EyeOff className="h-4 w-4 shrink-0" />
          ) : (
            <Eye className="h-4 w-4 shrink-0" />
          )}
        </button>
      </div>

      <div>
        <h4 className="flex items-center gap-2 pr-11 text-xs font-extrabold tracking-wide text-[#1E2A8A] uppercase sm:text-sm">
          <MenuBadgeIcon id={menuId} className="h-4 w-4 shrink-0" />
          <span>{meta.label}</span>
        </h4>

        {/* Tampilan Depan: Today & MTD saja */}
        <div className="mt-2.5 grid grid-cols-2 gap-2">
          <div className="rounded-xl border border-slate-200/70 bg-[#F4F5F9] p-2.5">
            <span className="block text-[10px] font-bold tracking-wider text-slate-500 uppercase">
              TODAY
            </span>
            <div className="mt-0.5 font-mono text-base font-black text-[#16A34A] tabular-nums sm:text-lg">
              {formatRupiah(todayTotal)}
            </div>
            <span className="block text-[10px] font-medium text-slate-500 tabular-nums">
              {todayCount} data
            </span>
          </div>

          <div className="rounded-xl border border-[#C7D2FE]/70 bg-[#EEF2FF] p-2.5">
            <span className="block text-[10px] font-bold tracking-wider text-[#1E2A8A] uppercase">
              MTD
            </span>
            <div className="mt-0.5 font-mono text-base font-black text-[#1E2A8A] tabular-nums sm:text-lg">
              {formatRupiah(mtdTotal)}
            </div>
            <span className="block text-[10px] font-medium text-[#1E2A8A]/70 tabular-nums">
              {mtdCount} data
            </span>
          </div>
        </div>
      </div>

      <div
        id={`recap_${menuId}`}
        className={open ? 'pt-1 space-y-3' : 'hidden'}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="flex items-center gap-2 text-xs font-extrabold tracking-wide text-[#1E2A8A] uppercase sm:text-sm">
            <MenuBadgeIcon id={menuId} className="h-4 w-4 shrink-0" />
            <span>{meta.recapTitle}</span>
          </h4>
          <span className="rounded-lg bg-[#EEF2FF] px-2.5 py-1 text-[11px] font-bold text-[#1E2A8A]">
            {outletFilter && outletFilter !== 'ALL' ? outletFilter : 'Semua Outlet'} ·{' '}
            {periodBadge}
          </span>
        </div>

        {/* Pilihan Harian / Mingguan / Bulanan / Tahunan di dalam tanda mata */}
        <div className="grid grid-cols-4 gap-1.5">
          {EYE_REPORT_PERIODS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setPeriod(p.id)}
              className={`min-h-[34px] rounded-xl px-2 py-1.5 text-[11px] font-extrabold tracking-wide transition-colors ${
                period === p.id
                  ? 'bg-[#1E2A8A] text-white shadow-xs'
                  : 'border border-slate-200 bg-[#F4F5F9] text-[#1E2A8A] hover:bg-[#EEF2FF]'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>

        {weeklySummary.length > 0 && (
          <div className="space-y-2.5">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {weeklySummary.map((wk) => (
                <div
                  key={`sp-wk-${wk.weekNum}`}
                  className="rounded-xl border border-slate-200/80 bg-[#F4F5F9] p-2.5"
                >
                  <div className="flex items-center justify-between text-[10px] font-extrabold text-[#1E2A8A] uppercase">
                    <span>{wk.label}</span>
                    <span className="text-slate-500">{wk.rangeLabel}</span>
                  </div>
                  <div className="mt-1 font-mono text-sm font-black text-slate-900 tabular-nums">
                    {formatRupiah(wk.total)}
                  </div>
                  <div className="text-[10px] font-medium text-slate-500 tabular-nums">
                    {wk.count} data
                  </div>
                </div>
              ))}
            </div>
            <div className="overflow-x-auto rounded-xl border border-slate-200/80">
              <table className="w-full min-w-[420px] border-collapse text-right text-xs">
                <thead>
                  <tr className="bg-[#1E2A8A] text-[11px] font-bold tracking-wider text-white uppercase">
                    <th className="px-3 py-2 text-left whitespace-nowrap">MINGGU (WEEK 1 – 4)</th>
                    <th className="px-3 py-2 text-right whitespace-nowrap">JUMLAH DATA</th>
                    <th className="px-3 py-2 text-right whitespace-nowrap">TOTAL NOMINAL</th>
                  </tr>
                </thead>
                <tbody className="font-mono tabular-nums text-slate-800">
                  {weeklySummary.map((wk) => (
                    <tr
                      key={`sp-wk-row-${wk.weekNum}`}
                      className="border-b border-slate-100 even:bg-[#F4F5F9] last:border-b-0"
                    >
                      <td className="px-3 py-2 text-left font-sans font-bold text-[#1E2A8A]">
                        {wk.label} ({wk.rangeLabel})
                      </td>
                      <td className="px-3 py-2">{wk.count.toLocaleString('id-ID')}</td>
                      <td className="px-3 py-2 font-bold text-[#1E2A8A]">
                        {formatRupiah(wk.total)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {yearlyMonthlySummary.length > 0 && (
          <div className="overflow-x-auto rounded-xl border border-slate-200/80">
            <table className="w-full min-w-[420px] border-collapse text-right text-xs">
              <thead>
                <tr className="bg-[#1E2A8A] text-[11px] font-bold tracking-wider text-white uppercase">
                  <th className="px-3 py-2 text-left whitespace-nowrap">BULAN</th>
                  <th className="px-3 py-2 text-right whitespace-nowrap">JUMLAH DATA</th>
                  <th className="px-3 py-2 text-right whitespace-nowrap">TOTAL NOMINAL</th>
                </tr>
              </thead>
              <tbody className="font-mono tabular-nums text-slate-800">
                {yearlyMonthlySummary.map((mo) => (
                  <tr
                    key={mo.monthName}
                    className="border-b border-slate-100 even:bg-[#F4F5F9] last:border-b-0"
                  >
                    <td className="px-3 py-2 text-left font-sans font-bold text-[#1E2A8A]">
                      {mo.monthName}
                    </td>
                    <td className="px-3 py-2">{mo.count.toLocaleString('id-ID')}</td>
                    <td className="px-3 py-2 font-bold text-[#1E2A8A]">
                      {formatRupiah(mo.total)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="overflow-x-auto rounded-xl border border-slate-200/80">
          <div className="border-b border-slate-200/80 bg-[#EEF2FF] px-3 py-2 text-[11px] font-extrabold tracking-wide text-[#1E2A8A] uppercase">
            {dateRange
              ? `TABEL REKAP ${meta.label} (${formatDateRangeLabelID(dateRange)})`
              : period === 'harian'
                ? `TABEL REKAP HARIAN ${meta.label}`
                : period === 'mingguan'
                  ? `DETAIL TRANSAKSI MINGGUAN ${meta.label}`
                  : period === 'bulanan'
                    ? `TABEL REKAP BULANAN ${meta.label}`
                    : `DETAIL TRANSAKSI TAHUNAN ${meta.label}`}
          </div>
          <table className="w-full min-w-[780px] border-collapse text-right text-xs">
            <thead>
              <tr className="bg-[#1E2A8A] text-[11px] font-bold tracking-wider text-white uppercase">
                <th className="px-3 py-2.5 text-left whitespace-nowrap">TANGGAL</th>
                <th className="px-3 py-2.5 text-left whitespace-nowrap">NAMA STAFF</th>
                <th className="px-3 py-2.5 text-left whitespace-nowrap">ITEM MENU</th>
                <th className="px-3 py-2.5 text-right whitespace-nowrap">HARGA</th>
                <th className="px-3 py-2.5 text-left whitespace-nowrap">TEMUAN MASALAH</th>
                <th className="px-3 py-2.5 text-left whitespace-nowrap">PIC</th>
                <th className="px-3 py-2.5 text-left whitespace-nowrap">DIINPUT OLEH</th>
                <th className="px-3 py-2.5 text-right whitespace-nowrap">TOTAL</th>
              </tr>
            </thead>
            <tbody className="font-mono tabular-nums text-slate-800">
              {rows.map((row) => (
                <tr
                  key={row.key}
                  className="border-b border-slate-100 even:bg-[#F4F5F9] last:border-b-0"
                >
                  <td className="px-3 py-2 text-left font-sans font-bold text-[#1E2A8A] whitespace-nowrap">
                    {row.weekNum && !row.dayLabel.startsWith('Week') ? (
                      <span className="mr-1.5 text-[10px] font-extrabold text-[#6C3BFF]">
                        [W{row.weekNum}]
                      </span>
                    ) : null}
                    {row.dayLabel}
                  </td>
                  <td className="px-3 py-2 text-left font-sans">
                    <span className="font-semibold text-slate-800">{row.staff}</span>
                    {showOutletSubtext && row.outlet && (
                      <span className="block text-[10px] font-medium text-slate-500">
                        {row.outlet}
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-2 text-left font-sans text-slate-700">
                    {row.itemMenu}
                  </td>
                  <td className="px-3 py-2 whitespace-nowrap">
                    {row.harga !== null ? formatRupiah(row.harga) : '-'}
                  </td>
                  <td
                    className={`px-3 py-2 text-left font-sans ${
                      row.masalah !== '-'
                        ? 'font-semibold text-[#DC2626]'
                        : 'text-slate-400'
                    }`}
                  >
                    {row.masalah}
                  </td>
                  <td className="px-3 py-2 text-left font-sans text-slate-700">
                    {row.pic}
                  </td>
                  <td className="px-3 py-2 text-left font-sans font-semibold text-slate-700 whitespace-nowrap">
                    {row.submittedByName}
                  </td>
                  <td className="px-3 py-2 font-bold text-[#1E2A8A] whitespace-nowrap">
                    {formatRupiah(row.rowTotal)}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot className="font-mono tabular-nums">
              <tr className="bg-[#EEF2FF] font-extrabold text-[#1E2A8A]">
                <td colSpan={7} className="px-3 py-2.5 text-left font-sans">
                  {footerLabel}
                </td>
                <td className="px-3 py-2.5 whitespace-nowrap">
                  {formatRupiah(periodTotal)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    </div>
  );
}

interface SpecialMenuRecapSectionProps {
  records: SubmissionRecord[];
  selectedOutlet: string;
  dateRange?: ReportDateRange | null;
  onOpenMenuReport?: (menuId: SpecialRecapMenuId) => void;
}

export function SpecialMenuRecapSection({
  records,
  selectedOutlet,
  dateRange = null,
  onOpenMenuReport,
}: SpecialMenuRecapSectionProps) {
  const [openRecap, setOpenRecap] = useState<Record<SpecialRecapMenuId, boolean>>({
    cityLedger: false,
    customerSatisfaction: false,
    complimentary: false,
  });

  if (onOpenMenuReport) {
    return (
      <div id="frontTodayMtd" className="space-y-3.5">
        {SPECIAL_MENUS.map((item) => (
          <DailySpecialRecapEyeTable
            key={item.id}
            menuId={item.id}
            records={records}
            outletFilter={selectedOutlet}
            dateRange={dateRange}
            onOpenPage={() => onOpenMenuReport(item.id)}
          />
        ))}
      </div>
    );
  }

  return (
    <section className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs sm:p-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
        <div>
          <h2 className="text-sm font-extrabold text-[#1E2A8A] uppercase sm:text-base">
            City Ledger · Complimentary · Customer Satisfaction
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Ringkasan Today &amp; MTD · Klik tanda mata untuk melihat detail
          </p>
        </div>
      </div>

      <div id="frontTodayMtd" className="grid grid-cols-1 gap-3 md:grid-cols-3">
        {SPECIAL_MENUS.map((item) => (
          <DailySpecialRecapEyeTable
            key={item.id}
            menuId={item.id}
            records={records}
            outletFilter={selectedOutlet}
            dateRange={dateRange}
            isOpen={openRecap[item.id]}
            onToggle={() =>
              setOpenRecap((prev) => ({
                ...prev,
                [item.id]: !prev[item.id],
              }))
            }
          />
        ))}
      </div>
    </section>
  );
}
