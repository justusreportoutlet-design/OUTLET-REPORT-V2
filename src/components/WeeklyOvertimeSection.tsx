import { Fragment, useEffect, useMemo, useState } from 'react';
import {
  CalendarDays,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Coins,
  Pencil,
} from 'lucide-react';
import {
  getManpowerRegularVsCasualCounts,
  loadManpowerData,
} from './ManpowerTableSection';
import {
  MONTH_NAMES_ID,
  computeAnalytics,
  getActiveSessionUser,
  loadAllSubmissions,
  parseNumericInput,
} from '../utils/analytics';
import {
  CLOUD_DATA_UPDATED_EVENT,
  syncLocalObjectStoreToCloud,
} from '../utils/cloudSync';
import {
  MANPOWER_SCHEDULE_UPDATED_EVENT,
  countScheduleAbsenceInRange,
  isAlfaShiftCode,
  isIzinShiftCode,
  isResignShiftCode,
  isSickShiftCode,
  listScheduleNonOffAbsencesInRange,
} from '../utils/manpowerSchedule';

export interface OvertimeWeekEntry {
  label: string;
  range: string;
  service: number;
  bar: number;
  kitchen: number;
  budget: number;
  note: string;
  sakit?: number;
  izin?: number;
  alfa?: number;
  resign?: number;
  updatedByName?: string;
  updatedByRole?: string;
}

export interface CrewAbsenceCounts {
  sakit: number;
  izin: number;
  alfa: number;
  resign: number;
}

export interface CasualExpenseEntry {
  date: string;
  outlet: string;
  note: string;
  nominal: number;
  source: 'form' | 'manual';
}

export interface CasualExpenseSummary {
  totalNominal: number;
  count: number;
  notes: string[];
  entries: CasualExpenseEntry[];
}

export interface OvertimeMonthRecord {
  rate?: number;
  weeks: OvertimeWeekEntry[];
  updatedByName?: string;
  updatedByRole?: string;
}

export interface OvertimePayload {
  rate: number;
  weeks: OvertimeWeekEntry[];
  /** Per-month overtime records keyed by cut-off END month 'YYYY-MM' (e.g. '2026-12' = 26 Nov - 25 Des 2026) */
  byMonth?: Record<string, OvertimeMonthRecord>;
  updatedByName?: string;
  updatedByRole?: string;
}

declare global {
  interface Window {
    _overtime?: OvertimePayload;
  }
}

const SHORT_MONTHS_ID = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

/** Returns 'YYYY-MM' of the cut-off END month (if day >= 26, next month; else current month). */
export function getOvertimePeriodKey(refDate: Date = new Date()): string {
  const day = refDate.getDate();
  const endMonthDate =
    day >= 26
      ? new Date(refDate.getFullYear(), refDate.getMonth() + 1, 1)
      : new Date(refDate.getFullYear(), refDate.getMonth(), 1);
  return `${endMonthDate.getFullYear()}-${String(endMonthDate.getMonth() + 1).padStart(2, '0')}`;
}

export function buildDateFromPeriodKey(periodKey: string): Date {
  const m = /^(\d{4})-(\d{2})$/.exec(periodKey);
  if (!m) return new Date();
  const yr = Number(m[1]);
  const moIdx = Number(m[2]) - 1;
  // Day 15 unambiguously falls inside the cut-off period ending in `periodKey` (26 prev - 25 curr)
  return new Date(yr, moIdx, 15);
}

export function shiftOvertimePeriodKey(periodKey: string, deltaMonths: number): string {
  const dt = buildDateFromPeriodKey(periodKey);
  const shifted = new Date(dt.getFullYear(), dt.getMonth() + deltaMonths, 15);
  return `${shifted.getFullYear()}-${String(shifted.getMonth() + 1).padStart(2, '0')}`;
}

export function formatOvertimePeriodMonthLabel(periodKey: string): string {
  const dt = buildDateFromPeriodKey(periodKey);
  return `${MONTH_NAMES_ID[dt.getMonth()] ?? ''} ${dt.getFullYear()}`;
}

function buildCutOffRanges(now: Date = new Date()): Array<{ label: string; range: string }> {
  const day = now.getDate();
  const baseYear = now.getFullYear();
  const baseMonth = now.getMonth();

  const endMonthDate =
    day >= 26
      ? new Date(baseYear, baseMonth + 1, 1)
      : new Date(baseYear, baseMonth, 1);
  const startMonthDate = new Date(
    endMonthDate.getFullYear(),
    endMonthDate.getMonth() - 1,
    1,
  );

  const prevMo = SHORT_MONTHS_ID[startMonthDate.getMonth()];
  const currMo = SHORT_MONTHS_ID[endMonthDate.getMonth()];

  return [
    { label: 'Week 1', range: `26 ${prevMo} - 1 ${currMo}` },
    { label: 'Week 2', range: `2 - 8 ${currMo}` },
    { label: 'Week 3', range: `9 - 15 ${currMo}` },
    { label: 'Week 4', range: `16 - 25 ${currMo}` },
  ];
}

export function getOvertimeCutOffPeriod(now: Date = new Date()): {
  startISO: string;
  endISO: string;
  label: string;
  shortLabel: string;
  periodKey: string;
} {
  const day = now.getDate();
  const baseYear = now.getFullYear();
  const baseMonth = now.getMonth();

  const endMonthDate =
    day >= 26
      ? new Date(baseYear, baseMonth + 1, 1)
      : new Date(baseYear, baseMonth, 1);
  const startMonthDate = new Date(
    endMonthDate.getFullYear(),
    endMonthDate.getMonth() - 1,
    1,
  );

  const sYr = startMonthDate.getFullYear();
  const sMo = startMonthDate.getMonth();
  const eYr = endMonthDate.getFullYear();
  const eMo = endMonthDate.getMonth();

  const startISO = `${sYr}-${String(sMo + 1).padStart(2, '0')}-26`;
  const endISO = `${eYr}-${String(eMo + 1).padStart(2, '0')}-25`;
  const sShort = SHORT_MONTHS_ID[sMo];
  const eShort = SHORT_MONTHS_ID[eMo];

  return {
    startISO,
    endISO,
    label: `26 ${sShort} ${sYr} - 25 ${eShort} ${eYr}`,
    shortLabel: `26 ${sShort} - 25 ${eShort} ${eYr}`,
    periodKey: `${eYr}-${String(eMo + 1).padStart(2, '0')}`,
  };
}

export function getOvertimeWeekDateRanges(
  refDate: Date = new Date(),
): Array<{ label: string; range: string; startISO: string; endISO: string }> {
  const day = refDate.getDate();
  const baseYear = refDate.getFullYear();
  const baseMonth = refDate.getMonth();

  const endMonthDate =
    day >= 26
      ? new Date(baseYear, baseMonth + 1, 1)
      : new Date(baseYear, baseMonth, 1);
  const startMonthDate = new Date(
    endMonthDate.getFullYear(),
    endMonthDate.getMonth() - 1,
    1,
  );

  const sYr = startMonthDate.getFullYear();
  const sMo = startMonthDate.getMonth();
  const eYr = endMonthDate.getFullYear();
  const eMo = endMonthDate.getMonth();
  const sPrefix = `${sYr}-${String(sMo + 1).padStart(2, '0')}`;
  const ePrefix = `${eYr}-${String(eMo + 1).padStart(2, '0')}`;
  const prevMo = SHORT_MONTHS_ID[sMo];
  const currMo = SHORT_MONTHS_ID[eMo];

  return [
    {
      label: 'Week 1',
      range: `26 ${prevMo} - 1 ${currMo}`,
      startISO: `${sPrefix}-26`,
      endISO: `${ePrefix}-01`,
    },
    {
      label: 'Week 2',
      range: `2 - 8 ${currMo}`,
      startISO: `${ePrefix}-02`,
      endISO: `${ePrefix}-08`,
    },
    {
      label: 'Week 3',
      range: `9 - 15 ${currMo}`,
      startISO: `${ePrefix}-09`,
      endISO: `${ePrefix}-15`,
    },
    {
      label: 'Week 4',
      range: `16 - 25 ${currMo}`,
      startISO: `${ePrefix}-16`,
      endISO: `${ePrefix}-25`,
    },
  ];
}

function matchesOutletFilter(rowOutlet: string | undefined, outletFilter?: string): boolean {
  const target = (outletFilter ?? '').trim().toLowerCase();
  if (!target || target === 'all') return true;
  return (rowOutlet ?? '').trim().toLowerCase() === target;
}

