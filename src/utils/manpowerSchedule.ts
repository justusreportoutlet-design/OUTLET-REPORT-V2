import { OUTLETS } from '../data/menus';
import { syncLocalObjectStoreToCloud } from './cloudSync';

export const MANPOWER_SCHEDULE_UPDATED_EVENT = 'manpowerschedule-updated';

export interface ScheduleCodeDef {
  code: string;
  time: string;
  label: string;
  isWorkShift: boolean;
  cellClasses: string;
  pillActiveClasses: string;
  pillInactiveClasses: string;
}

export const SCHEDULE_SHIFT_CODES: readonly ScheduleCodeDef[] = [
  {
    code: 'M85',
    time: '08.00',
    label: 'M85 - 08.00',
    isWorkShift: true,
    cellClasses: 'bg-sky-50 text-sky-900 font-extrabold',
    pillActiveClasses: 'border-sky-600 bg-sky-600 text-white shadow-xs',
    pillInactiveClasses: 'border-sky-200 bg-sky-50 text-sky-800 hover:bg-sky-100',
  },
  {
    code: 'M96',
    time: '09.00',
    label: 'M96 - 09.00',
    isWorkShift: true,
    cellClasses: 'bg-[#EEF2FF] text-[#1E2A8A] font-extrabold',
    pillActiveClasses: 'border-[#1E2A8A] bg-[#1E2A8A] text-white shadow-xs',
    pillInactiveClasses:
      'border-[#C7D2FE] bg-[#EEF2FF] text-[#1E2A8A] hover:bg-[#E0E7FF]',
  },
  {
    code: 'M10',
    time: '10.00',
    label: 'M10 - 10.00',
    isWorkShift: true,
    cellClasses: 'bg-[#F5F2FF] text-[#6C3BFF] font-extrabold',
    pillActiveClasses: 'border-[#6C3BFF] bg-[#6C3BFF] text-white shadow-xs',
    pillInactiveClasses:
      'border-[#6C3BFF]/30 bg-[#F5F2FF] text-[#6C3BFF] hover:bg-[#EDE9FE]',
  },
  {
    code: 'M11',
    time: '11.00',
    label: 'M11 - 11.00',
    isWorkShift: true,
    cellClasses: 'bg-teal-50 text-teal-900 font-extrabold',
    pillActiveClasses: 'border-teal-600 bg-teal-600 text-white shadow-xs',
    pillInactiveClasses: 'border-teal-200 bg-teal-50 text-teal-800 hover:bg-teal-100',
  },
  {
    code: 'M12',
    time: '12.00',
    label: 'M12 - 12.00',
    isWorkShift: true,
    cellClasses: 'bg-amber-50 text-amber-900 font-extrabold',
    pillActiveClasses: 'border-amber-600 bg-amber-600 text-white shadow-xs',
    pillInactiveClasses:
      'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100',
  },
  {
    code: 'M13',
    time: '13.00',
    label: 'M13 - 13.00',
    isWorkShift: true,
    cellClasses: 'bg-orange-50 text-orange-900 font-extrabold',
    pillActiveClasses: 'border-orange-600 bg-orange-600 text-white shadow-xs',
    pillInactiveClasses:
      'border-orange-200 bg-orange-50 text-orange-800 hover:bg-orange-100',
  },
];

