import { Fragment, useEffect, useMemo, useState } from 'react';
import {
  Award,
  CalendarCheck,
  CalendarClock,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Eye,
  Medal,
  Trophy,
  UserCheck,
  UserX,
  Users,
} from 'lucide-react';
import { OUTLETS } from '../data/menus';
import type { SubmissionRecord } from '../types/report';
import {
  formatDateRangeLabelID,
  matchesReportDateRange,
  resolveEffectiveTodayDate,
  type ReportDateRange,
} from '../utils/analytics';
import { CLOUD_DATA_UPDATED_EVENT } from '../utils/cloudSync';
import { ReportExportButtons } from './ReportExportButtons';
import {
  COMPETENCY_TEST_TYPES,
  COMPETENCY_TEST_UPDATED_EVENT,
  buildCompetencyStaffSummary,
  formatCompetencyDateID,
  formatCompetencyScore,
  getCompetencyStatusBadgeClasses,
  getCompetencyTestTypeShortLabel,
  loadCompetencyTestItems,
  loadCompetencyTestItemsForOutlets,
  type CompetencyTestType,
} from '../utils/competencyTest';
import {
  MANPOWER_SCHEDULE_UPDATED_EVENT,
  SCHEDULE_SHIFT_CODES,
  buildWorkingScheduleWaText,
  getScheduleCodeDef,
  isAlfaShiftCode,
  isCasualPosition,
  isIzinShiftCode,
  isOffShiftCode,
  isResignShiftCode,
  isSickShiftCode,
  isWorkShiftCode,
  loadManpowerScheduleStore,
  makeStaffScheduleKey,
} from '../utils/manpowerSchedule';
import { copyPlainTextSyncOrAsync } from '../utils/reservasiImageExport';
import {
  isRegionalServiceManagerRole,
  loadManpowerData,
} from './ManpowerTableSection';

interface DashboardManpowerAndCompetencySectionProps {
  records?: SubmissionRecord[];
  dateRange?: ReportDateRange | null;
  selectedOutlet: string;
  todayISO: string;
  onOpenMenuReport: (menuId: string) => void;
}

interface ScheduleDateInfo {
  iso: string;
  monthKey: string;
  dayStr: string;
  labelID: string;
}

interface ScheduleStaffRow {
  key: string;
  outlet: string;
  nama: string;
  role: string;
  jabatan: string;
  code: string;
  shiftLabel: string;
  shiftOrder: number;
  staffOrder: number;
}

interface OutletDaySummary {
  outlet: string;
  totalManPower: number;
  inchargeRows: ScheduleStaffRow[];
  offRows: ScheduleStaffRow[];
  unscheduledCount: number;
  shiftCounts: Record<string, number>;
}

const SHIFT_ORDER_MAP = new Map<string, number>(
  SCHEDULE_SHIFT_CODES.map((def, idx) => [def.code, idx]),
);

function getScheduleDateInfo(
  todayISO: string,
  offsetDays: number,
): ScheduleDateInfo {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec((todayISO ?? '').trim());
  const base = match
    ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
    : new Date();
  const target = new Date(
    base.getFullYear(),
    base.getMonth(),
    base.getDate() + offsetDays,
  );
  const y = target.getFullYear();
  const m = String(target.getMonth() + 1).padStart(2, '0');
  const d = String(target.getDate()).padStart(2, '0');
  return {
    iso: `${y}-${m}-${d}`,
    monthKey: `${y}-${m}`,
    dayStr: String(target.getDate()),
    labelID: target.toLocaleDateString('id-ID', {
      weekday: 'long',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }),
  };
}

