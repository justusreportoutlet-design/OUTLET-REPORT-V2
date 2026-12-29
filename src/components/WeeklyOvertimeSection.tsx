import { useEffect, useMemo, useState } from 'react';
import { Check, Coins, Pencil } from 'lucide-react';
import { getManpowerTotalStaff } from './ManpowerTableSection';
import {
  computeAnalytics,
  getActiveSessionUser,
  loadAllSubmissions,
} from '../utils/analytics';
import { syncLocalObjectStoreToCloud } from '../utils/cloudSync';

export interface OvertimeWeekEntry {
  label: string;
  range: string;
  service: number;
  bar: number;
  kitchen: number;
  budget: number;
  note: string;
  updatedByName?: string;
  updatedByRole?: string;
}

export interface OvertimePayload {
  rate: number;
  weeks: OvertimeWeekEntry[];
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

function buildCutOffRanges(now: Date = new Date()): Array<{ label: string; range: string }> {
  const day = now.getDate();
  const baseYear = now.getFullYear();
  const baseMonth = now.getMonth();

  // Cut-off 26 - 25: if today >= 26, active period is 26 current month - 25 next month;
  // otherwise 26 previous month - 25 current month.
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
  };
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

function createDefaultOvertime(now: Date = new Date()): OvertimePayload {
  return {
    rate: 0,
    weeks: buildCutOffRanges(now).map((r) => ({
      label: r.label,
      range: r.range,
      service: 0,
      bar: 0,
      kitchen: 0,
      budget: 0,
      note: '',
    })),
  };
}

function loadOvertimeData(outlet?: string, now: Date = new Date()): OvertimePayload {
  const defaultRanges = buildCutOffRanges(now);
  try {
    const raw = localStorage.getItem(getOvertimeStorageKey(outlet));
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<OvertimePayload>;
      if (parsed && Array.isArray(parsed.weeks)) {
        const normalized: OvertimePayload = {
          rate: Number(parsed.rate) || 0,
          updatedByName: parsed.updatedByName,
          updatedByRole: parsed.updatedByRole,
          weeks: defaultRanges.map((def, idx) => {
            const w = parsed.weeks?.[idx];
            return {
              label: w?.label || def.label,
              range: def.range,
              service: Number(w?.service) || 0,
              bar: Number(w?.bar) || 0,
              kitchen: Number(w?.kitchen) || 0,
              budget: Number(w?.budget) || 0,
              note: w?.note ?? '',
              updatedByName: w?.updatedByName,
              updatedByRole: w?.updatedByRole,
            };
          }),
        };
        if (typeof window !== 'undefined') {
          window._overtime = normalized;
        }
        return normalized;
      }
    }
  } catch {
    // Ignore storage read errors
  }

  if (typeof window !== 'undefined' && window._overtime?.weeks?.length) {
    return {
      rate: Number(window._overtime.rate) || 0,
      updatedByName: window._overtime.updatedByName,
      updatedByRole: window._overtime.updatedByRole,
      weeks: defaultRanges.map((def, idx) => {
        const w = window._overtime?.weeks?.[idx];
        return {
          label: w?.label || def.label,
          range: def.range,
          service: Number(w?.service) || 0,
          bar: Number(w?.bar) || 0,
          kitchen: Number(w?.kitchen) || 0,
          budget: Number(w?.budget) || 0,
          note: w?.note ?? '',
          updatedByName: w?.updatedByName,
          updatedByRole: w?.updatedByRole,
        };
      }),
    };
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
  const defaultRanges = buildCutOffRanges(now);
  const normalized = outlet.trim();
  if (!normalized) return createDefaultOvertime(now);
  try {
    const raw = localStorage.getItem(`overtime_${normalized}`);
    if (!raw) return createDefaultOvertime(now);
    const parsed = JSON.parse(raw) as Partial<OvertimePayload>;
    if (!parsed || !Array.isArray(parsed.weeks)) {
      return createDefaultOvertime(now);
    }
    return {
      rate: Number(parsed.rate) || 0,
      updatedByName: parsed.updatedByName,
      updatedByRole: parsed.updatedByRole,
      weeks: defaultRanges.map((def, idx) => {
        const w = parsed.weeks?.[idx];
        return {
          label: w?.label || def.label,
          range: def.range,
          service: Number(w?.service) || 0,
          bar: Number(w?.bar) || 0,
          kitchen: Number(w?.kitchen) || 0,
          budget: Number(w?.budget) || 0,
          note: w?.note ?? '',
          updatedByName: w?.updatedByName,
          updatedByRole: w?.updatedByRole,
        };
      }),
    };
  } catch {
    return createDefaultOvertime(now);
  }
}

export function saveOvertimeRateAndBudgetForOutlet(
  outlet: string,
  rate: number,
  weeklyBudgets?: number[],
  now: Date = new Date(),
): OvertimePayload {
  const cleanOutlet = outlet.trim();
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
    persistOvertimeData(payload, cleanOutlet);
  }
  return payload;
}