export const SCHEDULE_EXTRA_CODES: readonly ScheduleCodeDef[] = [
  {
    code: 'OFF',
    time: 'Libur',
    label: 'OFF - Libur',
    isWorkShift: false,
    cellClasses: 'bg-rose-50 text-rose-700 font-extrabold',
    pillActiveClasses: 'border-rose-600 bg-rose-600 text-white shadow-xs',
    pillInactiveClasses: 'border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100',
  },
  {
    code: 'CUTI',
    time: 'Cuti',
    label: 'CUTI',
    isWorkShift: false,
    cellClasses: 'bg-slate-200/80 text-slate-800 font-extrabold',
    pillActiveClasses: 'border-slate-700 bg-slate-700 text-white shadow-xs',
    pillInactiveClasses:
      'border-slate-300 bg-slate-100 text-slate-700 hover:bg-slate-200',
  },
  {
    code: 'S',
    time: 'Sakit',
    label: 'S',
    isWorkShift: false,
    cellClasses: 'bg-fuchsia-50 text-fuchsia-800 font-extrabold',
    pillActiveClasses: 'border-fuchsia-600 bg-fuchsia-600 text-white shadow-xs',
    pillInactiveClasses:
      'border-fuchsia-200 bg-fuchsia-50 text-fuchsia-800 hover:bg-fuchsia-100',
  },
  {
    code: 'I',
    time: 'Izin',
    label: 'I',
    isWorkShift: false,
    cellClasses: 'bg-yellow-50 text-yellow-800 font-extrabold',
    pillActiveClasses: 'border-yellow-600 bg-yellow-600 text-white shadow-xs',
    pillInactiveClasses:
      'border-yellow-200 bg-yellow-50 text-yellow-800 hover:bg-yellow-100',
  },
  {
    code: 'A',
    time: 'Alfa',
    label: 'A',
    isWorkShift: false,
    cellClasses: 'bg-red-50 text-red-700 font-extrabold',
    pillActiveClasses: 'border-red-600 bg-red-600 text-white shadow-xs',
    pillInactiveClasses:
      'border-red-200 bg-red-50 text-red-700 hover:bg-red-100',
  },
  {
    code: 'R',
    time: 'Resign',
    label: 'R',
    isWorkShift: false,
    cellClasses: 'bg-purple-50 text-purple-800 font-extrabold',
    pillActiveClasses: 'border-purple-600 bg-purple-600 text-white shadow-xs',
    pillInactiveClasses:
      'border-purple-200 bg-purple-50 text-purple-800 hover:bg-purple-100',
  },
];

export const ALL_SCHEDULE_CODES: readonly ScheduleCodeDef[] = [
  ...SCHEDULE_SHIFT_CODES,
  ...SCHEDULE_EXTRA_CODES,
];

const SCHEDULE_CODE_MAP = new Map<string, ScheduleCodeDef>(
  ALL_SCHEDULE_CODES.map((d) => [d.code.toUpperCase(), d]),
);

// Support legacy 'CT' alias seamlessly as 'CUTI'
const CUTI_DEF = SCHEDULE_EXTRA_CODES.find((d) => d.code === 'CUTI');
if (CUTI_DEF) {
  SCHEDULE_CODE_MAP.set('CT', CUTI_DEF);
}

export function getScheduleCodeDef(code?: string): ScheduleCodeDef | undefined {
  if (!code) return undefined;
  return SCHEDULE_CODE_MAP.get(code.trim().toUpperCase());
}

export function isWorkShiftCode(code?: string): boolean {
  const def = getScheduleCodeDef(code);
  return Boolean(def?.isWorkShift);
}

export function isOffShiftCode(code?: string): boolean {
  const clean = (code ?? '').trim().toUpperCase();
  if (!clean) return false;
  return !isWorkShiftCode(clean) && Boolean(getScheduleCodeDef(clean));
}

export function isSickShiftCode(code?: string): boolean {
  const clean = (code ?? '').trim().toUpperCase();
  return clean === 'S';
}

export function isIzinShiftCode(code?: string): boolean {
  const clean = (code ?? '').trim().toUpperCase();
  return clean === 'I';
}

export function isAlfaShiftCode(code?: string): boolean {
  const clean = (code ?? '').trim().toUpperCase();
  return clean === 'A' || clean === 'ALFA' || clean === 'ALPA' || clean === 'ALPHA';
}

export function isResignShiftCode(code?: string): boolean {
  const clean = (code ?? '').trim().toUpperCase();
  return clean === 'R' || clean === 'RESIGN';
}

/**
 * Returns the NEXT cut-off date (the 26th) strictly after the resign date's active cut-off period.
 * - Resign on 1..25 of month M  -> Man Power reduces starting 26 month M.
 * - Resign on 26..31 of month M -> Man Power reduces starting 26 month M+1.
 */
export function getNextCutOff26DateISO(resignDateISO: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec((resignDateISO ?? '').trim());
  if (!m) return resignDateISO;
  let y = Number(m[1]);
  let mo = Number(m[2]); // 1..12
  const d = Number(m[3]);
  if (d >= 26) {
    mo += 1;
    if (mo > 12) {
      mo = 1;
      y += 1;
    }
  }
  return `${y}-${String(mo).padStart(2, '0')}-26`;
}

/**
 * Returns the last calendar date ('YYYY-MM-25') of the cut-off period containing dateISO.
 * Example: '2027-01-10' -> '2027-01-25', '2027-01-26' -> '2027-02-25', '2026-12-28' -> '2027-01-25'.
 */