export function loadCasualExpensesInRange(
  outletFilter: string | undefined,
  startISO: string,
  endISO: string,
): CasualExpenseSummary {
  const entries: CasualExpenseEntry[] = [];
  try {
    const subs = loadAllSubmissions();
    for (const r of subs) {
      if (r.menu !== 'pettyCash') continue;
      if (!r.date || r.date < startISO || r.date > endISO) continue;
      if (!matchesOutletFilter(r.outlet, outletFilter)) continue;
      const cat = (r.vals?.[0] ?? '').trim().toLowerCase();
      if (!cat.includes('casual')) continue;
      const nominal = parseNumericInput(r.vals?.[2]);
      const note = (r.vals?.[1] ?? '').trim() || 'Casual Expense';
      entries.push({
        date: r.date,
        outlet: r.outlet || '',
        note,
        nominal,
        source: 'form',
      });
    }
  } catch {
    // Ignore storage read errors
  }

  try {
    const raw = localStorage.getItem('data_pettyCash');
    const parsed = raw ? JSON.parse(raw) : [];
    if (Array.isArray(parsed)) {
      for (const item of parsed) {
        if (!item || typeof item !== 'object') continue;
        const d = String(item.date ?? '');
        if (!d || d < startISO || d > endISO) continue;
        if (!matchesOutletFilter(item.outlet, outletFilter)) continue;
        const nominal = Number(item.casual ?? 0);
        if (!Number.isFinite(nominal) || nominal <= 0) continue;
        entries.push({
          date: d,
          outlet: String(item.outlet ?? ''),
          note: 'Casual (Input Tabel Patty Cash)',
          nominal,
          source: 'manual',
        });
      }
    }
  } catch {
    // Ignore storage read errors
  }

  entries.sort((a, b) => a.date.localeCompare(b.date));
  const totalNominal = entries.reduce((s, e) => s + e.nominal, 0);
  const seen = new Set<string>();
  const notes: string[] = [];
  for (const e of entries) {
    const label = e.note.trim();
    if (!label) continue;
    const key = label.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      notes.push(label);
    }
  }
  return {
    totalNominal,
    count: entries.length,
    notes,
    entries,
  };
}

export function loadCrewAbsenceInRange(
  outletFilter: string | undefined,
  startISO: string,
  endISO: string,
): CrewAbsenceCounts {
  const fromSchedule = countScheduleAbsenceInRange(outletFilter, startISO, endISO);
  let legacyResign = 0;
  try {
    const subs = loadAllSubmissions();
    for (const r of subs) {
      if (r.menu !== 'manPower') continue;
      if (!r.date || r.date < startISO || r.date > endISO) continue;
      if (!matchesOutletFilter(r.outlet, outletFilter)) continue;
      const status = (r.vals?.[2] ?? '').trim().toLowerCase();
      if (status.includes('resign')) legacyResign += 1;
    }
  } catch {
    // Ignore storage read errors
  }
  return {
    sakit: fromSchedule.sakit,
    izin: fromSchedule.izin,
    alfa: fromSchedule.alfa,
    resign: fromSchedule.resign + legacyResign,
  };
}

export function resolveWeekAbsence(
  week: OvertimeWeekEntry,
  auto: CrewAbsenceCounts,
): CrewAbsenceCounts {
  return {
    // Sakit, Izin, and Alfa always come strictly from Schedule
    sakit: auto.sakit,
    izin: auto.izin,
    alfa: auto.alfa,
    resign: typeof week.resign === 'number' ? week.resign : auto.resign,
  };
}

export interface EnrichedAbsenceDetail {
  date: string;
  outlet: string;
  staffName: string;
  position: string;
  code: string;
  statusLabel: string;
  reason?: string;
}

const WEEKDAY_ID = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

function formatAbsenceDateLabelID(isoDate: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (!m) return isoDate;
  const yr = Number(m[1]);
  const moIdx = Number(m[2]) - 1;
  const day = Number(m[3]);
  const dt = new Date(yr, moIdx, day);
  const wd = WEEKDAY_ID[dt.getDay()] ?? '';
  const moShort = SHORT_MONTHS_ID[moIdx] ?? '';
  return `${String(day).padStart(2, '0')} ${moShort} ${yr}${wd ? ` (${wd})` : ''}`;
}

/**
 * Loads enriched non-OFF absent staff records (Sakit, Izin, Alfa, Cuti from Schedule +
 * Resign from Man Power entries) across [startISO, endISO].
 */
export function loadNonOffAbsenceDetailsInRange(
  outletFilter: string | undefined,
  startISO: string,
  endISO: string,
): EnrichedAbsenceDetail[] {
  const rawList = listScheduleNonOffAbsencesInRange(outletFilter, startISO, endISO);
  const metaByOutlet = new Map<string, Map<string, { name: string; position: string }>>();

  const getOutletMeta = (out: string) => {
    const key = out.trim();
    const cached = metaByOutlet.get(key);
    if (cached) return cached;
    const map = new Map<string, { name: string; position: string }>();
    try {
      const mp = loadManpowerData(key);
      for (const dept of mp.departments ?? []) {
        for (const s of dept.staff ?? []) {
          const name = (s[0] ?? '').trim();
          const position = (s[1] ?? '').trim() || dept.name.trim() || '-';
          if (!name) continue;
          map.set(name.toLowerCase(), { name, position });
        }
      }
    } catch {
      // Ignore storage errors
    }
    metaByOutlet.set(key, map);
    return map;
  };

  const results: EnrichedAbsenceDetail[] = rawList.map((item) => {
    const meta = getOutletMeta(item.outlet).get(item.staffKey);
    return {
      date: item.date,
      outlet: item.outlet,
      staffName: meta?.name || item.staffName,
      position: meta?.position || '-',
      code: item.code,
      statusLabel: item.statusLabel,
      ...(item.reason ? { reason: item.reason } : {}),
    };
  });

  // Also include Resign records from Man Power form submissions in the same range
  try {
    const subs = loadAllSubmissions();
    for (const r of subs) {
      if (r.menu !== 'manPower') continue;
      if (!r.date || r.date < startISO || r.date > endISO) continue;
      if (!matchesOutletFilter(r.outlet, outletFilter)) continue;
      const status = (r.vals?.[2] ?? '').trim().toLowerCase();
      if (!status.includes('resign')) continue;
      results.push({
        date: r.date,
        outlet: r.outlet || '',
        staffName: (r.vals?.[0] ?? '').trim() || 'Staff',
        position: (r.vals?.[1] ?? '').trim() || '-',
        code: 'RESIGN',
        statusLabel: 'Resign',
      });
    }
  } catch {
    // Ignore storage read errors
  }

  results.sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      a.outlet.localeCompare(b.outlet) ||
      a.staffName.localeCompare(b.staffName),
  );
  return results;
}

function getAbsenceBadgeClasses(code: string): string {
  const c = code.trim().toUpperCase();
  if (isSickShiftCode(c)) return 'border-fuchsia-200 bg-fuchsia-50 text-fuchsia-800';
  if (isIzinShiftCode(c)) return 'border-yellow-200 bg-yellow-50 text-yellow-800';
  if (isAlfaShiftCode(c)) return 'border-red-200 bg-red-50 text-red-700';
  if (isResignShiftCode(c)) return 'border-purple-200 bg-purple-50 text-purple-800';
  return 'border-slate-300 bg-slate-100 text-slate-700';
}