function buildOutletDaySummary(
  outlet: string,
  monthKey: string,
  dayStr: string,
): OutletDaySummary {
  const data = loadManpowerData(outlet);
  const scheduleStore = loadManpowerScheduleStore(outlet);
  const monthMap = scheduleStore.months[monthKey] ?? {};

  const inchargeRows: ScheduleStaffRow[] = [];
  const offRows: ScheduleStaffRow[] = [];
  const shiftCounts: Record<string, number> = {};
  let totalManPower = 0;
  let unscheduledCount = 0;
  let staffOrder = 0;

  for (const dept of data.departments ?? []) {
    const deptName = (dept.name ?? '').trim() || '-';
    for (const member of dept.staff ?? []) {
      const nama = (member[0] ?? '').trim();
      const jabatan = (member[1] ?? '').trim();
      if (!nama || isRegionalServiceManagerRole(jabatan)) continue;

      totalManPower += 1;
      const curOrder = staffOrder++;
      const staffKey = makeStaffScheduleKey(nama);
      const rawCode = (monthMap[staffKey]?.[dayStr] ?? '').trim().toUpperCase();

      if (!rawCode) {
        unscheduledCount += 1;
        continue;
      }

      const def = getScheduleCodeDef(rawCode);
      const normalizedCode = def?.code ?? rawCode;
      const row: ScheduleStaffRow = {
        key: `${outlet}::${staffKey}::${curOrder}`,
        outlet,
        nama,
        role: deptName,
        jabatan: jabatan || '-',
        code: normalizedCode,
        shiftLabel: def?.label ?? rawCode,
        shiftOrder: SHIFT_ORDER_MAP.get(normalizedCode) ?? 99,
        staffOrder: curOrder,
      };

      if (isWorkShiftCode(rawCode)) {
        inchargeRows.push(row);
        shiftCounts[normalizedCode] = (shiftCounts[normalizedCode] ?? 0) + 1;
      } else if (isOffShiftCode(rawCode)) {
        offRows.push(row);
      } else {
        unscheduledCount += 1;
      }
    }
  }

  inchargeRows.sort(
    (a, b) => a.shiftOrder - b.shiftOrder || a.staffOrder - b.staffOrder,
  );
  offRows.sort((a, b) => a.staffOrder - b.staffOrder);

  return {
    outlet,
    totalManPower,
    inchargeRows,
    offRows,
    unscheduledCount,
    shiftCounts,
  };
}

function getCategoryAccent(type: CompetencyTestType): {
  card: string;
  label: string;
  value: string;
} {
  switch (type) {
    case 'SOS':
      return {
        card: 'border-emerald-200/80 bg-emerald-50/70',
        label: 'text-emerald-700',
        value: 'text-emerald-900',
      };
    case 'NPD Menu Description':
      return {
        card: 'border-[#6C3BFF]/25 bg-[#F5F2FF]',
        label: 'text-[#6C3BFF]',
        value: 'text-[#1E2A8A]',
      };
    case 'Product Knowledge':
    default:
      return {
        card: 'border-[#C7D2FE] bg-[#EEF2FF]',
        label: 'text-[#1E2A8A]',
        value: 'text-[#1E2A8A]',
      };
  }
}

interface DashboardManpowerDayCardProps {
  variant: 'today' | 'tomorrow';
  dateInfo: ScheduleDateInfo;
  selectedOutlet: string;
  records: SubmissionRecord[];
  effectiveToday: Date;
  dateRange: ReportDateRange | null;
  dataVersion: number;
  copiedWaKey: string | null;
  onCopyWa: (
    key: string,
    dateISO: string,
    summaries: OutletDaySummary[],
  ) => void;
  onOpenSchedule: () => void;
}