export function getCutOffPeriodEndBefore26ISO(dateISO: string): string {
  const next26 = getNextCutOff26DateISO(dateISO);
  const m = /^(\d{4})-(\d{2})-26$/.exec(next26);
  if (!m) return dateISO.trim();
  return `${m[1]}-${m[2]}-25`;
}

function forEachIsoDateInclusive(
  startISO: string,
  endISO: string,
  cb: (monthKey: string, dayStr: string, isoDate: string) => void,
): void {
  const sMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(startISO.trim());
  const eMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(endISO.trim());
  if (!sMatch || !eMatch) return;
  const cur = new Date(Number(sMatch[1]), Number(sMatch[2]) - 1, Number(sMatch[3]));
  const end = new Date(Number(eMatch[1]), Number(eMatch[2]) - 1, Number(eMatch[3]));
  if (cur > end) return;
  while (cur <= end) {
    const y = cur.getFullYear();
    const m = String(cur.getMonth() + 1).padStart(2, '0');
    const d = cur.getDate();
    const mKey = `${y}-${m}`;
    const dStr = String(d);
    const iso = `${mKey}-${String(d).padStart(2, '0')}`;
    cb(mKey, dStr, iso);
    cur.setDate(cur.getDate() + 1);
  }
}

export interface StaffResignRecord {
  staffKey: string;
  staffName: string;
  position?: string;
  department?: string;
  resignDate: string; // 'YYYY-MM-DD'
  effectiveReduceDate: string; // next cut-off 26: 'YYYY-MM-26'
  reason: string;
  recordedAt: number;
}

/**
 * Counts Sakit (S), Izin (I), Alfa (A), and Resign (R) automatically from Schedule entries
 * across every calendar date in [startISO, endISO].
 */
export function countScheduleAbsenceInRange(
  outletFilter: string | undefined,
  startISO: string,
  endISO: string,
): { sakit: number; izin: number; alfa: number; resign: number } {
  const totals = { sakit: 0, izin: 0, alfa: 0, resign: 0 };
  const sMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(startISO.trim());
  const eMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(endISO.trim());
  if (!sMatch || !eMatch) return totals;

  const startDt = new Date(Number(sMatch[1]), Number(sMatch[2]) - 1, Number(sMatch[3]));
  const endDt = new Date(Number(eMatch[1]), Number(eMatch[2]) - 1, Number(eMatch[3]));
  if (startDt > endDt) return totals;

  const norm = normalizeOutlet(outletFilter);
  const outletsToScan: string[] = norm ? [norm] : [...OUTLETS];

  for (const out of outletsToScan) {
    const store = loadManpowerScheduleStore(out);
    const months = store.months;
    const seenResignStaff = new Set<string>();

    if (months && typeof months === 'object') {
      const cur = new Date(startDt.getFullYear(), startDt.getMonth(), startDt.getDate());
      while (cur <= endDt) {
        const mKey = `${cur.getFullYear()}-${String(cur.getMonth() + 1).padStart(2, '0')}`;
        const dayStr = String(cur.getDate());
        const monthMap = months[mKey];
        if (monthMap && typeof monthMap === 'object') {
          for (const [staffKey, staffMap] of Object.entries(monthMap)) {
            if (!staffMap || typeof staffMap !== 'object') continue;
            const code = staffMap[dayStr];
            if (!code) continue;
            if (isSickShiftCode(code)) totals.sakit += 1;
            else if (isIzinShiftCode(code)) totals.izin += 1;
            else if (isAlfaShiftCode(code)) totals.alfa += 1;
            else if (isResignShiftCode(code)) {
              if (!seenResignStaff.has(staffKey)) {
                totals.resign += 1;
                seenResignStaff.add(staffKey);
              }
            }
          }
        }
        cur.setDate(cur.getDate() + 1);
      }
    }

    if (store.resigns && typeof store.resigns === 'object') {
      for (const rec of Object.values(store.resigns)) {
        if (!rec || !rec.resignDate) continue;
        if (rec.resignDate < startISO || rec.resignDate > endISO) continue;
        if (!seenResignStaff.has(rec.staffKey)) {
          totals.resign += 1;
          seenResignStaff.add(rec.staffKey);
        }
      }
    }
  }

  return totals;
}

export interface ScheduleAbsenceDetailItem {
  date: string;
  outlet: string;
  staffKey: string;
  staffName: string;
  code: string;
  statusLabel: string;
  reason?: string;
}