export function AbsenceDateRecapPanel({
  items,
  periodLabel,
  showOutlet = false,
}: {
  items: EnrichedAbsenceDetail[];
  periodLabel: string;
  showOutlet?: boolean;
}) {
  if (items.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-left text-[11px] font-medium text-slate-500">
        Tidak ada staff tidak hadir (selain OFF) pada periode{' '}
        <span className="font-bold text-slate-700">{periodLabel}</span>.
      </div>
    );
  }

  let sakit = 0;
  let izin = 0;
  let alfa = 0;
  let cuti = 0;
  let resign = 0;
  const grouped = new Map<string, EnrichedAbsenceDetail[]>();

  for (const item of items) {
    const c = item.code.toUpperCase();
    if (isSickShiftCode(c)) sakit += 1;
    else if (isIzinShiftCode(c)) izin += 1;
    else if (isAlfaShiftCode(c)) alfa += 1;
    else if (isResignShiftCode(c)) resign += 1;
    else cuti += 1;

    const list = grouped.get(item.date) ?? [];
    list.push(item);
    grouped.set(item.date, list);
  }

  const dates = Array.from(grouped.keys()).sort((a, b) => a.localeCompare(b));

  return (
    <div className="rounded-xl border border-indigo-200/80 bg-white p-3 text-left text-slate-900 shadow-2xs">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div className="text-[11px] font-extrabold tracking-wide text-[#1E2A8A] uppercase">
          Rekap Staff Tidak Hadir (Selain OFF) — {periodLabel}
        </div>
        <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold">
          <span className="rounded-md bg-indigo-50 px-2 py-0.5 text-[#1E2A8A]">
            Total: {items.length}
          </span>
          {sakit > 0 && (
            <span className="rounded-md border border-fuchsia-200 bg-fuchsia-50 px-2 py-0.5 text-fuchsia-800">
              Sakit: {sakit}
            </span>
          )}
          {izin > 0 && (
            <span className="rounded-md border border-yellow-200 bg-yellow-50 px-2 py-0.5 text-yellow-800">
              Izin: {izin}
            </span>
          )}
          {alfa > 0 && (
            <span className="rounded-md border border-red-200 bg-red-50 px-2 py-0.5 text-red-700">
              Alfa: {alfa}
            </span>
          )}
          {cuti > 0 && (
            <span className="rounded-md border border-slate-300 bg-slate-100 px-2 py-0.5 text-slate-700">
              Cuti: {cuti}
            </span>
          )}
          {resign > 0 && (
            <span className="rounded-md border border-purple-200 bg-purple-50 px-2 py-0.5 text-purple-800">
              Resign: {resign}
            </span>
          )}
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[420px] border-collapse text-[11px]">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-[10px] font-bold tracking-wider text-slate-600 uppercase">
              <th className="px-2.5 py-1.5 text-left">Tanggal</th>
              <th className="px-2.5 py-1.5 text-left">Nama Staff</th>
              {showOutlet && <th className="px-2.5 py-1.5 text-left">Outlet</th>}
              <th className="px-2.5 py-1.5 text-left">Posisi</th>
              <th className="px-2.5 py-1.5 text-center">Status</th>
            </tr>
          </thead>
          <tbody>
            {dates.map((dt) => {
              const dayItems = grouped.get(dt) ?? [];
              return dayItems.map((entry, idx) => (
                <tr
                  key={`${dt}-${entry.outlet}-${entry.staffName}-${entry.code}-${idx}`}
                  className="border-b border-slate-100 last:border-b-0"
                >
                  <td className="px-2.5 py-1.5 font-mono font-bold text-[#1E2A8A] whitespace-nowrap">
                    {idx === 0 ? formatAbsenceDateLabelID(dt) : ''}
                  </td>
                  <td className="px-2.5 py-1.5 font-semibold text-slate-900">
                    {entry.staffName}
                  </td>
                  {showOutlet && (
                    <td className="px-2.5 py-1.5 text-slate-600 whitespace-nowrap">
                      {entry.outlet || '-'}
                    </td>
                  )}
                  <td className="px-2.5 py-1.5 text-slate-600">
                    <div>{entry.position}</div>
                    {entry.reason && (
                      <div className="text-[10px] font-medium text-purple-700">
                        Alasan: {entry.reason}
                      </div>
                    )}
                  </td>
                  <td className="px-2.5 py-1.5 text-center whitespace-nowrap">
                    <span
                      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-extrabold ${getAbsenceBadgeClasses(entry.code)}`}
                    >
                      {entry.statusLabel}
                      {!isResignShiftCode(entry.code) && entry.code !== 'CUTI'
                        ? ` (${entry.code})`
                        : ''}
                    </span>
                  </td>
                </tr>
              ));
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function getOvertimeStorageKey(outlet?: string): string {
  const normalized = outlet?.trim();
  if (normalized) return `overtime_${normalized}`;
  try {
    const savedOutlet = localStorage.getItem('inputOutlet')?.trim();
    return `overtime_${savedOutlet || 'default'}`;
  } catch {
    return 'overtime_default';
  }
}

function createDefaultWeeks(now: Date = new Date()): OvertimeWeekEntry[] {
  return buildCutOffRanges(now).map((r) => ({
    label: r.label,
    range: r.range,
    service: 0,
    bar: 0,
    kitchen: 0,
    budget: 0,
    note: '',
  }));
}

function createDefaultOvertime(now: Date = new Date()): OvertimePayload {
  return {
    rate: 0,
    weeks: createDefaultWeeks(now),
  };
}

function readRawOvertimePayload(outlet?: string): Partial<OvertimePayload> | null {
  try {
    const raw = localStorage.getItem(getOvertimeStorageKey(outlet));
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<OvertimePayload>;
      if (parsed && typeof parsed === 'object') return parsed;
    }
  } catch {
    // Ignore storage read errors
  }
  return null;
}

function normalizeWeeksFromSource(
  sourceWeeks: OvertimeWeekEntry[] | undefined,
  defaultRanges: Array<{ label: string; range: string }>,
): OvertimeWeekEntry[] {
  return defaultRanges.map((def, idx) => {
    const w = sourceWeeks?.[idx];
    return {
      label: w?.label || def.label,
      range: def.range,
      service: Number(w?.service) || 0,
      bar: Number(w?.bar) || 0,
      kitchen: Number(w?.kitchen) || 0,
      budget: Number(w?.budget) || 0,
      note: w?.note ?? '',
      ...(typeof w?.sakit === 'number' && Number.isFinite(w.sakit)
        ? { sakit: Math.max(0, Math.round(w.sakit)) }
        : {}),
      ...(typeof w?.izin === 'number' && Number.isFinite(w.izin)
        ? { izin: Math.max(0, Math.round(w.izin)) }
        : {}),
      ...(typeof w?.alfa === 'number' && Number.isFinite(w.alfa)
        ? { alfa: Math.max(0, Math.round(w.alfa)) }
        : {}),
      ...(typeof w?.resign === 'number' && Number.isFinite(w.resign)
        ? { resign: Math.max(0, Math.round(w.resign)) }
        : {}),
      updatedByName: w?.updatedByName,
      updatedByRole: w?.updatedByRole,
    };
  });
}

function extractMonthOvertime(
  parsed: Partial<OvertimePayload> | null,
  refDate: Date,
): OvertimePayload {
  const defaultRanges = buildCutOffRanges(refDate);
  const requestedKey = getOvertimePeriodKey(refDate);
  const currentKey = getOvertimePeriodKey(new Date());

  if (!parsed) {
    return createDefaultOvertime(refDate);
  }

  const byMonth =
    parsed.byMonth && typeof parsed.byMonth === 'object' ? parsed.byMonth : undefined;
  const monthRec = byMonth?.[requestedKey];

  if (monthRec && Array.isArray(monthRec.weeks)) {
    return {
      rate:
        monthRec.rate !== undefined && monthRec.rate !== null
          ? Number(monthRec.rate) || 0
          : Number(parsed.rate) || 0,
      weeks: normalizeWeeksFromSource(monthRec.weeks, defaultRanges),
      byMonth,
      updatedByName: monthRec.updatedByName ?? parsed.updatedByName,
      updatedByRole: monthRec.updatedByRole ?? parsed.updatedByRole,
    };
  }

  // Backward compat: legacy root `weeks` belongs to the current active cut-off period
  if (requestedKey === currentKey && Array.isArray(parsed.weeks)) {
    return {
      rate: Number(parsed.rate) || 0,
      weeks: normalizeWeeksFromSource(parsed.weeks, defaultRanges),
      byMonth,
      updatedByName: parsed.updatedByName,
      updatedByRole: parsed.updatedByRole,
    };
  }

  // For other months with no saved entries yet, keep default rate so user doesn't re-type it
  return {
    rate: Number(parsed.rate) || 0,
    weeks: defaultRanges.map((r) => ({
      label: r.label,
      range: r.range,
      service: 0,
      bar: 0,
      kitchen: 0,
      budget: 0,
      note: '',
    })),
    byMonth,
  };
}

function loadOvertimeData(outlet?: string, now: Date = new Date()): OvertimePayload {
  const parsed = readRawOvertimePayload(outlet);
  if (parsed) {
    const normalized = extractMonthOvertime(parsed, now);
    if (
      typeof window !== 'undefined' &&
      getOvertimePeriodKey(now) === getOvertimePeriodKey(new Date())
    ) {
      window._overtime = normalized;
    }
    return normalized;
  }

  if (
    typeof window !== 'undefined' &&
    window._overtime?.weeks?.length &&
    getOvertimePeriodKey(now) === getOvertimePeriodKey(new Date())
  ) {
    return extractMonthOvertime(window._overtime, now);
  }

  return createDefaultOvertime(now);
}

export function loadOvertimeSummary(
  outlet?: string,
  now: Date = new Date(),
): OvertimePayload {
  return loadOvertimeData(outlet, now);
}

/**
 * Strict per-outlet reader without falling back to `window._overtime`
 * so multi-outlet dashboard aggregation never double-counts an outlet.
 */
export function loadOvertimeSummaryStrict(
  outlet: string,
  now: Date = new Date(),
): OvertimePayload {
  const normalized = outlet.trim();
  if (!normalized) return createDefaultOvertime(now);
  try {
    const raw = localStorage.getItem(`overtime_${normalized}`);
    if (!raw) return createDefaultOvertime(now);
    const parsed = JSON.parse(raw) as Partial<OvertimePayload>;
    if (!parsed || typeof parsed !== 'object') {
      return createDefaultOvertime(now);
    }
    return extractMonthOvertime(parsed, now);
  } catch {
    return createDefaultOvertime(now);
  }
}

function persistOvertimeMonthData(
  monthData: OvertimePayload,
  outlet: string | undefined,
  periodKey: string,
): void {
  const currentKey = getOvertimePeriodKey(new Date());
  const existingRaw = readRawOvertimePayload(outlet);
  const prevByMonth: Record<string, OvertimeMonthRecord> =
    existingRaw?.byMonth && typeof existingRaw.byMonth === 'object'
      ? { ...existingRaw.byMonth }
      : {};

  // Preserve legacy root data into currentKey if migrating for the first time
  if (!prevByMonth[currentKey] && Array.isArray(existingRaw?.weeks)) {
    prevByMonth[currentKey] = {
      rate: Number(existingRaw?.rate) || 0,
      weeks: existingRaw.weeks,
      ...(existingRaw?.updatedByName ? { updatedByName: existingRaw.updatedByName } : {}),
      ...(existingRaw?.updatedByRole ? { updatedByRole: existingRaw.updatedByRole } : {}),
    };
  }

  prevByMonth[periodKey] = {
    rate: monthData.rate,
    weeks: monthData.weeks,
    ...(monthData.updatedByName ? { updatedByName: monthData.updatedByName } : {}),
    ...(monthData.updatedByRole ? { updatedByRole: monthData.updatedByRole } : {}),
  };

  const isCurrentPeriod = periodKey === currentKey;
  const fullPayload: OvertimePayload = {
    rate: isCurrentPeriod
      ? monthData.rate
      : Number(existingRaw?.rate ?? monthData.rate) || 0,
    weeks: isCurrentPeriod
      ? monthData.weeks
      : Array.isArray(existingRaw?.weeks)
        ? existingRaw.weeks
        : prevByMonth[currentKey]?.weeks ?? monthData.weeks,
    byMonth: prevByMonth,
    updatedByName: isCurrentPeriod
      ? monthData.updatedByName
      : existingRaw?.updatedByName ?? monthData.updatedByName,
    updatedByRole: isCurrentPeriod
      ? monthData.updatedByRole
      : existingRaw?.updatedByRole ?? monthData.updatedByRole,
  };

  if (typeof window !== 'undefined' && isCurrentPeriod) {
    window._overtime = fullPayload;
  }
  try {
    const key = getOvertimeStorageKey(outlet);
    localStorage.setItem(key, JSON.stringify(fullPayload));
    window.dispatchEvent(new Event('overtime-updated'));
    void syncLocalObjectStoreToCloud('overtime', key, outlet);
  } catch {
    // Ignore storage write errors
  }
}

export function saveOvertimeRateAndBudgetForOutlet(
  outlet: string,
  rate: number,
  weeklyBudgets?: number[],
  now: Date = new Date(),
): OvertimePayload {
  const cleanOutlet = outlet.trim();
  const periodKey = getOvertimePeriodKey(now);
  const current = loadOvertimeSummaryStrict(cleanOutlet, now);
  const safeRate =
    Number.isFinite(rate) && rate >= 0 ? Math.round(rate) : current.rate;
  const activeUser = getActiveSessionUser();

  const nextWeeks = current.weeks.map((w, idx) => ({
    ...w,
    budget:
      weeklyBudgets && weeklyBudgets[idx] !== undefined
        ? Math.max(0, Math.round(Number(weeklyBudgets[idx]) || 0))
        : w.budget,
  }));

  const payload: OvertimePayload = {
    ...current,
    rate: safeRate,
    weeks: nextWeeks,
    ...(activeUser.name ? { updatedByName: activeUser.name } : {}),
    ...(activeUser.role ? { updatedByRole: activeUser.role } : {}),
  };

  if (cleanOutlet) {
    persistOvertimeMonthData(payload, cleanOutlet, periodKey);
  }
  return payload;
}

function formatRp(n: number): string {
  return 'Rp ' + Math.round(n || 0).toLocaleString('id-ID');
}

interface WeeklyOvertimeSectionProps {
  outlet?: string;
  editable?: boolean;
}

export function WeeklyOvertimeSection({
  outlet,
  editable = false,
}: WeeklyOvertimeSectionProps) {
  const todayPeriodKey = useMemo(() => getOvertimePeriodKey(new Date()), []);
  const [selectedPeriodKey, setSelectedPeriodKey] = useState<string>(todayPeriodKey);
  const selectedRefDate = useMemo(
    () => buildDateFromPeriodKey(selectedPeriodKey),
    [selectedPeriodKey],
  );
  const cutOffMeta = useMemo(
    () => getOvertimeCutOffPeriod(selectedRefDate),
    [selectedRefDate],
  );

  const [data, setData] = useState<OvertimePayload>(() =>
    loadOvertimeData(outlet, buildDateFromPeriodKey(todayPeriodKey)),
  );
  const [staffCounts, setStaffCounts] = useState<{ regular: number; casual: number }>(() =>
    getManpowerRegularVsCasualCounts(outlet, cutOffMeta.endISO),
  );
  const totalStaff = staffCounts.regular;

  const [showRateModal, setShowRateModal] = useState(false);
  const [rateInput, setRateInput] = useState('0');
  const [editingWeekIdx, setEditingWeekIdx] = useState<number | null>(null);
  const [weekServiceInput, setWeekServiceInput] = useState('0');
  const [weekBarInput, setWeekBarInput] = useState('0');
  const [weekKitchenInput, setWeekKitchenInput] = useState('0');
  const [weekBudgetInput, setWeekBudgetInput] = useState('0');
  const [weekResignInput, setWeekResignInput] = useState('');
  const [weekNoteInput, setWeekNoteInput] = useState('');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [externalSyncTick, setExternalSyncTick] = useState(0);
  const [expandedWeeks, setExpandedWeeks] = useState<Record<number, boolean>>({});

  useEffect(() => {
    setData(loadOvertimeData(outlet, selectedRefDate));
    setStaffCounts(getManpowerRegularVsCasualCounts(outlet, cutOffMeta.endISO));
  }, [outlet, selectedRefDate, cutOffMeta.endISO]);

  useEffect(() => {
    const syncOvertime = () => {
      setData(loadOvertimeData(outlet, selectedRefDate));
      setExternalSyncTick((t) => t + 1);
    };
    const syncManpower = () => {
      setStaffCounts(getManpowerRegularVsCasualCounts(outlet, cutOffMeta.endISO));
      setExternalSyncTick((t) => t + 1);
    };
    const syncSchedule = () => {
      setStaffCounts(getManpowerRegularVsCasualCounts(outlet, cutOffMeta.endISO));
      setExternalSyncTick((t) => t + 1);
    };
    window.addEventListener('overtime-updated', syncOvertime);
    window.addEventListener('manpower-updated', syncManpower);
    window.addEventListener(MANPOWER_SCHEDULE_UPDATED_EVENT, syncSchedule);
    window.addEventListener(CLOUD_DATA_UPDATED_EVENT, syncOvertime);
    window.addEventListener('storage', syncOvertime);
    window.addEventListener('storage', syncManpower);
    return () => {
      window.removeEventListener('overtime-updated', syncOvertime);
      window.removeEventListener('manpower-updated', syncManpower);
      window.removeEventListener(MANPOWER_SCHEDULE_UPDATED_EVENT, syncSchedule);
      window.removeEventListener(CLOUD_DATA_UPDATED_EVENT, syncOvertime);
      window.removeEventListener('storage', syncOvertime);
      window.removeEventListener('storage', syncManpower);
    };
  }, [outlet, selectedRefDate, cutOffMeta.endISO]);

  const showStatus = (msg: string) => {
    setStatusMessage(msg);
    window.setTimeout(() => {
      setStatusMessage((prev) => (prev === msg ? null : prev));
    }, 2200);
  };

  const [mtdRevTick, setMtdRevTick] = useState(0);

  useEffect(() => {
    const bumpMtdRev = () => setMtdRevTick((t) => t + 1);
    window.addEventListener('storage', bumpMtdRev);
    window.addEventListener('focus', bumpMtdRev);
    return () => {
      window.removeEventListener('storage', bumpMtdRev);
      window.removeEventListener('focus', bumpMtdRev);
    };
  }, []);

  const mtdRevenue = useMemo(() => {
    try {
      const targetOutlet =
        outlet && outlet.trim() && outlet.trim() !== 'ALL'
          ? outlet.trim()
          : 'ALL';
      return computeAnalytics(loadAllSubmissions(), targetOutlet, selectedRefDate).mtdRevenue;
    } catch {
      return 0;
    }
  }, [outlet, selectedRefDate, mtdRevTick]);

  const weeks = data.weeks ?? [];
  const weekDateRanges = useMemo(
    () => getOvertimeWeekDateRanges(selectedRefDate),
    [selectedRefDate],
  );
  const weekAutoAbsence = useMemo(
    () =>
      weekDateRanges.map((wr) =>
        loadCrewAbsenceInRange(outlet, wr.startISO, wr.endISO),
      ),
    [outlet, weekDateRanges, externalSyncTick],
  );
  const weekCasualExpenses = useMemo(
    () =>
      weekDateRanges.map((wr) =>
        loadCasualExpensesInRange(outlet, wr.startISO, wr.endISO),
      ),
    [outlet, weekDateRanges, externalSyncTick],
  );
  const weekResolvedAbsence = useMemo(
    () =>
      weeks.map((w, idx) =>
        resolveWeekAbsence(
          w,
          weekAutoAbsence[idx] ?? { sakit: 0, izin: 0, alfa: 0, resign: 0 },
        ),
      ),
    [weeks, weekAutoAbsence],
  );
  const weekAbsenceDetails = useMemo(
    () =>
      weekDateRanges.map((wr) =>
        loadNonOffAbsenceDetailsInRange(outlet, wr.startISO, wr.endISO),
      ),
    [outlet, weekDateRanges, externalSyncTick],
  );
  const showOutletInDetails =
    !outlet || !outlet.trim() || outlet.trim().toUpperCase() === 'ALL';

  const rate = data.rate || 0;
  const totService = weeks.reduce((s, w) => s + w.service, 0);
  const totBar = weeks.reduce((s, w) => s + w.bar, 0);
  const totKitchen = weeks.reduce((s, w) => s + w.kitchen, 0);
  const totOT = totService + totBar + totKitchen;
  const totBudget = weeks.reduce((s, w) => s + (w.budget || 0), 0);
  const totSakit = weekResolvedAbsence.reduce((s, a) => s + a.sakit, 0);
  const totIzin = weekResolvedAbsence.reduce((s, a) => s + a.izin, 0);
  const totAlfa = weekResolvedAbsence.reduce((s, a) => s + a.alfa, 0);
  const totResign = weekResolvedAbsence.reduce((s, a) => s + a.resign, 0);
  const totCasualNominal = weekCasualExpenses.reduce((s, c) => s + c.totalNominal, 0);
  const totCasualCount = weekCasualExpenses.reduce((s, c) => s + c.count, 0);
  const avg = totalStaff > 0 ? totOT / totalStaff : 0;
  const est = totOT * rate;
  const totSisa = totBudget - est;
  const otPctVsMtdRev = mtdRevenue > 0 ? (est / mtdRevenue) * 100 : 0;

  const openRateModal = () => {
    setRateInput(String(rate || 0));
    setShowRateModal(true);
  };

  const handleSaveRate = () => {
    const parsed = Number(rateInput);
    const nextRate = !Number.isNaN(parsed) && parsed >= 0 ? Math.round(parsed) : 0;
    const activeUser = getActiveSessionUser();
    const nextPayload: OvertimePayload = {
      ...data,
      rate: nextRate,
      ...(activeUser.name ? { updatedByName: activeUser.name } : {}),
      ...(activeUser.role ? { updatedByRole: activeUser.role } : {}),
    };
    setData(nextPayload);
    persistOvertimeMonthData(nextPayload, outlet, selectedPeriodKey);
    setShowRateModal(false);
    showStatus(`Rate overtime (${formatOvertimePeriodMonthLabel(selectedPeriodKey)}) disimpan!`);
  };

  const openWeekModal = (idx: number) => {
    const w = weeks[idx];
    if (!w) return;
    setEditingWeekIdx(idx);
    setWeekServiceInput(String(w.service || 0));
    setWeekBarInput(String(w.bar || 0));
    setWeekKitchenInput(String(w.kitchen || 0));
    setWeekBudgetInput(String(w.budget || 0));
    setWeekResignInput(typeof w.resign === 'number' ? String(w.resign) : '');
    setWeekNoteInput(w.note ?? '');
  };

  const handleSaveWeek = () => {
    if (editingWeekIdx === null) return;
    const parseVal = (raw: string) => {
      const n = Number(raw);
      return !Number.isNaN(n) && n >= 0 ? n : 0;
    };
    const parseOptionalCount = (raw: string): number | undefined => {
      const trimmed = raw.trim();
      if (!trimmed) return undefined;
      const n = Number(trimmed);
      return !Number.isNaN(n) && n >= 0 ? Math.round(n) : undefined;
    };
    const activeUser = getActiveSessionUser();

    const nextWeeks = weeks.map((w, idx) => {
      if (idx !== editingWeekIdx) return { ...w };
      const { sakit: _s, izin: _i, alfa: _a, resign: _r, ...rest } = w;
      const resignVal = parseOptionalCount(weekResignInput);
      return {
        ...rest,
        service: parseVal(weekServiceInput),
        bar: parseVal(weekBarInput),
        kitchen: parseVal(weekKitchenInput),
        budget: Math.round(parseVal(weekBudgetInput)),
        note: weekNoteInput.trim(),
        ...(resignVal !== undefined ? { resign: resignVal } : {}),
        ...(activeUser.name ? { updatedByName: activeUser.name } : {}),
        ...(activeUser.role ? { updatedByRole: activeUser.role } : {}),
      };
    });

    const nextPayload: OvertimePayload = {
      ...data,
      weeks: nextWeeks,
      ...(activeUser.name ? { updatedByName: activeUser.name } : {}),
      ...(activeUser.role ? { updatedByRole: activeUser.role } : {}),
    };
    setData(nextPayload);
    persistOvertimeMonthData(nextPayload, outlet, selectedPeriodKey);
    setEditingWeekIdx(null);
    showStatus(`Week ${editingWeekIdx + 1} (${formatOvertimePeriodMonthLabel(selectedPeriodKey)}) disimpan!`);
  };

  return (
    <div id="weeklyOvertime" className="space-y-3">
      {/* Month Selector Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-indigo-200/80 bg-[#EEF2FF] px-3.5 py-2.5">
        <div className="flex items-center gap-2">
          <CalendarDays className="h-4 w-4 shrink-0 text-[#1E2A8A]" />
          <div className="leading-tight">
            <span className="block text-[10px] font-bold tracking-wider text-[#3B5BDB] uppercase">
              Pilihan Bulan Weekly Overtime
            </span>
            <span className="text-xs font-extrabold text-[#1E2A8A]">
              Cut Off: {cutOffMeta.label}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            aria-label="Bulan sebelumnya"
            onClick={() =>
              setSelectedPeriodKey((prev) => shiftOvertimePeriodKey(prev, -1))
            }
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-indigo-200 bg-white text-[#1E2A8A] transition-colors hover:bg-indigo-100"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>

          <input
            type="month"
            aria-label="Pilih bulan overtime"
            value={selectedPeriodKey}
            onChange={(e) => {
              if (/^\d{4}-\d{2}$/.test(e.target.value)) {
                setSelectedPeriodKey(e.target.value);
              }
            }}
            className="h-9 rounded-xl border border-indigo-200 bg-white px-3 text-xs font-extrabold text-[#1E2A8A] outline-none focus:border-[#6C3BFF]"
          />

          <button
            type="button"
            aria-label="Bulan berikutnya"
            onClick={() =>
              setSelectedPeriodKey((prev) => shiftOvertimePeriodKey(prev, 1))
            }
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-indigo-200 bg-white text-[#1E2A8A] transition-colors hover:bg-indigo-100"
          >
            <ChevronRight className="h-4 w-4" />
          </button>

          {selectedPeriodKey !== todayPeriodKey && (
            <button
              type="button"
              onClick={() => setSelectedPeriodKey(todayPeriodKey)}
              className="h-9 rounded-xl bg-[#1E2A8A] px-3 text-[11px] font-extrabold text-white transition-colors hover:bg-[#16206B]"
            >
              Bulan Ini
            </button>
          )}
        </div>
      </div>

      {/* Top 5 KPI Cards */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        <div className="rounded-2xl bg-[#1E2A8A] p-3.5 text-white shadow-xs">
          <div className="text-[11px] font-bold tracking-wide text-[#C7D2FE] uppercase">
            1. TOTAL STAFF (MAN POWER)
          </div>
          <div className="mt-1 flex items-baseline gap-1.5">
            <b className="font-mono text-[28px] leading-none font-black tabular-nums">
              {totalStaff}
            </b>
            <span className="text-[11px] text-[#C7D2FE]">Orang</span>
          </div>
          <div className="mt-1.5 text-[11px] text-[#C7D2FE]">
            Tanpa Casual
            {staffCounts.casual > 0
              ? ` (${staffCounts.casual} Casual tidak dihitung)`
              : ''}
          </div>
        </div>

        <div className="rounded-2xl bg-[#1E2A8A] p-3.5 text-white shadow-xs">
          <div className="text-[11px] font-bold tracking-wide text-[#C7D2FE] uppercase">
            2. TOTAL OVERTIME (HOURS)
          </div>
          <div className="mt-1 flex items-baseline gap-1.5">
            <b className="font-mono text-[28px] leading-none font-black tabular-nums">
              {totOT}
            </b>
            <span className="text-[11px] text-[#C7D2FE]">Jam</span>
          </div>
          <div className="mt-1.5 font-mono text-[11px] text-[#C7D2FE] tabular-nums">
            Estimasi: {formatRp(est)}
          </div>
        </div>

        <div className="rounded-2xl bg-[#1E2A8A] p-3.5 text-white shadow-xs">
          <div className="text-[11px] font-bold tracking-wide text-[#C7D2FE] uppercase">
            3. AVERAGE OVERTIME
          </div>
          <div className="mt-1 flex items-baseline gap-1.5">
            <b className="font-mono text-[28px] leading-none font-black tabular-nums">
              {avg.toFixed(1)}
            </b>
            <span className="text-[11px] text-[#C7D2FE]">Jam/Staff</span>
          </div>
          <div className="mt-1.5 text-[11px] text-[#C7D2FE]">
            Rasio: Total Jam ÷ Staff Tetap
          </div>
        </div>

        <div className="rounded-2xl bg-[#1E2A8A] p-3.5 text-white shadow-xs">
          <div className="text-[11px] font-bold tracking-wide text-[#C7D2FE] uppercase">
            4. % OT VS MTD REVENUE
          </div>
          <div className="mt-1 flex items-baseline gap-1.5">
            <b
              className={`font-mono text-[28px] leading-none font-black tabular-nums ${
                mtdRevenue <= 0
                  ? 'text-[#C7D2FE]'
                  : otPctVsMtdRev <= 2
                    ? 'text-[#4ADE80]'
                    : otPctVsMtdRev <= 5
                      ? 'text-[#FBBF24]'
                      : 'text-[#F87171]'
              }`}
            >
              {otPctVsMtdRev.toFixed(2)}%
            </b>
          </div>
          <div className="mt-1.5 font-mono text-[10px] text-[#C7D2FE] tabular-nums">
            {mtdRevenue > 0
              ? `${formatRp(est)} ÷ ${formatRp(mtdRevenue)}`
              : 'Belum ada MTD Revenue'}
          </div>
        </div>

        <div className="flex flex-col justify-between rounded-2xl bg-[#1E2A8A] p-3.5 text-white shadow-xs">
          <div>
            <div className="text-[11px] font-bold tracking-wide text-[#C7D2FE] uppercase">
              BREAKDOWN &amp; RATE
            </div>
            <div className="mt-1 text-xs">
              Rate:{' '}
              <b className="font-mono text-sm text-[#FBBF24] tabular-nums">
                {formatRp(rate)}/jam
              </b>
            </div>
            <div className="mt-1 font-mono text-[11px] text-[#C7D2FE] tabular-nums">
              Service: {totService}h &nbsp; Bar: {totBar}h &nbsp; Kitchen: {totKitchen}h
            </div>
          </div>

          {editable && (
            <button
              type="button"
              onClick={openRateModal}
              className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-[10px] bg-[#FBBF24] px-2.5 py-2 text-[11px] font-extrabold text-[#1E2A8A] transition-all hover:brightness-105 active:scale-[0.99]"
            >
              <Coins className="h-3.5 w-3.5 shrink-0" />
              <span>INPUT BIAYA OVERTIME / JAM</span>
            </button>
          )}
        </div>
      </div>

      {/* Main Weekly Overtime Table Card */}
      <div className="rounded-[18px] bg-[#1E2A8A] p-3.5 text-white shadow-xs sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <b className="block text-xs font-extrabold tracking-wide uppercase sm:text-[13px]">
              📋 TABEL INPUT &amp; REKAP MINGGUAN OVERTIME —{' '}
              {formatOvertimePeriodMonthLabel(selectedPeriodKey).toUpperCase()}
            </b>
            {weeks.length >= 4 && (
              <div className="mt-0.5 text-[11px] text-[#C7D2FE]">
                Periode Cut Off: {cutOffMeta.label}
                {data.updatedByName ? ` · Terakhir diinput: ${data.updatedByName}` : ''}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {statusMessage && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#DCFCE7] px-2.5 py-1 text-[11px] font-bold text-[#166534]">
                <Check className="h-3 w-3" />
                {statusMessage}
              </span>
            )}
            {editable && (
              <span className="text-[11px] text-[#C7D2FE]">
                Klik Input / Edit di dalam tabel untuk isi per minggu
              </span>
            )}
          </div>
        </div>

        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[1260px] border-collapse text-center text-xs">
            <thead>
              <tr className="text-[10px] font-bold tracking-wider text-[#C7D2FE] uppercase">
                <th className="px-2.5 py-2.5">NO</th>
                <th className="px-2.5 py-2.5 text-left">MINGGU / PERIODE</th>
                <th className="px-2.5 py-2.5">TOTAL STAFF</th>
                <th className="px-2.5 py-2.5">TOTAL OVERTIME (JAM)</th>
                <th className="px-2.5 py-2.5">AVERAGE OVERTIME</th>
                <th className="px-2.5 py-2.5">SERVICE (JAM &amp; RATA²)</th>
                <th className="px-2.5 py-2.5">BAR (JAM &amp; RATA²)</th>
                <th className="px-2.5 py-2.5">KITCHEN (JAM &amp; RATA²)</th>
                <th className="px-2.5 py-2.5">BUDGET OT (RP)</th>
                <th className="px-2.5 py-2.5">ESTIMASI BIAYA</th>
                <th className="px-2.5 py-2.5">SISA / VARIAN</th>
                <th className="px-2 py-2.5">SAKIT</th>
                <th className="px-2 py-2.5">IZIN</th>
                <th className="px-2 py-2.5">ALFA</th>
                <th className="px-2 py-2.5">RESIGN</th>
                <th className="px-2.5 py-2.5 text-left">CASUAL (PATTY CASH)</th>
                <th className="px-2.5 py-2.5 text-left">DIINPUT OLEH</th>
                <th className="px-2.5 py-2.5">CATATAN / STATUS</th>
                {editable && <th className="px-2.5 py-2.5">AKSI</th>}
              </tr>
            </thead>
            <tbody>
              {weeks.map((w, i) => {
                const tot = w.service + w.bar + w.kitchen;
                const av = totalStaff > 0 ? tot / totalStaff : 0;
                const es = tot * rate;
                const sisa = (w.budget || 0) - es;
                const abs = weekResolvedAbsence[i] ?? {
                  sakit: 0,
                  izin: 0,
                  alfa: 0,
                  resign: 0,
                };
                const casual = weekCasualExpenses[i] ?? {
                  totalNominal: 0,
                  count: 0,
                  notes: [],
                  entries: [],
                };
                const userDisplay = w.updatedByName || data.updatedByName || '-';
                const absDetails = weekAbsenceDetails[i] ?? [];
                const isExpanded = Boolean(expandedWeeks[i]);
                const totalCols = editable ? 19 : 18;

                return (
                  <Fragment key={`${selectedPeriodKey}-${w.label}`}>
                    <tr className="border-t border-white/10 text-white">
                      <td className="px-2.5 py-2.5 font-mono tabular-nums">
                        {i + 1}
                      </td>
                      <td className="px-2.5 py-2.5 text-left whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedWeeks((prev) => ({
                              ...prev,
                              [i]: !prev[i],
                            }))
                          }
                          aria-expanded={isExpanded}
                          title="Klik untuk membuka rincian staff tidak hadir (selain OFF) per tanggal"
                          className="group inline-flex items-center gap-2 text-left transition-colors hover:text-[#FBBF24]"
                        >
                          <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md border border-white/25 bg-white/10 text-white transition-colors group-hover:border-[#FBBF24]/70 group-hover:bg-white/20">
                            {isExpanded ? (
                              <ChevronDown className="h-3.5 w-3.5 text-[#FBBF24]" />
                            ) : (
                              <ChevronRight className="h-3.5 w-3.5" />
                            )}
                          </span>
                          <span>
                            <b className="block text-xs font-extrabold">{w.label}</b>
                            <div className="flex items-center gap-1.5 text-[11px] text-[#C7D2FE]">
                              <span>({w.range})</span>
                              {absDetails.length > 0 && (
                                <span className="rounded bg-white/15 px-1.5 py-0.5 text-[9px] font-bold text-[#FDE68A]">
                                  {absDetails.length} absen
                                </span>
                              )}
                            </div>
                          </span>
                        </button>
                      </td>
                      <td className="px-2.5 py-2.5 font-mono tabular-nums">
                        <b className="block">{totalStaff}</b>
                        <div className="font-sans text-[10px] text-[#C7D2FE]">
                          Non-Casual
                        </div>
                      </td>
                      <td className="px-2.5 py-2.5 font-mono font-extrabold text-[#FBBF24] tabular-nums whitespace-nowrap">
                        {tot} Jam
                      </td>
                      <td className="px-2.5 py-2.5 font-mono tabular-nums whitespace-nowrap">
                        {av.toFixed(1)} Jam
                      </td>
                      <td className="px-2.5 py-2.5 font-mono font-bold text-[#4ADE80] tabular-nums whitespace-nowrap">
                        {w.service}h
                        <div className="text-[10px] font-normal text-[#C7D2FE]">
                          Avg: {totalStaff > 0 ? (w.service / totalStaff).toFixed(1) : '0'} h/stf
                        </div>
                      </td>
                      <td className="px-2.5 py-2.5 font-mono font-bold text-[#FBBF24] tabular-nums whitespace-nowrap">
                        {w.bar}h
                        <div className="text-[10px] font-normal text-[#C7D2FE]">
                          Avg: {totalStaff > 0 ? (w.bar / totalStaff).toFixed(1) : '0'} h/stf
                        </div>
                      </td>
                      <td className="px-2.5 py-2.5 font-mono font-bold text-[#F87171] tabular-nums whitespace-nowrap">
                        {w.kitchen}h
                        <div className="text-[10px] font-normal text-[#C7D2FE]">
                          Avg: {totalStaff > 0 ? (w.kitchen / totalStaff).toFixed(1) : '0'} h/stf
                        </div>
                      </td>
                      <td className="px-2.5 py-2.5 font-mono tabular-nums whitespace-nowrap">
                        {formatRp(w.budget)}
                      </td>
                      <td className="px-2.5 py-2.5 font-mono font-bold text-[#FBBF24] tabular-nums whitespace-nowrap">
                        {formatRp(es)}
                      </td>
                      <td
                        className={`px-2.5 py-2.5 font-mono font-bold tabular-nums whitespace-nowrap ${
                          sisa < 0 ? 'text-[#F87171]' : 'text-[#4ADE80]'
                        }`}
                      >
                        {sisa < 0 ? `-${formatRp(Math.abs(sisa))}` : formatRp(sisa)}
                      </td>
                      <td className="px-2 py-2.5 font-mono font-bold tabular-nums text-[#FDE68A]">
                        {abs.sakit}
                      </td>
                      <td className="px-2 py-2.5 font-mono font-bold tabular-nums text-[#BFDBFE]">
                        {abs.izin}
                      </td>
                      <td className="px-2 py-2.5 font-mono font-bold tabular-nums text-[#FCA5A5]">
                        {abs.alfa}
                      </td>
                      <td className="px-2 py-2.5 font-mono font-bold tabular-nums text-[#E9D5FF]">
                        {abs.resign}
                      </td>
                      <td
                        className="px-2.5 py-2.5 text-left text-[11px] max-w-[200px]"
                        title={
                          casual.entries.length > 0
                            ? casual.entries
                                .map((e) => `${e.date}: ${e.note} (${formatRp(e.nominal)})`)
                                .join('\n')
                            : 'Belum ada transaksi casual dari Patty Cash'
                        }
                      >
                        {casual.totalNominal > 0 || casual.count > 0 ? (
                          <div>
                            <div className="font-mono font-bold text-[#FBBF24] tabular-nums whitespace-nowrap">
                              {formatRp(casual.totalNominal)}
                            </div>
                            <div className="truncate text-[10px] text-[#C7D2FE]">
                              {casual.notes.slice(0, 2).join(', ')}
                              {casual.notes.length > 2 ? ` (+${casual.notes.length - 2})` : ''}
                            </div>
                          </div>
                        ) : (
                          <span className="text-[#94A3B8]">-</span>
                        )}
                      </td>
                      <td className="px-2.5 py-2.5 text-left text-[11px] font-semibold text-white whitespace-nowrap">
                        {userDisplay}
                        {w.updatedByRole ? (
                          <div className="text-[10px] font-normal text-[#C7D2FE]">
                            {w.updatedByRole}
                          </div>
                        ) : null}
                      </td>
                      <td className="px-2.5 py-2.5 text-[11px] text-[#E0E7FF]">
                        {w.note || 'AUTO SYNCED'}
                      </td>
                      {editable && (
                        <td className="px-2.5 py-2.5">
                          <button
                            type="button"
                            onClick={() => openWeekModal(i)}
                            className="inline-flex items-center gap-1 rounded-[10px] bg-[#6366F1] px-2.5 py-2 text-[11px] font-extrabold text-white transition-all hover:brightness-110 whitespace-nowrap"
                          >
                            <Pencil className="h-3 w-3" />
                            <span>INPUT / EDIT</span>
                          </button>
                        </td>
                      )}
                    </tr>
                    {isExpanded && (
                      <tr className="border-t border-white/10 bg-white/5">
                        <td colSpan={totalCols} className="px-3 py-2.5">
                          <AbsenceDateRecapPanel
                            items={absDetails}
                            periodLabel={`${w.label} (${w.range})`}
                            showOutlet={showOutletInDetails}
                          />
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-white/25 bg-white/10 font-extrabold text-white">
                <td className="px-2.5 py-2.5" colSpan={2}>
                  <span className="block text-left text-[11px] tracking-wider uppercase">
                    TOTAL OVERTIME
                  </span>
                </td>
                <td className="px-2.5 py-2.5 font-mono tabular-nums">
                  {totalStaff} Org
                </td>
                <td className="px-2.5 py-2.5 font-mono text-[#FBBF24] tabular-nums whitespace-nowrap">
                  {totOT} Jam
                </td>
                <td className="px-2.5 py-2.5 font-mono tabular-nums whitespace-nowrap">
                  {avg.toFixed(1)} Jam
                </td>
                <td className="px-2.5 py-2.5 font-mono text-[#4ADE80] tabular-nums whitespace-nowrap">
                  {totService}h
                </td>
                <td className="px-2.5 py-2.5 font-mono text-[#FBBF24] tabular-nums whitespace-nowrap">
                  {totBar}h
                </td>
                <td className="px-2.5 py-2.5 font-mono text-[#F87171] tabular-nums whitespace-nowrap">
                  {totKitchen}h
                </td>
                <td className="px-2.5 py-2.5 font-mono tabular-nums whitespace-nowrap">
                  {formatRp(totBudget)}
                </td>
                <td className="px-2.5 py-2.5 font-mono tabular-nums whitespace-nowrap">
                  <div className="text-[#FBBF24]">{formatRp(est)}</div>
                  <div className="text-[10px] font-bold text-[#C7D2FE]">
                    {otPctVsMtdRev.toFixed(2)}% vs MTD Rev
                  </div>
                </td>
                <td
                  className={`px-2.5 py-2.5 font-mono tabular-nums whitespace-nowrap ${
                    totSisa < 0 ? 'text-[#F87171]' : 'text-[#4ADE80]'
                  }`}
                >
                  {totSisa < 0
                    ? `-${formatRp(Math.abs(totSisa))}`
                    : formatRp(totSisa)}
                </td>
                <td className="px-2 py-2.5 font-mono tabular-nums text-[#FDE68A]">
                  {totSakit}
                </td>
                <td className="px-2 py-2.5 font-mono tabular-nums text-[#BFDBFE]">
                  {totIzin}
                </td>
                <td className="px-2 py-2.5 font-mono tabular-nums text-[#FCA5A5]">
                  {totAlfa}
                </td>
                <td className="px-2 py-2.5 font-mono tabular-nums text-[#E9D5FF]">
                  {totResign}
                </td>
                <td className="px-2.5 py-2.5 text-left font-mono tabular-nums whitespace-nowrap">
                  <div className="text-[#FBBF24]">
                    {totCasualNominal > 0 ? formatRp(totCasualNominal) : '-'}
                  </div>
                  {totCasualCount > 0 && (
                    <div className="font-sans text-[10px] font-semibold text-[#C7D2FE]">
                      {totCasualCount} transaksi casual
                    </div>
                  )}
                </td>
                <td className="px-2.5 py-2.5" colSpan={editable ? 3 : 2}>
                  <span className="text-[10px] font-semibold text-[#C7D2FE]">
                    MTD Revenue: {formatRp(mtdRevenue)}
                  </span>
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      {/* Modal: Input Biaya Overtime / Jam */}
      {editable && showRateModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="otRateModalTitle"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowRateModal(false);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >
          <div className="w-full max-w-[400px] rounded-[18px] bg-white p-5 text-slate-900 shadow-xl">
            <h3
              id="otRateModalTitle"
              className="mb-1 text-base font-extrabold text-[#1E2A8A]"
            >
              INPUT BIAYA OVERTIME / JAM
            </h3>
            <p className="mb-3 text-xs font-medium text-slate-500">
              Bulan: <strong>{formatOvertimePeriodMonthLabel(selectedPeriodKey)}</strong> · Rate per jam otomatis menghitung Estimasi Biaya &amp; Sisa Budget.
            </p>
            <label
              htmlFor="otRateInput"
              className="mb-1 block text-xs font-bold text-slate-700"
            >
              BIAYA OVERTIME PER JAM (RP)
            </label>
            <input
              id="otRateInput"
              type="number"
              min="0"
              inputMode="numeric"
              autoFocus
              value={rateInput}
              onChange={(e) => setRateInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleSaveRate();
                }
              }}
              placeholder="Rp 0"
              className="w-full rounded-[10px] border border-slate-200 px-3 py-2.5 font-mono text-sm font-bold text-slate-900 tabular-nums outline-none focus:border-[#1E2A8A]"
            />
            <div className="mt-4 space-y-2">
              <button
                type="button"
                onClick={handleSaveRate}
                className="w-full rounded-xl bg-[#1E2A8A] px-4 py-3 text-sm font-extrabold text-white transition-all hover:brightness-110"
              >
                SIMPAN RATE
              </button>
              <button
                type="button"
                onClick={() => setShowRateModal(false)}
                className="w-full rounded-xl bg-[#F4F5F9] px-4 py-2.5 text-sm font-bold text-slate-700 transition-colors hover:bg-slate-200"
              >
                BATAL
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Input / Edit Weekly Overtime */}
      {editable && editingWeekIdx !== null && weeks[editingWeekIdx] && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="otWeekModalTitle"
          onClick={(e) => {
            if (e.target === e.currentTarget) setEditingWeekIdx(null);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >
          <div className="w-full max-w-[420px] rounded-[18px] bg-white p-5 text-slate-900 shadow-xl">
            <h3
              id="otWeekModalTitle"
              className="mb-0.5 text-base font-extrabold text-[#1E2A8A]"
            >
              INPUT OVERTIME - {weeks[editingWeekIdx].label.toUpperCase()}
            </h3>
            <p className="mb-3 text-xs font-semibold text-slate-500">
              {formatOvertimePeriodMonthLabel(selectedPeriodKey)} · Cut Off: {weeks[editingWeekIdx].range}
            </p>

            <div className="space-y-2.5">
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label
                    htmlFor="otServiceInput"
                    className="mb-1 block text-[11px] font-bold text-slate-700"
                  >
                    SERVICE (JAM)
                  </label>
                  <input
                    id="otServiceInput"
                    type="number"
                    min="0"
                    step="0.5"
                    inputMode="decimal"
                    autoFocus
                    value={weekServiceInput}
                    onChange={(e) => setWeekServiceInput(e.target.value)}
                    className="w-full rounded-[10px] border border-slate-200 px-2.5 py-2 font-mono text-sm font-bold text-slate-900 tabular-nums outline-none focus:border-[#1E2A8A]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="otBarInput"
                    className="mb-1 block text-[11px] font-bold text-slate-700"
                  >
                    BAR (JAM)
                  </label>
                  <input
                    id="otBarInput"
                    type="number"
                    min="0"
                    step="0.5"
                    inputMode="decimal"
                    value={weekBarInput}
                    onChange={(e) => setWeekBarInput(e.target.value)}
                    className="w-full rounded-[10px] border border-slate-200 px-2.5 py-2 font-mono text-sm font-bold text-slate-900 tabular-nums outline-none focus:border-[#1E2A8A]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="otKitchenInput"
                    className="mb-1 block text-[11px] font-bold text-slate-700"
                  >
                    KITCHEN (JAM)
                  </label>
                  <input
                    id="otKitchenInput"
                    type="number"
                    min="0"
                    step="0.5"
                    inputMode="decimal"
                    value={weekKitchenInput}
                    onChange={(e) => setWeekKitchenInput(e.target.value)}
                    className="w-full rounded-[10px] border border-slate-200 px-2.5 py-2 font-mono text-sm font-bold text-slate-900 tabular-nums outline-none focus:border-[#1E2A8A]"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="otBudgetInput"
                  className="mb-1 block text-xs font-bold text-slate-700"
                >
                  BUDGET OT WEEK {editingWeekIdx + 1} (RP)
                </label>
                <input
                  id="otBudgetInput"
                  type="number"
                  min="0"
                  inputMode="numeric"
                  value={weekBudgetInput}
                  onChange={(e) => setWeekBudgetInput(e.target.value)}
                  className="w-full rounded-[10px] border border-slate-200 px-3 py-2.5 font-mono text-sm font-bold text-slate-900 tabular-nums outline-none focus:border-[#1E2A8A]"
                />
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 space-y-2">
                <div className="text-[10px] font-bold tracking-wide text-slate-600 uppercase">
                  Ketidakhadiran Otomatis dari Schedule ({weeks[editingWeekIdx].range})
                </div>
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-lg border border-fuchsia-200 bg-fuchsia-50 px-2 py-1.5">
                    <div className="text-[10px] font-bold text-fuchsia-700">SAKIT (S)</div>
                    <div className="font-mono text-sm font-extrabold text-fuchsia-900 tabular-nums">
                      {weekAutoAbsence[editingWeekIdx]?.sakit ?? 0}
                    </div>
                  </div>
                  <div className="rounded-lg border border-yellow-200 bg-yellow-50 px-2 py-1.5">
                    <div className="text-[10px] font-bold text-yellow-700">IZIN (I)</div>
                    <div className="font-mono text-sm font-extrabold text-yellow-900 tabular-nums">
                      {weekAutoAbsence[editingWeekIdx]?.izin ?? 0}
                    </div>
                  </div>
                  <div className="rounded-lg border border-red-200 bg-red-50 px-2 py-1.5">
                    <div className="text-[10px] font-bold text-red-700">ALFA (A)</div>
                    <div className="font-mono text-sm font-extrabold text-red-900 tabular-nums">
                      {weekAutoAbsence[editingWeekIdx]?.alfa ?? 0}
                    </div>
                  </div>
                </div>
                <div>
                  <label
                    htmlFor="otResignInput"
                    className="mb-1 block text-[10px] font-bold text-purple-700"
                  >
                    STAFF RESIGN MINGGU INI (OPSIONAL)
                  </label>
                  <input
                    id="otResignInput"
                    type="number"
                    min="0"
                    inputMode="numeric"
                    placeholder={String(weekAutoAbsence[editingWeekIdx]?.resign ?? 0)}
                    value={weekResignInput}
                    onChange={(e) => setWeekResignInput(e.target.value)}
                    className="w-full rounded-[8px] border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs font-bold text-slate-900 tabular-nums outline-none focus:border-[#1E2A8A]"
                  />
                </div>
                {(weekCasualExpenses[editingWeekIdx]?.totalNominal ?? 0) > 0 && (
                  <div className="rounded-lg border border-amber-200 bg-amber-50 px-2 py-1.5 text-[10px] font-semibold text-amber-800">
                    Link Casual Patty Cash:{' '}
                    <span className="font-mono font-bold">
                      {formatRp(weekCasualExpenses[editingWeekIdx].totalNominal)}
                    </span>
                    {weekCasualExpenses[editingWeekIdx].notes.length > 0
                      ? ` (${weekCasualExpenses[editingWeekIdx].notes.slice(0, 2).join(', ')})`
                      : ''}
                  </div>
                )}
              </div>

              <div>
                <label
                  htmlFor="otNoteInput"
                  className="mb-1 block text-xs font-bold text-slate-700"
                >
                  CATATAN / STATUS
                </label>
                <input
                  id="otNoteInput"
                  type="text"
                  value={weekNoteInput}
                  onChange={(e) => setWeekNoteInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleSaveWeek();
                    }
                  }}
                  placeholder="AUTO SYNCED"
                  className="w-full rounded-[10px] border border-slate-200 px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-[#1E2A8A]"
                />
              </div>
            </div>

            <div className="mt-4 space-y-2">
              <button
                type="button"
                onClick={handleSaveWeek}
                className="w-full rounded-xl bg-[#1E2A8A] px-4 py-3 text-sm font-extrabold text-white transition-all hover:brightness-110"
              >
                SIMPAN WEEK {editingWeekIdx + 1}
              </button>
              <button
                type="button"
                onClick={() => setEditingWeekIdx(null)}
                className="w-full rounded-xl bg-[#F4F5F9] px-4 py-2.5 text-sm font-bold text-slate-700 transition-colors hover:bg-slate-200"
              >
                BATAL
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