function DashboardManpowerDayCard({
  variant,
  dateInfo,
  selectedOutlet,
  records,
  effectiveToday,
  dateRange,
  dataVersion,
  copiedWaKey,
  onCopyWa,
  onOpenSchedule,
}: DashboardManpowerDayCardProps) {
  const [expandedOutlet, setExpandedOutlet] = useState<string | null>(null);

  const isToday = variant === 'today';
  const keyPrefix = isToday ? 'TODAY' : 'TOMORROW';
  const dayWord = isToday ? 'hari ini' : 'besok';
  const dayWordCap = isToday ? 'Hari Ini' : 'Besok';
  const title = isToday
    ? 'Man Power Incharge Today'
    : 'Man Power Incharge Tomorrow';
  const isAllOutlets = selectedOutlet === 'ALL';
  const outletLabel = isAllOutlets ? 'Semua Outlet' : selectedOutlet;

  useEffect(() => {
    setExpandedOutlet(null);
  }, [selectedOutlet]);

  const summaries = useMemo(() => {
    void dataVersion;
    const targets = isAllOutlets ? [...OUTLETS] : [selectedOutlet];
    return targets.map((out) =>
      buildOutletDaySummary(out, dateInfo.monthKey, dateInfo.dayStr),
    );
  }, [
    dataVersion,
    isAllOutlets,
    selectedOutlet,
    dateInfo.monthKey,
    dateInfo.dayStr,
  ]);

  const totals = useMemo(() => {
    let totalManPower = 0;
    let totalIncharge = 0;
    let totalOff = 0;
    let totalUnscheduled = 0;
    const shiftCounts: Record<string, number> = {};

    for (const s of summaries) {
      totalManPower += s.totalManPower;
      totalIncharge += s.inchargeRows.length;
      totalOff += s.offRows.length;
      totalUnscheduled += s.unscheduledCount;
      for (const [code, cnt] of Object.entries(s.shiftCounts)) {
        shiftCounts[code] = (shiftCounts[code] ?? 0) + cnt;
      }
    }

    return {
      totalManPower,
      totalIncharge,
      totalOff,
      totalUnscheduled,
      shiftCounts,
    };
  }, [summaries]);

  const singleOutletSummary = isAllOutlets ? null : summaries[0] ?? null;
  const headerCopyKey = `${keyPrefix}_HEADER`;

  return (
    <section className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs sm:p-5">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-start gap-2.5">
          <div
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
              isToday
                ? 'bg-[#EEF2FF] text-[#1E2A8A]'
                : 'bg-[#F5F2FF] text-[#6C3BFF]'
            }`}
          >
            {isToday ? (
              <CalendarCheck className="h-4 w-4" />
            ) : (
              <CalendarClock className="h-4 w-4" />
            )}
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-extrabold uppercase tracking-wide text-slate-900 sm:text-base">
                {title}
              </h2>
              <span
                className={`rounded-md px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider ${
                  isToday
                    ? 'bg-[#1E2A8A] text-white'
                    : 'bg-[#6C3BFF] text-white'
                }`}
              >
                {dayWordCap}
              </span>
            </div>
            <p className="text-xs font-medium text-slate-500">
              {dateInfo.labelID} • {outletLabel}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <ReportExportButtons
            menuId="manPower"
            records={records}
            outletFilter={selectedOutlet}
            effectiveToday={effectiveToday}
            period="bulanan"
            dateRange={dateRange}
            compact
          />
          <button
            type="button"
            onClick={() => onCopyWa(headerCopyKey, dateInfo.iso, summaries)}
            title={`Salin Working Schedule ${dayWord} format WhatsApp`}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-700 transition hover:bg-emerald-100"
          >
            {copiedWaKey === headerCopyKey ? (
              <>
                <Check className="h-3.5 w-3.5" />
                <span>Tersalin!</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                <span>Copy WA</span>
              </>
            )}
          </button>
          <button
            type="button"
            onClick={onOpenSchedule}
            title="Buka Man Power & Schedule"
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#C7D2FE] bg-[#EEF2FF] px-3 py-1.5 text-xs font-bold text-[#1E2A8A] transition hover:bg-[#E0E7FF]"
          >
            <Eye className="h-3.5 w-3.5" />
            <span>Schedule</span>
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="mb-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <div className="rounded-xl border border-slate-200/90 bg-slate-50/80 px-3 py-2.5">
          <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500">
            <Users className="h-3.5 w-3.5 text-[#1E2A8A]" />
            <span>Total Man Power</span>
          </div>
          <p className="mt-1 font-mono text-xl font-extrabold tabular-nums text-slate-900">
            {totals.totalManPower}
          </p>
        </div>
        <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/70 px-3 py-2.5">
          <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-emerald-700">
            <UserCheck className="h-3.5 w-3.5" />
            <span>Incharge {dayWordCap}</span>
          </div>
          <p className="mt-1 font-mono text-xl font-extrabold tabular-nums text-emerald-800">
            {totals.totalIncharge}
          </p>
        </div>
        <div className="rounded-xl border border-rose-200/80 bg-rose-50/70 px-3 py-2.5">
          <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-rose-700">
            <UserX className="h-3.5 w-3.5" />
            <span>OFF / CUTI</span>
          </div>
          <p className="mt-1 font-mono text-xl font-extrabold tabular-nums text-rose-800">
            {totals.totalOff}
          </p>
        </div>
        <div className="rounded-xl border border-amber-200/80 bg-amber-50/70 px-3 py-2.5">
          <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-amber-700">
            <CalendarClock className="h-3.5 w-3.5" />
            <span>Belum Diisi</span>
          </div>
          <p className="mt-1 font-mono text-xl font-extrabold tabular-nums text-amber-900">
            {totals.totalUnscheduled}
          </p>
        </div>
      </div>

      {/* Shift breakdown pills */}
      {totals.totalIncharge > 0 && (
        <div className="mb-3 flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">
            Shift {dayWordCap}:
          </span>
          {SCHEDULE_SHIFT_CODES.map((def) => {
            const cnt = totals.shiftCounts[def.code] ?? 0;
            if (cnt === 0) return null;
            return (
              <span
                key={def.code}
                className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[11px] font-bold ${def.pillInactiveClasses}`}
              >
                <span>{def.label}</span>
                <span className="rounded bg-white/80 px-1 font-mono text-[10px] font-extrabold text-slate-900">
                  {cnt}
                </span>
              </span>
            );
          })}
        </div>
      )}

      {/* Body: Single Outlet vs All Outlets */}
      {isAllOutlets ? (
        <div className="overflow-x-auto rounded-xl border border-slate-200">
          <table className="w-full min-w-[620px] border-collapse text-left text-xs">
            <thead>
              <tr className="bg-[#EEF2FF] text-[10px] font-extrabold uppercase tracking-wider text-[#1E2A8A]">
                <th className="px-3 py-2.5">Outlet</th>
                <th className="px-3 py-2.5 text-center">Total Man Power</th>
                <th className="px-3 py-2.5 text-center">
                  Incharge {dayWordCap}
                </th>
                <th className="px-3 py-2.5 text-center">OFF / CUTI</th>
                <th className="px-3 py-2.5 text-center">Belum Diisi</th>
                <th className="px-3 py-2.5">Breakdown Shift</th>
                <th className="px-3 py-2.5 text-center">WA</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {summaries.map((s) => {
                const isExpanded = expandedOutlet === s.outlet;
                const outletCopyKey = `${keyPrefix}_OUTLET_${s.outlet}`;
                const activeShifts = SCHEDULE_SHIFT_CODES.filter(
                  (def) => (s.shiftCounts[def.code] ?? 0) > 0,
                );
                return (
                  <Fragment key={s.outlet}>
                    <tr
                      onClick={() =>
                        setExpandedOutlet((prev) =>
                          prev === s.outlet ? null : s.outlet,
                        )
                      }
                      className="cursor-pointer transition hover:bg-slate-50"
                    >
                      <td className="px-3 py-2.5 font-bold text-slate-900">
                        <div className="flex items-center gap-1.5">
                          {isExpanded ? (
                            <ChevronUp className="h-3.5 w-3.5 shrink-0 text-[#6C3BFF]" />
                          ) : (
                            <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                          )}
                          <span>{s.outlet}</span>
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-center font-mono font-bold tabular-nums text-slate-800">
                        {s.totalManPower}
                      </td>
                      <td className="px-3 py-2.5 text-center font-mono font-extrabold tabular-nums text-emerald-700">
                        {s.inchargeRows.length}
                      </td>
                      <td className="px-3 py-2.5 text-center font-mono font-bold tabular-nums text-rose-700">
                        {s.offRows.length}
                      </td>
                      <td className="px-3 py-2.5 text-center font-mono font-bold tabular-nums text-amber-700">
                        {s.unscheduledCount}
                      </td>
                      <td className="px-3 py-2.5">
                        {activeShifts.length > 0 ? (
                          <div className="flex flex-wrap gap-1">
                            {activeShifts.map((def) => (
                              <span
                                key={def.code}
                                className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-bold ${def.cellClasses}`}
                              >
                                <span>{def.code}</span>
                                <span className="font-mono">
                                  {s.shiftCounts[def.code]}
                                </span>
                              </span>
                            ))}
                          </div>
                        ) : (
                          <span className="text-[11px] font-medium text-slate-400">
                            Belum ada jadwal {dayWord}
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-center">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onCopyWa(outletCopyKey, dateInfo.iso, [s]);
                          }}
                          title={`Copy WA Schedule ${dayWordCap} ${s.outlet}`}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-1 text-[10px] font-bold text-emerald-700 transition hover:bg-emerald-100"
                        >
                          {copiedWaKey === outletCopyKey ? (
                            <>
                              <Check className="h-3 w-3" />
                              <span>Ok</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-3 w-3" />
                              <span>WA</span>
                            </>
                          )}
                        </button>
                      </td>
                    </tr>
                    {isExpanded && (
                      <tr className="bg-slate-50/90">
                        <td colSpan={7} className="px-4 py-3">
                          {s.inchargeRows.length === 0 &&
                          s.offRows.length === 0 ? (
                            <p className="text-xs font-medium text-slate-500">
                              Belum ada jadwal Man Power untuk {s.outlet} pada{' '}
                              {dateInfo.labelID}.
                            </p>
                          ) : (
                            <div className="space-y-2">
                              {s.inchargeRows.length > 0 && (
                                <div className="flex flex-wrap gap-1.5">
                                  {s.inchargeRows.map((row) => {
                                    const def = getScheduleCodeDef(row.code);
                                    return (
                                      <span
                                        key={row.key}
                                        className={`inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] ${
                                          def?.pillInactiveClasses ??
                                          'border-slate-200 bg-white text-slate-700'
                                        }`}
                                      >
                                        <span className="font-extrabold">
                                          {row.nama}
                                        </span>
                                        <span className="text-[10px] opacity-80">
                                          ({row.jabatan})
                                        </span>
                                        <span className="rounded bg-white/80 px-1 font-mono text-[10px] font-extrabold text-slate-900">
                                          {row.shiftLabel}
                                        </span>
                                      </span>
                                    );
                                  })}
                                </div>
                              )}
                              {s.offRows.length > 0 && (
                                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                                  <span className="text-[10px] font-bold uppercase tracking-wider text-rose-700">
                                    OFF / CUTI:
                                  </span>
                                  {s.offRows.map((row) => {
                                    const def = getScheduleCodeDef(row.code);
                                    return (
                                      <span
                                        key={row.key}
                                        className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-bold ${
                                          def?.pillInactiveClasses ??
                                          'border-rose-200 bg-rose-50 text-rose-700'
                                        }`}
                                      >
                                        <span>{row.nama}</span>
                                        <span className="font-mono opacity-80">
                                          {row.code}
                                        </span>
                                      </span>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                          )}
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-slate-200 bg-slate-50 text-xs font-extrabold text-slate-900">
                <td className="px-3 py-2.5">TOTAL SEMUA OUTLET</td>
                <td className="px-3 py-2.5 text-center font-mono tabular-nums">
                  {totals.totalManPower}
                </td>
                <td className="px-3 py-2.5 text-center font-mono tabular-nums text-emerald-700">
                  {totals.totalIncharge}
                </td>
                <td className="px-3 py-2.5 text-center font-mono tabular-nums text-rose-700">
                  {totals.totalOff}
                </td>
                <td className="px-3 py-2.5 text-center font-mono tabular-nums text-amber-700">
                  {totals.totalUnscheduled}
                </td>
                <td className="px-3 py-2.5 text-[11px] font-semibold text-slate-500">
                  Klik baris outlet untuk lihat daftar staff
                </td>
                <td className="px-3 py-2.5 text-center" />
              </tr>
            </tfoot>
          </table>
        </div>
      ) : singleOutletSummary &&
        (singleOutletSummary.inchargeRows.length > 0 ||
          singleOutletSummary.offRows.length > 0) ? (
        <div className="space-y-3">
          {singleOutletSummary.inchargeRows.length > 0 ? (
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full min-w-[480px] border-collapse text-left text-xs">
                <thead>
                  <tr className="bg-[#EEF2FF] text-[10px] font-extrabold uppercase tracking-wider text-[#1E2A8A]">
                    <th className="w-10 px-3 py-2 text-center">No</th>
                    <th className="px-3 py-2">Nama</th>
                    <th className="px-3 py-2">Role</th>
                    <th className="px-3 py-2">Jabatan</th>
                    <th className="px-3 py-2 text-center">Code Shift & Jam</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {singleOutletSummary.inchargeRows.map((row, idx) => {
                    const def = getScheduleCodeDef(row.code);
                    return (
                      <tr key={row.key} className="hover:bg-slate-50">
                        <td className="px-3 py-2 text-center font-mono text-[11px] font-semibold text-slate-500">
                          {idx + 1}
                        </td>
                        <td className="px-3 py-2 font-bold text-slate-900">
                          {row.nama}
                        </td>
                        <td className="px-3 py-2 text-slate-600">{row.role}</td>
                        <td className="px-3 py-2 text-slate-700">
                          {row.jabatan}
                        </td>
                        <td className="px-3 py-2 text-center">
                          <span
                            className={`inline-flex items-center rounded-lg border px-2 py-0.5 font-mono text-[11px] font-extrabold ${
                              def?.pillInactiveClasses ??
                              'border-slate-200 bg-slate-50 text-slate-800'
                            }`}
                          >
                            {row.shiftLabel}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-4 text-center text-xs font-medium text-slate-500">
              Belum ada staff yang dijadwalkan masuk (incharge) untuk {dayWord}.
            </div>
          )}

          {singleOutletSummary.offRows.length > 0 && (
            <div className="rounded-xl border border-rose-200/70 bg-rose-50/50 px-3 py-2.5">
              <p className="mb-1.5 text-[10px] font-extrabold uppercase tracking-wider text-rose-700">
                OFF / CUTI {dayWordCap} ({singleOutletSummary.offRows.length})
              </p>
              <div className="flex flex-wrap gap-1.5">
                {singleOutletSummary.offRows.map((row) => {
                  const def = getScheduleCodeDef(row.code);
                  return (
                    <span
                      key={row.key}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] font-bold ${
                        def?.pillInactiveClasses ??
                        'border-rose-200 bg-white text-rose-700'
                      }`}
                    >
                      <span>{row.nama}</span>
                      <span className="rounded bg-white/80 px-1 font-mono text-[10px] font-extrabold text-slate-800">
                        {row.code}
                      </span>
                    </span>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-6 text-center">
          <p className="text-xs font-bold text-slate-700">
            Belum ada jadwal Man Power untuk {dateInfo.labelID}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            Silakan isi jadwal shift (M85–M13, OFF, CUTI) di menu Man Power →
            Schedule.
          </p>
        </div>
      )}
    </section>
  );
}

export function DashboardManpowerAndCompetencySection({
  records = [],
  dateRange = null,
  selectedOutlet,
  todayISO,
  onOpenMenuReport,
}: DashboardManpowerAndCompetencySectionProps) {
  const [dataVersion, setDataVersion] = useState(0);
  const [copiedWaKey, setCopiedWaKey] = useState<string | null>(null);
  const effectiveToday = useMemo(
    () => resolveEffectiveTodayDate(new Date(), dateRange, todayISO),
    [dateRange, todayISO],
  );

  useEffect(() => {
    const bump = () => setDataVersion((v) => v + 1);
    window.addEventListener('manpower-updated', bump);
    window.addEventListener(MANPOWER_SCHEDULE_UPDATED_EVENT, bump);
    window.addEventListener(COMPETENCY_TEST_UPDATED_EVENT, bump);
    window.addEventListener(CLOUD_DATA_UPDATED_EVENT, bump);
    window.addEventListener('storage', bump);
    return () => {
      window.removeEventListener('manpower-updated', bump);
      window.removeEventListener(MANPOWER_SCHEDULE_UPDATED_EVENT, bump);
      window.removeEventListener(COMPETENCY_TEST_UPDATED_EVENT, bump);
      window.removeEventListener(CLOUD_DATA_UPDATED_EVENT, bump);
      window.removeEventListener('storage', bump);
    };
  }, []);

  const isAllOutlets = selectedOutlet === 'ALL';
  const outletLabel = isAllOutlets ? 'Semua Outlet' : selectedOutlet;
  const todayInfo = useMemo(() => getScheduleDateInfo(todayISO, 0), [todayISO]);
  const tomorrowInfo = useMemo(
    () => getScheduleDateInfo(todayISO, 1),
    [todayISO],
  );

  const handleCopyWa = (
    key: string,
    dateISO: string,
    summaries: OutletDaySummary[],
  ) => {
    const waText = buildWorkingScheduleWaText({
      dateISO,
      outletBlocks: summaries.map((s) => {
        const regularOffRows = s.offRows.filter(
          (r) => !isCasualPosition(r.role, r.jabatan),
        );
        const sickCount = regularOffRows.filter((r) =>
          isSickShiftCode(r.code),
        ).length;
        const izinCount = regularOffRows.filter((r) =>
          isIzinShiftCode(r.code),
        ).length;
        const alfaCount = regularOffRows.filter((r) =>
          isAlfaShiftCode(r.code),
        ).length;
        const resignCount = regularOffRows.filter((r) =>
          isResignShiftCode(r.code),
        ).length;
        const offCount =
          regularOffRows.length - sickCount - izinCount - alfaCount - resignCount;
        return {
          outlet: s.outlet,
          inchargeStaff: s.inchargeRows.map((r) => ({
            role: r.role,
            jabatan: r.jabatan,
            code: r.code,
          })),
          offCount,
          sickCount,
          izinCount,
          alfaCount,
          resignCount,
        };
      }),
    });
    copyPlainTextSyncOrAsync(waText);
    setCopiedWaKey(key);
    window.setTimeout(() => {
      setCopiedWaKey((prev) => (prev === key ? null : prev));
    }, 2000);
  };

  const hasDateRange = Boolean(dateRange?.start && dateRange?.end);
  const activeRangeLabel = hasDateRange
    ? formatDateRangeLabelID(dateRange!).replace(' to ', ' - ')
    : '';

  const competencyItems = useMemo(() => {
    void dataVersion;
    const raw = isAllOutlets
      ? loadCompetencyTestItemsForOutlets([...OUTLETS])
      : loadCompetencyTestItems(selectedOutlet);
    return hasDateRange
      ? raw.filter((it) => matchesReportDateRange(it.tanggal, dateRange))
      : raw;
  }, [dataVersion, isAllOutlets, selectedOutlet, hasDateRange, dateRange]);

  const competencyRanking = useMemo(
    () => buildCompetencyStaffSummary(competencyItems),
    [competencyItems],
  );

  const categoryStats = useMemo(() => {
    return COMPETENCY_TEST_TYPES.map((testType) => {
      const subset = competencyItems.filter((it) => it.testType === testType);
      const count = subset.length;
      const avg =
        count > 0
          ? subset.reduce((sum, it) => sum + it.score, 0) / count
          : null;
      return { testType, count, avg };
    });
  }, [competencyItems]);

  const overallCompetencyAvg = useMemo(() => {
    if (competencyItems.length === 0) return null;
    return (
      competencyItems.reduce((sum, it) => sum + it.score, 0) /
      competencyItems.length
    );
  }, [competencyItems]);

  return (
    <div className="space-y-4">
      {/* SECTION 1A: MAN POWER INCHARGE TODAY */}
      <DashboardManpowerDayCard
        variant="today"
        dateInfo={todayInfo}
        selectedOutlet={selectedOutlet}
        records={records}
        effectiveToday={effectiveToday}
        dateRange={dateRange}
        dataVersion={dataVersion}
        copiedWaKey={copiedWaKey}
        onCopyWa={handleCopyWa}
        onOpenSchedule={() => onOpenMenuReport('manPower')}
      />

      {/* SECTION 1B: MAN POWER INCHARGE TOMORROW */}
      <DashboardManpowerDayCard
        variant="tomorrow"
        dateInfo={tomorrowInfo}
        selectedOutlet={selectedOutlet}
        records={records}
        effectiveToday={effectiveToday}
        dateRange={dateRange}
        dataVersion={dataVersion}
        copiedWaKey={copiedWaKey}
        onCopyWa={handleCopyWa}
        onOpenSchedule={() => onOpenMenuReport('manPower')}
      />

      {/* SECTION 2: HASIL UJI COMPETENCY & RANKING */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs sm:p-5">
        <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
          <div className="flex items-start gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F5F2FF] text-[#6C3BFF]">
              <Trophy className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-extrabold uppercase tracking-wide text-slate-900 sm:text-base">
                Hasil Uji Competency & Ranking
              </h2>
              <p className="text-xs font-medium text-slate-500">
                {outletLabel}
                {hasDateRange ? ` • ${activeRangeLabel}` : ''} •{' '}
                {competencyRanking.length} staff diuji •{' '}
                {competencyItems.length} total uji
                {overallCompetencyAvg !== null
                  ? ` • Rata-rata ${formatCompetencyScore(overallCompetencyAvg)}`
                  : ''}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <ReportExportButtons
              menuId="competencyTest"
              records={records}
              outletFilter={selectedOutlet}
              effectiveToday={effectiveToday}
              period="bulanan"
              dateRange={dateRange}
              compact
            />
            <button
              type="button"
              onClick={() => onOpenMenuReport('competencyTest')}
              title="Buka Laporan Competency Test"
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#6C3BFF]/25 bg-[#F5F2FF] px-3 py-1.5 text-xs font-bold text-[#6C3BFF] transition hover:bg-[#EDE9FE]"
            >
              <Eye className="h-3.5 w-3.5" />
              <span>Laporan</span>
            </button>
          </div>
        </div>

        {/* 3-Category Mini KPI Strip */}
        <div className="mb-4 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          {categoryStats.map((stat) => {
            const accent = getCategoryAccent(stat.testType);
            return (
              <div
                key={stat.testType}
                className={`rounded-xl border px-3 py-2.5 ${accent.card}`}
              >
                <p
                  className={`text-[10px] font-extrabold uppercase tracking-wider ${accent.label}`}
                >
                  {stat.testType}
                </p>
                <div className="mt-1 flex items-baseline justify-between gap-2">
                  <span
                    className={`font-mono text-xl font-extrabold tabular-nums ${accent.value}`}
                  >
                    {stat.avg !== null ? formatCompetencyScore(stat.avg) : '-'}
                  </span>
                  <span className="text-[11px] font-semibold text-slate-500">
                    {stat.count} uji
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Ranking Table */}
        {competencyRanking.length > 0 ? (
          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full min-w-[700px] border-collapse text-left text-xs">
              <thead>
                <tr className="bg-[#EEF2FF] text-[10px] font-extrabold uppercase tracking-wider text-[#1E2A8A]">
                  <th className="w-14 px-3 py-2.5 text-center">Rank</th>
                  {isAllOutlets && <th className="px-3 py-2.5">Outlet</th>}
                  <th className="px-3 py-2.5">Nama Staff & Jabatan</th>
                  {COMPETENCY_TEST_TYPES.map((t) => (
                    <th key={t} className="px-3 py-2.5 text-center">
                      {getCompetencyTestTypeShortLabel(t)}
                    </th>
                  ))}
                  <th className="px-3 py-2.5 text-center">Total Uji</th>
                  <th className="px-3 py-2.5 text-center">Rata-Rata</th>
                  <th className="px-3 py-2.5 text-center">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {competencyRanking.map((row, idx) => {
                  const rank = idx + 1;
                  return (
                    <tr
                      key={row.key}
                      className={
                        rank === 1
                          ? 'bg-amber-50/40 hover:bg-amber-50/70'
                          : 'hover:bg-slate-50'
                      }
                    >
                      <td className="px-3 py-2.5 text-center">
                        {rank === 1 ? (
                          <span className="inline-flex items-center gap-0.5 rounded-lg border border-amber-300 bg-amber-100 px-1.5 py-0.5 font-mono text-[11px] font-extrabold text-amber-900">
                            <Trophy className="h-3 w-3 text-amber-600" />
                            <span>#1</span>
                          </span>
                        ) : rank === 2 ? (
                          <span className="inline-flex items-center gap-0.5 rounded-lg border border-slate-300 bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-extrabold text-slate-700">
                            <Medal className="h-3 w-3 text-slate-500" />
                            <span>#2</span>
                          </span>
                        ) : rank === 3 ? (
                          <span className="inline-flex items-center gap-0.5 rounded-lg border border-orange-300 bg-orange-100 px-1.5 py-0.5 font-mono text-[11px] font-extrabold text-orange-800">
                            <Award className="h-3 w-3 text-orange-600" />
                            <span>#3</span>
                          </span>
                        ) : (
                          <span className="font-mono text-[11px] font-bold text-slate-500">
                            #{rank}
                          </span>
                        )}
                      </td>
                      {isAllOutlets && (
                        <td className="px-3 py-2.5 font-semibold text-slate-700">
                          {row.outlet}
                        </td>
                      )}
                      <td className="px-3 py-2.5">
                        <p className="font-bold text-slate-900">
                          {row.staffName}
                        </p>
                        <p className="text-[10px] font-medium text-slate-500">
                          {row.staffRole || '-'}
                          {row.lastDate
                            ? ` • Uji terakhir ${formatCompetencyDateID(row.lastDate)}`
                            : ''}
                        </p>
                      </td>
                      <td className="px-3 py-2.5 text-center font-mono tabular-nums">
                        {row.sosAvg !== null ? (
                          <div>
                            <span className="font-bold text-emerald-800">
                              {formatCompetencyScore(row.sosAvg)}
                            </span>
                            <span className="ml-1 text-[10px] text-slate-400">
                              ({row.sosCount})
                            </span>
                          </div>
                        ) : (
                          <span className="text-slate-300">-</span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-center font-mono tabular-nums">
                        {row.npdAvg !== null ? (
                          <div>
                            <span className="font-bold text-[#6C3BFF]">
                              {formatCompetencyScore(row.npdAvg)}
                            </span>
                            <span className="ml-1 text-[10px] text-slate-400">
                              ({row.npdCount})
                            </span>
                          </div>
                        ) : (
                          <span className="text-slate-300">-</span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-center font-mono tabular-nums">
                        {row.pkAvg !== null ? (
                          <div>
                            <span className="font-bold text-[#1E2A8A]">
                              {formatCompetencyScore(row.pkAvg)}
                            </span>
                            <span className="ml-1 text-[10px] text-slate-400">
                              ({row.pkCount})
                            </span>
                          </div>
                        ) : (
                          <span className="text-slate-300">-</span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-center font-mono font-bold tabular-nums text-slate-700">
                        {row.totalTests}
                      </td>
                      <td className="px-3 py-2.5 text-center font-mono text-sm font-extrabold tabular-nums text-slate-900">
                        {formatCompetencyScore(row.avgScore)}
                      </td>
                      <td className="px-3 py-2.5 text-center">
                        <span
                          className={`inline-flex items-center rounded-lg border px-2 py-0.5 text-[10px] font-extrabold ${getCompetencyStatusBadgeClasses(row.status)}`}
                        >
                          {row.status}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-6 text-center">
            <p className="text-xs font-bold text-slate-700">
              Belum ada data hasil uji Competency Test untuk {outletLabel}
            </p>
            <p className="mt-1 text-[11px] text-slate-500">
              Mulai input penilaian SOS, NPD Menu Description, atau Product
              Knowledge di menu Competency Test.
            </p>
          </div>
        )}
      </section>
    </div>
  );
}