function titleCaseStaffKey(key: string): string {
  return key
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

function resolveAbsenceStatusLabel(code: string): string {
  const clean = code.trim().toUpperCase();
  if (isSickShiftCode(clean)) return 'Sakit';
  if (isIzinShiftCode(clean)) return 'Izin';
  if (isAlfaShiftCode(clean)) return 'Alfa';
  if (isResignShiftCode(clean)) return 'Resign';
  if (clean === 'CUTI' || clean === 'CT') return 'Cuti';
  return getScheduleCodeDef(clean)?.time || clean;
}

/** True for any scheduled non-working status other than OFF (e.g., Sakit, Izin, Alfa, Cuti, Resign). */
export function isNonOffAbsenceCode(code?: string): boolean {
  const clean = (code ?? '').trim().toUpperCase();
  if (!clean || clean === 'OFF') return false;
  if (isWorkShiftCode(clean)) return false;
  return (
    Boolean(getScheduleCodeDef(clean)) ||
    isAlfaShiftCode(clean) ||
    isResignShiftCode(clean)
  );
}

/**
 * Lists every non-OFF absent staff entry from Schedule across [startISO, endISO],
 * sorted by date, outlet, and staff name.
 */
export function listScheduleNonOffAbsencesInRange(
  outletFilter: string | undefined,
  startISO: string,
  endISO: string,
): ScheduleAbsenceDetailItem[] {
  const results: ScheduleAbsenceDetailItem[] = [];
  const sMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(startISO.trim());
  const eMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(endISO.trim());
  if (!sMatch || !eMatch) return results;

  const startDt = new Date(Number(sMatch[1]), Number(sMatch[2]) - 1, Number(sMatch[3]));
  const endDt = new Date(Number(eMatch[1]), Number(eMatch[2]) - 1, Number(eMatch[3]));
  if (startDt > endDt) return results;

  const norm = normalizeOutlet(outletFilter);
  const outletsToScan: string[] = norm ? [norm] : [...OUTLETS];

  for (const out of outletsToScan) {
    const store = loadManpowerScheduleStore(out);
    const months = store.months;
    const resignMap = store.resigns ?? {};
    const seenResignKeys = new Set<string>();

    if (months && typeof months === 'object') {
      const cur = new Date(startDt.getFullYear(), startDt.getMonth(), startDt.getDate());
      while (cur <= endDt) {
        const y = cur.getFullYear();
        const m = String(cur.getMonth() + 1).padStart(2, '0');
        const dNum = cur.getDate();
        const dPad = String(dNum).padStart(2, '0');
        const mKey = `${y}-${m}`;
        const dayStr = String(dNum);
        const isoDate = `${mKey}-${dPad}`;
        const monthMap = months[mKey];
        if (monthMap && typeof monthMap === 'object') {
          for (const [staffKey, staffMap] of Object.entries(monthMap)) {
            if (!staffMap || typeof staffMap !== 'object') continue;
            const rawCode = staffMap[dayStr];
            if (!rawCode || !isNonOffAbsenceCode(rawCode)) continue;
            const cleanCode = rawCode.trim().toUpperCase();
            const canonicalCode = cleanCode === 'CT' ? 'CUTI' : cleanCode;
            const isRes = isResignShiftCode(canonicalCode);
            const resRec = isRes ? resignMap[staffKey] : undefined;
            if (isRes) seenResignKeys.add(`${staffKey}|${isoDate}`);
            results.push({
              date: isoDate,
              outlet: out,
              staffKey,
              staffName: resRec?.staffName || titleCaseStaffKey(staffKey),
              code: isRes ? 'R' : canonicalCode,
              statusLabel: resolveAbsenceStatusLabel(canonicalCode),
              ...(resRec?.reason ? { reason: resRec.reason } : {}),
            });
          }
        }
        cur.setDate(cur.getDate() + 1);
      }
    }

    for (const rec of Object.values(resignMap)) {
      if (!rec || !rec.resignDate) continue;
      if (rec.resignDate < startISO || rec.resignDate > endISO) continue;
      const rk = `${rec.staffKey}|${rec.resignDate}`;
      if (!seenResignKeys.has(rk)) {
        seenResignKeys.add(rk);
        results.push({
          date: rec.resignDate,
          outlet: out,
          staffKey: rec.staffKey,
          staffName: rec.staffName || titleCaseStaffKey(rec.staffKey),
          code: 'R',
          statusLabel: 'Resign',
          ...(rec.reason ? { reason: rec.reason } : {}),
        });
      }
    }
  }

  results.sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      a.outlet.localeCompare(b.outlet) ||
      a.staffName.localeCompare(b.staffName),
  );
  return results;
}