function persistOvertimeData(data: OvertimePayload, outlet?: string): void {
  if (typeof window !== 'undefined') {
    window._overtime = data;
  }
  try {
    const key = getOvertimeStorageKey(outlet);
    localStorage.setItem(key, JSON.stringify(data));
    window.dispatchEvent(new Event('overtime-updated'));
    void syncLocalObjectStoreToCloud('overtime', key, outlet);
  } catch {
    // Ignore storage write errors
  }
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
  const now = useMemo(() => new Date(), []);
  const [data, setData] = useState<OvertimePayload>(() =>
    loadOvertimeData(outlet, now),
  );
  const [totalStaff, setTotalStaff] = useState<number>(() =>
    getManpowerTotalStaff(outlet),
  );
  const [showRateModal, setShowRateModal] = useState(false);
  const [rateInput, setRateInput] = useState('0');
  const [editingWeekIdx, setEditingWeekIdx] = useState<number | null>(null);
  const [weekServiceInput, setWeekServiceInput] = useState('0');
  const [weekBarInput, setWeekBarInput] = useState('0');
  const [weekKitchenInput, setWeekKitchenInput] = useState('0');
  const [weekBudgetInput, setWeekBudgetInput] = useState('0');
  const [weekNoteInput, setWeekNoteInput] = useState('');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  useEffect(() => {
    setData(loadOvertimeData(outlet, now));
    setTotalStaff(getManpowerTotalStaff(outlet));
  }, [outlet, now]);

  useEffect(() => {
    const syncOvertime = () => {
      setData(loadOvertimeData(outlet, now));
    };
    const syncManpower = () => {
      setTotalStaff(getManpowerTotalStaff(outlet));
    };
    window.addEventListener('overtime-updated', syncOvertime);
    window.addEventListener('manpower-updated', syncManpower);
    window.addEventListener('storage', syncOvertime);
    window.addEventListener('storage', syncManpower);
    return () => {
      window.removeEventListener('overtime-updated', syncOvertime);
      window.removeEventListener('manpower-updated', syncManpower);
      window.removeEventListener('storage', syncOvertime);
      window.removeEventListener('storage', syncManpower);
    };
  }, [outlet, now]);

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
      return computeAnalytics(loadAllSubmissions(), targetOutlet, now).mtdRevenue;
    } catch {
      return 0;
    }
  }, [outlet, now, mtdRevTick]);

  const weeks = data.weeks ?? [];
  const rate = data.rate || 0;
  const totService = weeks.reduce((s, w) => s + w.service, 0);
  const totBar = weeks.reduce((s, w) => s + w.bar, 0);
  const totKitchen = weeks.reduce((s, w) => s + w.kitchen, 0);
  const totOT = totService + totBar + totKitchen;
  const totBudget = weeks.reduce((s, w) => s + (w.budget || 0), 0);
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
    persistOvertimeData(nextPayload, outlet);
    setShowRateModal(false);
    showStatus('Rate overtime disimpan!');
  };

  const openWeekModal = (idx: number) => {
    const w = weeks[idx];
    if (!w) return;
    setEditingWeekIdx(idx);
    setWeekServiceInput(String(w.service || 0));
    setWeekBarInput(String(w.bar || 0));
    setWeekKitchenInput(String(w.kitchen || 0));
    setWeekBudgetInput(String(w.budget || 0));
    setWeekNoteInput(w.note ?? '');
  };

  const handleSaveWeek = () => {
    if (editingWeekIdx === null) return;
    const parseVal = (raw: string) => {
      const n = Number(raw);
      return !Number.isNaN(n) && n >= 0 ? n : 0;
    };
    const activeUser = getActiveSessionUser();

    const nextWeeks = weeks.map((w, idx) =>
      idx === editingWeekIdx
        ? {
            ...w,
            service: parseVal(weekServiceInput),
            bar: parseVal(weekBarInput),
            kitchen: parseVal(weekKitchenInput),
            budget: Math.round(parseVal(weekBudgetInput)),
            note: weekNoteInput.trim(),
            ...(activeUser.name ? { updatedByName: activeUser.name } : {}),
            ...(activeUser.role ? { updatedByRole: activeUser.role } : {}),
          }
        : { ...w },
    );

    const nextPayload: OvertimePayload = {
      ...data,
      weeks: nextWeeks,
      ...(activeUser.name ? { updatedByName: activeUser.name } : {}),
      ...(activeUser.role ? { updatedByRole: activeUser.role } : {}),
    };
    setData(nextPayload);
    persistOvertimeData(nextPayload, outlet);
    setEditingWeekIdx(null);
    showStatus(`Week ${editingWeekIdx + 1} disimpan!`);
  };

  return (
    <div id="weeklyOvertime" className="space-y-3">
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
            Sesuai jumlah man power outlet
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
            Rasio: Total Jam ÷ Total Staff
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
              📋 TABEL INPUT &amp; REKAP MINGGUAN OVERTIME (CUT OFF 26 – 25 BULAN BERIKUTNYA)
            </b>
            {weeks.length >= 4 && (
              <div className="mt-0.5 text-[11px] text-[#C7D2FE]">
                Periode Cut Off Aktif: {weeks[0].range.split('-')[0].trim()} –{' '}
                {weeks[3].range.split('-')[1]?.trim()}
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
          <table className="w-full min-w-[980px] border-collapse text-center text-xs">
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
                const userDisplay = w.updatedByName || data.updatedByName || '-';

                return (
                  <tr
                    key={w.label}
                    className="border-t border-white/10 text-white"
                  >
                    <td className="px-2.5 py-2.5 font-mono tabular-nums">
                      {i + 1}
                    </td>
                    <td className="px-2.5 py-2.5 text-left whitespace-nowrap">
                      <b className="block text-xs font-extrabold">{w.label}</b>
                      <div className="text-[11px] text-[#C7D2FE]">({w.range})</div>
                    </td>
                    <td className="px-2.5 py-2.5 font-mono tabular-nums">
                      <b className="block">{totalStaff}</b>
                      <div className="font-sans text-[11px] text-[#C7D2FE]">Org</div>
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
              Rate per jam akan otomatis menghitung Estimasi Biaya &amp; Sisa Budget semua minggu.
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
              Periode Cut Off: {weeks[editingWeekIdx].range}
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