export interface ManpowerScheduleStore {
  months: Record<string, Record<string, Record<string, string>>>;
  resigns?: Record<string, StaffResignRecord>;
  updatedAt: number;
}

function normalizeOutlet(outlet?: string): string {
  const trimmed = (outlet ?? '').trim();
  if (!trimmed) return '';
  const lower = trimmed.toLowerCase();
  if (lower === 'all' || lower === 'semua outlet' || lower === 'default') {
    return '';
  }
  return trimmed;
}

export function getManpowerScheduleStorageKey(outlet?: string): string {
  const norm = normalizeOutlet(outlet);
  return norm ? `manpowerSchedule_${norm}` : '';
}

export function getCurrentMonthKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function shiftMonthKey(monthKey: string, delta: number): string {
  const match = /^(\d{4})-(\d{2})$/.exec(monthKey);
  const y = match ? Number(match[1]) : new Date().getFullYear();
  const m = match ? Number(match[2]) - 1 : new Date().getMonth();
  const dt = new Date(y, m + delta, 1);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
}

export function formatMonthLabelID(monthKey: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec(monthKey);
  if (!match) return monthKey;
  const dt = new Date(Number(match[1]), Number(match[2]) - 1, 1);
  return dt.toLocaleDateString('id-ID', { month: 'long', year: 'numeric' });
}

export interface ScheduleDayInfo {
  day: number;
  dayStr: string;
  weekdayShort: string;
  isWeekend: boolean;
  isSunday: boolean;
}

const WEEKDAY_SHORT_ID = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

export function getDaysInMonthInfo(monthKey: string): ScheduleDayInfo[] {
  const match = /^(\d{4})-(\d{2})$/.exec(monthKey);
  const year = match ? Number(match[1]) : new Date().getFullYear();
  const monthIdx = match ? Number(match[2]) - 1 : new Date().getMonth();
  const totalDays = new Date(year, monthIdx + 1, 0).getDate();
  const days: ScheduleDayInfo[] = [];
  for (let d = 1; d <= totalDays; d++) {
    const dow = new Date(year, monthIdx, d).getDay();
    days.push({
      day: d,
      dayStr: String(d),
      weekdayShort: WEEKDAY_SHORT_ID[dow],
      isWeekend: dow === 0 || dow === 6,
      isSunday: dow === 0,
    });
  }
  return days;
}

export function makeStaffScheduleKey(name: string): string {
  return name.trim().toLowerCase();
}

export function loadManpowerScheduleStore(outlet?: string): ManpowerScheduleStore {
  const key = getManpowerScheduleStorageKey(outlet);
  if (!key) return { months: {}, updatedAt: 0 };
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return { months: {}, updatedAt: 0 };
    const parsed = JSON.parse(raw) as Partial<ManpowerScheduleStore>;
    const months: ManpowerScheduleStore['months'] =
      parsed.months && typeof parsed.months === 'object' ? { ...parsed.months } : {};
    const resigns =
      parsed.resigns && typeof parsed.resigns === 'object' ? parsed.resigns : undefined;
    if (resigns) {
      for (const rec of Object.values(resigns)) {
        if (!rec || !rec.staffKey || !rec.resignDate) continue;
        const cutOffEnd = getCutOffPeriodEndBefore26ISO(rec.resignDate);
        forEachIsoDateInclusive(rec.resignDate, cutOffEnd, (monthKey, dayStr) => {
          const monthMap = { ...(months[monthKey] ?? {}) };
          const staffMap = { ...(monthMap[rec.staffKey] ?? {}) };
          if (!isResignShiftCode(staffMap[dayStr])) {
            staffMap[dayStr] = 'R';
            monthMap[rec.staffKey] = staffMap;
            months[monthKey] = monthMap;
          }
        });
      }
    }
    return {
      months,
      ...(resigns ? { resigns } : {}),
      updatedAt: Number(parsed.updatedAt) || 0,
    };
  } catch {
    return { months: {}, updatedAt: 0 };
  }
}

export function getEffectiveResignedStaffKeySet(
  outlet: string | undefined,
  refDateISO: string,
): Set<string> {
  const result = new Set<string>();
  const norm = normalizeOutlet(outlet);
  if (!norm || !refDateISO) return result;
  const store = loadManpowerScheduleStore(norm);
  const resigns = store.resigns;
  if (!resigns || typeof resigns !== 'object') return result;
  for (const [k, rec] of Object.entries(resigns)) {
    if (!rec || !rec.effectiveReduceDate) continue;
    if (rec.effectiveReduceDate <= refDateISO) {
      result.add(k);
    }
  }
  return result;
}

export interface OutletStaffResignRecord extends StaffResignRecord {
  outlet: string;
}

export function listStaffResignRecords(
  outletFilter?: string,
): OutletStaffResignRecord[] {
  const norm = normalizeOutlet(outletFilter);
  const outletsToScan: string[] = norm ? [norm] : [...OUTLETS];
  const outList: OutletStaffResignRecord[] = [];
  for (const out of outletsToScan) {
    const store = loadManpowerScheduleStore(out);
    const resigns = store.resigns;
    if (!resigns || typeof resigns !== 'object') continue;
    for (const rec of Object.values(resigns)) {
      if (!rec || !rec.staffName || !rec.resignDate) continue;
      outList.push({ ...rec, outlet: out });
    }
  }
  outList.sort((a, b) => b.resignDate.localeCompare(a.resignDate));
  return outList;
}

export function recordStaffResign(params: {
  outlet: string;
  staffName: string;
  position?: string;
  department?: string;
  resignDate: string; // 'YYYY-MM-DD'
  reason: string;
}): void {
  const norm = normalizeOutlet(params.outlet);
  const staffKey = makeStaffScheduleKey(params.staffName);
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(params.resignDate.trim());
  if (!norm || !staffKey || !m) return;

  const resignDate = params.resignDate.trim();
  const effectiveReduceDate = getNextCutOff26DateISO(resignDate);
  const cutOffEndDate = getCutOffPeriodEndBefore26ISO(resignDate);

  const store = loadManpowerScheduleStore(norm);
  const nextMonths = { ...store.months };

  const clearResignRange = (startISO: string, endISO: string) => {
    forEachIsoDateInclusive(startISO, endISO, (monthKey, dayStr) => {
      const existingMonth = nextMonths[monthKey];
      if (!existingMonth || !existingMonth[staffKey]) return;
      if (!isResignShiftCode(existingMonth[staffKey][dayStr])) return;
      const monthMap = { ...existingMonth };
      const staffMap = { ...monthMap[staffKey] };
      delete staffMap[dayStr];
      if (Object.keys(staffMap).length > 0) {
        monthMap[staffKey] = staffMap;
      } else {
        delete monthMap[staffKey];
      }
      nextMonths[monthKey] = monthMap;
    });
  };

  // Clear previous resign range if user updates the resign date
  const prevRec = store.resigns?.[staffKey];
  if (prevRec?.resignDate) {
    clearResignRange(
      prevRec.resignDate,
      getCutOffPeriodEndBefore26ISO(prevRec.resignDate),
    );
  }

  // Mark every day from resignDate through the end of that cut-off period (25th) as 'R'
  forEachIsoDateInclusive(resignDate, cutOffEndDate, (monthKey, dayStr) => {
    const monthMap = { ...(nextMonths[monthKey] ?? {}) };
    const staffMap = { ...(monthMap[staffKey] ?? {}) };
    staffMap[dayStr] = 'R';
    monthMap[staffKey] = staffMap;
    nextMonths[monthKey] = monthMap;
  });

  const nextResigns = { ...(store.resigns ?? {}) };
  nextResigns[staffKey] = {
    staffKey,
    staffName: params.staffName.trim(),
    ...(params.position ? { position: params.position.trim() } : {}),
    ...(params.department ? { department: params.department.trim() } : {}),
    resignDate,
    effectiveReduceDate,
    reason: params.reason.trim() || '-',
    recordedAt: Date.now(),
  };

  persistManpowerScheduleStore(norm, {
    ...store,
    months: nextMonths,
    resigns: nextResigns,
  });
}

export function removeStaffResign(outlet: string, staffNameOrKey: string): void {
  const norm = normalizeOutlet(outlet);
  const staffKey = makeStaffScheduleKey(staffNameOrKey);
  if (!norm || !staffKey) return;
  const store = loadManpowerScheduleStore(norm);
  const existing = store.resigns?.[staffKey];
  if (!existing) return;

  const nextResigns = { ...(store.resigns ?? {}) };
  delete nextResigns[staffKey];

  const nextMonths = { ...store.months };
  const cutOffEndDate = getCutOffPeriodEndBefore26ISO(existing.resignDate);
  forEachIsoDateInclusive(existing.resignDate, cutOffEndDate, (monthKey, dayStr) => {
    const existingMonth = nextMonths[monthKey];
    if (!existingMonth || !existingMonth[staffKey]) return;
    if (!isResignShiftCode(existingMonth[staffKey][dayStr])) return;
    const monthMap = { ...existingMonth };
    const staffMap = { ...monthMap[staffKey] };
    delete staffMap[dayStr];
    if (Object.keys(staffMap).length > 0) {
      monthMap[staffKey] = staffMap;
    } else {
      delete monthMap[staffKey];
    }
    nextMonths[monthKey] = monthMap;
  });

  persistManpowerScheduleStore(norm, {
    ...store,
    months: nextMonths,
    resigns: nextResigns,
  });
}

function persistManpowerScheduleStore(
  outlet: string,
  store: ManpowerScheduleStore,
): void {
  const norm = normalizeOutlet(outlet);
  const key = getManpowerScheduleStorageKey(norm);
  if (!key || !norm) return;
  const stamped: ManpowerScheduleStore = {
    ...store,
    updatedAt: Date.now(),
  };
  try {
    localStorage.setItem(key, JSON.stringify(stamped));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event(MANPOWER_SCHEDULE_UPDATED_EVENT));
    }
    void syncLocalObjectStoreToCloud('manpowerSchedule', key, norm);
  } catch {
    // Ignore storage errors
  }
}

export function setManpowerScheduleCell(
  outlet: string,
  monthKey: string,
  staffName: string,
  day: number,
  code: string,
): void {
  const norm = normalizeOutlet(outlet);
  const staffKey = makeStaffScheduleKey(staffName);
  if (!norm || !monthKey || !staffKey || day < 1 || day > 31) return;

  const store = loadManpowerScheduleStore(norm);
  const monthMap = { ...(store.months[monthKey] ?? {}) };
  const staffMap = { ...(monthMap[staffKey] ?? {}) };
  const cleanCode = code.trim().toUpperCase();

  if (cleanCode) {
    staffMap[String(day)] = cleanCode;
  } else {
    delete staffMap[String(day)];
  }

  if (Object.keys(staffMap).length > 0) {
    monthMap[staffKey] = staffMap;
  } else {
    delete monthMap[staffKey];
  }

  persistManpowerScheduleStore(norm, {
    ...store,
    months: {
      ...store.months,
      [monthKey]: monthMap,
    },
  });
}

export function clearManpowerScheduleMonth(
  outlet: string,
  monthKey: string,
): void {
  const norm = normalizeOutlet(outlet);
  if (!norm || !monthKey) return;
  const store = loadManpowerScheduleStore(norm);
  const nextMonths = { ...store.months };
  delete nextMonths[monthKey];
  persistManpowerScheduleStore(norm, {
    ...store,
    months: nextMonths,
  });
}

export interface WorkingScheduleWaStaffItem {
  role: string;
  jabatan: string;
  code: string;
}

export interface WorkingScheduleWaOutletBlock {
  outlet: string;
  inchargeStaff: WorkingScheduleWaStaffItem[];
  offCount: number;
  sickCount?: number;
  izinCount?: number;
  alfaCount?: number;
  resignCount?: number;
}

const MONTH_NAME_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

const WEEKDAY_NAME_ID = [
  'Minggu',
  'Senin',
  'Selasa',
  'Rabu',
  'Kamis',
  'Jumat',
  'Sabtu',
];

export function formatWaScheduleDateID(isoDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec((isoDate ?? '').trim());
  const dt = match
    ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
    : new Date();
  const day = dt.getDate();
  const month = MONTH_NAME_ID[dt.getMonth()] ?? '';
  const year = dt.getFullYear();
  const weekday = WEEKDAY_NAME_ID[dt.getDay()] ?? '';
  return `${day} ${month} ${year} / ${weekday}`;
}

export function isCasualPosition(role?: string, jabatan?: string): boolean {
  const combined = `${role ?? ''} ${jabatan ?? ''}`;
  return /\b(casual|daily\s*worker|dw|part\s*time|freelance)\b/i.test(combined);
}

function getWaDepartmentSortRank(label: string): number {
  const lower = label.trim().toLowerCase();
  if (lower.includes('leader')) return 1;
  if (lower.includes('checker')) return 2;
  if (lower.includes('cashier') || lower.includes('kasir')) return 3;
  if (lower.includes('greeter') || lower.includes('host')) return 4;
  if (lower.includes('service') || lower.includes('server')) return 5;
  if (
    /\b(casual|daily\s*worker|dw|part\s*time|freelance)\b/.test(lower)
  ) {
    return 99;
  }
  return 10;
}

function formatDepartmentLabel(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed || trimmed === '-') return 'Other';
  if (trimmed === trimmed.toUpperCase()) {
    return trimmed
      .toLowerCase()
      .replace(/\b\w/g, (ch) => ch.toUpperCase());
  }
  return trimmed;
}

function resolveWaDepartmentLabel(role: string, jabatan: string): string {
  if (isCasualPosition(role, jabatan)) {
    return 'Casual';
  }
  return formatDepartmentLabel(role);
}

function formatWaShiftTimeLabel(code: string): string {
  const def = getScheduleCodeDef(code);
  const raw = def?.time ?? code;
  return raw.replace(/^0(?=\d\.)/, '');
}

export function buildWorkingScheduleWaText(params: {
  dateISO: string;
  outletBlocks: WorkingScheduleWaOutletBlock[];
}): string {
  const { dateISO, outletBlocks } = params;
  const dateLine = formatWaScheduleDateID(dateISO);

  let regularInCharge = 0;
  let casualCount = 0;
  let offCount = 0;
  let sickCount = 0;
  let izinCount = 0;
  let alfaCount = 0;
  let resignCount = 0;

  for (const block of outletBlocks) {
    offCount += block.offCount;
    sickCount += block.sickCount ?? 0;
    izinCount += block.izinCount ?? 0;
    alfaCount += block.alfaCount ?? 0;
    resignCount += block.resignCount ?? 0;
    for (const s of block.inchargeStaff) {
      if (isCasualPosition(s.role, s.jabatan)) {
        casualCount += 1;
      } else {
        regularInCharge += 1;
      }
    }
  }

  const totalMp = regularInCharge + casualCount;

  const lines: string[] = [
    '*WORKING SCHEDULE*',
    dateLine,
    `*STAFF IN CHARGE* : ${regularInCharge > 0 ? regularInCharge : '-'}`,
    `*STAFF DAY OFF* : ${offCount > 0 ? offCount : '-'}`,
  ];

  if (sickCount > 0) {
    lines.push(`*STAFF SICK* : ${sickCount}`);
  }
  if (izinCount > 0) {
    lines.push(`*STAFF IZIN* : ${izinCount}`);
  }
  if (alfaCount > 0) {
    lines.push(`*STAFF ALFA* : ${alfaCount}`);
  }
  if (resignCount > 0) {
    lines.push(`*STAFF RESIGN* : ${resignCount}`);
  }

  lines.push(
    `*CASUAL* : ${casualCount > 0 ? casualCount : '-'}`,
    `*TOTAL MP* : ${totalMp > 0 ? totalMp : '-'}`,
  );

  const blocksToRender =
    outletBlocks.length === 1
      ? outletBlocks
      : outletBlocks.filter((b) => b.inchargeStaff.length > 0);

  for (const block of blocksToRender) {
    lines.push('', `*${block.outlet.trim().toUpperCase()}*`);

    if (block.inchargeStaff.length === 0) {
      lines.push('', 'Belum ada jadwal shift');
      continue;
    }

    for (const shiftDef of SCHEDULE_SHIFT_CODES) {
      const shiftStaff = block.inchargeStaff.filter(
        (s) => (getScheduleCodeDef(s.code)?.code ?? s.code.trim().toUpperCase()) === shiftDef.code,
      );
      if (shiftStaff.length === 0) continue;

      const timeLabel = formatWaShiftTimeLabel(shiftDef.code);
      lines.push('', `*${timeLabel} : ${shiftStaff.length} Orang*`);

      const countsByDept = new Map<string, { label: string; count: number }>();
      for (const member of shiftStaff) {
        const label = resolveWaDepartmentLabel(member.role, member.jabatan);
        const key = label.toLowerCase();
        const existing = countsByDept.get(key);
        if (existing) {
          existing.count += 1;
        } else {
          countsByDept.set(key, { label, count: 1 });
        }
      }

      const sortedDepts = Array.from(countsByDept.values()).sort(
        (a, b) =>
          getWaDepartmentSortRank(a.label) - getWaDepartmentSortRank(b.label) ||
          a.label.localeCompare(b.label),
      );

      for (const dept of sortedDepts) {
        lines.push(`* ${dept.count} ${dept.label}`);
      }
    }
  }

  lines.push('', 'Terimakasih 🙏🏻');
  return lines.join('\n');
}

