import { useEffect, useMemo, useState } from 'react';
import { OUTLETS } from '../data/menus';
import type { SubmissionRecord } from '../types/report';
import {
  MONTH_NAMES_ID,
  formatDateRangeLabelID,
  getActiveSessionUser,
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
  CLOUD_DATA_UPDATED_EVENT,
  syncLocalArrayStoreToCloud,
} from '../utils/cloudSync';

type GsiAreaKey = 'ALL' | 'JAKARTA' | 'TANGERANG' | 'BEKASI';
type GsiExtraMode = 'NONE' | 'COMPARE' | 'OUTLET';
type GsiScaleKey = 'excellent' | 'good' | 'average' | 'poor' | 'abstain';

interface DataGsiEntry {
  date?: string;
  subject?: string;
  excellent?: number;
  good?: number;
  average?: number;
  poor?: number;
  abstain?: number;
  area?: string;
  outlet?: string;
  submittedByName?: string;
}

interface GsiSubjectMeta {
  rowIdx: number;
  code: 'QOS' | 'QOF' | 'QOB' | 'QOC' | 'AOS' | 'VFM';
  name: string;
  color: string;
}

const GSI_SUBJECTS: readonly GsiSubjectMeta[] = [
  { rowIdx: 0, code: 'QOS', name: 'Quality of Service', color: '#10b981' },
  { rowIdx: 1, code: 'QOF', name: 'Quality of Food', color: '#3b82f6' },
  { rowIdx: 2, code: 'QOB', name: 'Quality of Beverage', color: '#f59e0b' },
  { rowIdx: 3, code: 'QOC', name: 'Quality of Cleanliness', color: '#ec4899' },
  { rowIdx: 4, code: 'AOS', name: 'Attentiveness of Staff', color: '#8b5cf6' },
  { rowIdx: 5, code: 'VFM', name: 'Value for Money', color: '#06b6d4' },
];

const SCALE_KEYS: readonly GsiScaleKey[] = [
  'excellent',
  'good',
  'average',
  'poor',
  'abstain',
];

const SCALE_WEIGHTS: Record<GsiScaleKey, number> = {
  excellent: 4,
  good: 3,
  average: 2,
  poor: 1,
  abstain: 0,
};

const SCALE_CARDS: ReadonlyArray<{
  key: GsiScaleKey;
  label: string;
  skorLabel: string;
  color: string;
  desc: string;
}> = [
  {
    key: 'excellent',
    label: 'EXCELLENT',
    skorLabel: '4',
    color: '#10b981',
    desc: 'Sangat Baik',
  },
  {
    key: 'good',
    label: 'GOOD',
    skorLabel: '3',
    color: '#3b82f6',
    desc: 'Baik',
  },
  {
    key: 'average',
    label: 'AVERAGE',
    skorLabel: '2',
    color: '#f59e0b',
    desc: 'Cukup',
  },
  {
    key: 'poor',
    label: 'POOR',
    skorLabel: '1',
    color: '#ef4444',
    desc: 'Kurang',
  },
  {
    key: 'abstain',
    label: 'ABSTAIN',
    skorLabel: 'N/A',
    color: '#8b5cf6',
    desc: 'Abstain',
  },
];

const AREA_OUTLETS: Record<Exclude<GsiAreaKey, 'ALL'>, readonly string[]> = {
  JAKARTA: ['SH Kemang', 'SH Lebak Bulus', 'SH Cipete'],
  TANGERANG: ['SH The Barn', 'SH Bintaro', 'SH Alam Sutera'],
  BEKASI: ['SH SMB', 'SH Cibubur'],
};

function getOutletArea(outlet?: string): Exclude<GsiAreaKey, 'ALL'> {
  const normalized = (outlet ?? '').trim();
  if (AREA_OUTLETS.JAKARTA.includes(normalized)) return 'JAKARTA';
  if (AREA_OUTLETS.TANGERANG.includes(normalized)) return 'TANGERANG';
  if (AREA_OUTLETS.BEKASI.includes(normalized)) return 'BEKASI';
  return 'TANGERANG';
}

function normalizeArea(rawArea?: string): GsiAreaKey {
  const up = (rawArea ?? '').trim().toUpperCase();
  if (up === 'JAKARTA') return 'JAKARTA';
  if (up === 'TANGERANG' || up === 'TANGGERANG') return 'TANGERANG';
  if (up === 'BEKASI' || up === 'BEKASI & CIBUBUR' || up === 'CIBUBUR') {
    return 'BEKASI';
  }
  return 'ALL';
}

function readDataGsi(): DataGsiEntry[] {
  try {
    const raw = localStorage.getItem('data_gsi');
    if (!raw) return [];
    const parsed = JSON.parse(raw) as DataGsiEntry[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function getPredicate(skor: number, totalResp: number): string {
  if (totalResp <= 0) return 'NO DATA';
  if (skor >= 90) return 'EXCELLENT';
  if (skor >= 80) return 'GOOD';
  if (skor >= 70) return 'AVERAGE';
  if (skor >= 60) return 'POOR';
  return 'ABSTAIN';
}

function getPredicateBadgeStyle(pred: string): {
  bg: string;
  color: string;
} {
  switch (pred) {
    case 'EXCELLENT':
      return { bg: 'rgba(16, 185, 129, 0.18)', color: '#34d399' };
    case 'GOOD':
      return { bg: 'rgba(59, 130, 246, 0.18)', color: '#60a5fa' };
    case 'AVERAGE':
      return { bg: 'rgba(245, 158, 11, 0.18)', color: '#fbbf24' };
    case 'POOR':
      return { bg: 'rgba(239, 68, 68, 0.18)', color: '#f87171' };
    case 'ABSTAIN':
      return { bg: 'rgba(139, 92, 246, 0.18)', color: '#a78bfa' };
    default:
      return { bg: '#1e293b', color: '#94a3b8' };
  }
}

function fmtNum(n: number): string {
  return (n || 0).toLocaleString('id-ID');
}

function fmtPct(part: number, total: number): string {
  return total > 0 ? `${((part / total) * 100).toFixed(1)}%` : '0.0%';
}

interface GsiRegionalReportBoxProps {
  records: SubmissionRecord[];
  outletFilter: string;
  lockOutlet?: boolean;
  period: EyeReportPeriod;
  dateFilter: string;
  dateRange: ReportDateRange | null;
  now: Date;
}

type CountsByScale = Record<GsiScaleKey, number>;

function createEmptyCounts(): CountsByScale {
  return { excellent: 0, good: 0, average: 0, poor: 0, abstain: 0 };
}

export function GsiRegionalReportBox({
  records,
  outletFilter,
  lockOutlet = false,
  period,
  dateFilter,
  dateRange,
  now,
}: GsiRegionalReportBoxProps) {
  const [gsiArea, setGsiArea] = useState<GsiAreaKey>('ALL');
  const [extraMode, setExtraMode] = useState<GsiExtraMode>('NONE');
  const [dataVersion, setDataVersion] = useState(0);

  // Inline quick-input modal state (replaces window.prompt for iframe safety)
  const [inputOpen, setInputOpen] = useState(false);
  const [inSubject, setInSubject] = useState<GsiSubjectMeta['code']>('QOS');
  const [inDate, setInDate] = useState(() => getTodayDateISO(now));
  const [inOutlet, setInOutlet] = useState(() => outletFilter || '');
  const [inExcellent, setInExcellent] = useState('0');
  const [inGood, setInGood] = useState('0');
  const [inAverage, setInAverage] = useState('0');
  const [inPoor, setInPoor] = useState('0');
  const [inAbstain, setInAbstain] = useState('0');

  const isOutletLocked = Boolean(lockOutlet && outletFilter.trim());
  const effectiveArea: GsiAreaKey = isOutletLocked ? 'ALL' : gsiArea;
  const effectiveToday = useMemo(
    () => resolveEffectiveTodayDate(now, dateRange, dateFilter),
    [now, dateRange, dateFilter],
  );

  useEffect(() => {
    if (isOutletLocked) {
      setInOutlet(outletFilter);
      setExtraMode('NONE');
      setGsiArea('ALL');
    }
  }, [isOutletLocked, outletFilter]);

  const periodLabel = useMemo(() => {
    if (dateRange) {
      return formatDateRangeLabelID(dateRange).toUpperCase();
    }
    if (dateFilter) {
      const parsed = new Date(`${dateFilter}T00:00:00`);
      if (!Number.isNaN(parsed.getTime())) {
        return parsed
          .toLocaleDateString('id-ID', {
            day: 'numeric',
            month: 'long',
            year: 'numeric',
          })
          .toUpperCase();
      }
      return dateFilter.toUpperCase();
    }
    if (period === 'bulanan') {
      return now
        .toLocaleString('id-ID', { month: 'long', year: 'numeric' })
        .toUpperCase();
    }
    return getReportPeriodBadgeText(period, now).toUpperCase();
  }, [dateRange, dateFilter, period, now]);

  const matchesActiveTimeframe = useMemo(() => {
    return (recDate?: string) => {
      if (!recDate) return false;
      if (dateRange) return matchesReportDateRange(recDate, dateRange);
      if (dateFilter) return recDate === dateFilter;
      return matchesReportPeriod(recDate, period, effectiveToday);
    };
  }, [dateRange, dateFilter, period, effectiveToday]);

  const gsiV2Records = useMemo(
    () =>
      records.filter(
        (r) =>
          r.menu === 'gsi' &&
          Boolean(r.matrix?.values) &&
          matchesActiveTimeframe(r.date),
      ),
    [records, matchesActiveTimeframe],
  );

  useEffect(() => {
    const onCloudUpdated = () => setDataVersion((v) => v + 1);
    window.addEventListener(CLOUD_DATA_UPDATED_EVENT, onCloudUpdated);
    return () => window.removeEventListener(CLOUD_DATA_UPDATED_EVENT, onCloudUpdated);
  }, []);

  const dataGsiEntries = useMemo(() => {
    void dataVersion;
    return readDataGsi().filter((x) => matchesActiveTimeframe(x.date));
  }, [dataVersion, matchesActiveTimeframe]);

  const computeSubjectRows = (targetArea: GsiAreaKey, targetOutlet?: string) => {
    const map = new Map<GsiSubjectMeta['code'], CountsByScale>();
    for (const s of GSI_SUBJECTS) {
      map.set(s.code, createEmptyCounts());
    }

    for (const rec of gsiV2Records) {
      const recOutlet = (rec.outlet ?? '').trim();
      if (targetOutlet && recOutlet !== targetOutlet) continue;
      if (!targetOutlet && outletFilter && recOutlet !== outletFilter) continue;
      if (targetArea !== 'ALL' && getOutletArea(recOutlet) !== targetArea) {
        continue;
      }

      const matrixVals = rec.matrix?.values ?? [];
      for (const s of GSI_SUBJECTS) {
        const row = matrixVals[s.rowIdx];
        if (!row) continue;
        const target = map.get(s.code)!;
        target.excellent += Number(row[0] ?? 0) || 0;
        target.good += Number(row[1] ?? 0) || 0;
        target.average += Number(row[2] ?? 0) || 0;
        target.poor += Number(row[3] ?? 0) || 0;
        target.abstain += Number(row[4] ?? 0) || 0;
      }
    }

    for (const item of dataGsiEntries) {
      const subj = (item.subject ?? '').trim().toUpperCase() as GsiSubjectMeta['code'];
      const target = map.get(subj);
      if (!target) continue;

      const itemOutlet = (item.outlet ?? '').trim();
      if (targetOutlet) {
        if (itemOutlet !== targetOutlet) continue;
      } else if (outletFilter) {
        if (itemOutlet !== outletFilter) continue;
      }

      if (targetArea !== 'ALL') {
        const resolvedArea = itemOutlet
          ? getOutletArea(itemOutlet)
          : normalizeArea(item.area);
        if (resolvedArea !== targetArea) continue;
      }

      target.excellent += Number(item.excellent ?? 0) || 0;
      target.good += Number(item.good ?? 0) || 0;
      target.average += Number(item.average ?? 0) || 0;
      target.poor += Number(item.poor ?? 0) || 0;
      target.abstain += Number(item.abstain ?? 0) || 0;
    }

    const rows = GSI_SUBJECTS.map((s, idx) => {
      const d = map.get(s.code)!;
      const totalResp = SCALE_KEYS.reduce((acc, k) => acc + d[k], 0);
      const totalPoin = SCALE_KEYS.reduce(
        (acc, k) => acc + d[k] * SCALE_WEIGHTS[k],
        0,
      );
      const skor = totalResp > 0 ? (totalPoin / (totalResp * 4)) * 100 : 0;
      const pred = getPredicate(skor, totalResp);
      return {
        idx,
        s,
        d,
        totalResp,
        totalPoin,
        skor,
        pred,
      };
    });

    const totResp = rows.reduce((a, r) => a + r.totalResp, 0);
    const totPoin = rows.reduce((a, r) => a + r.totalPoin, 0);
    const avgSkor = totResp > 0 ? (totPoin / (totResp * 4)) * 100 : 0;

    return { rows, totResp, totPoin, avgSkor };
  };

  const { rows, totResp, totPoin, avgSkor } = useMemo(
    () => computeSubjectRows(effectiveArea),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [effectiveArea, outletFilter, gsiV2Records, dataGsiEntries],
  );

  const areaComparison = useMemo(() => {
    if (extraMode !== 'COMPARE') return [];
    const areas: Array<{ key: Exclude<GsiAreaKey, 'ALL'>; label: string }> = [
      { key: 'JAKARTA', label: '📍 JAKARTA' },
      { key: 'TANGERANG', label: '📍 TANGERANG' },
      { key: 'BEKASI', label: '📍 BEKASI & CIBUBUR' },
    ];
    return areas.map((area) => {
      const summary = computeSubjectRows(area.key);
      const scaleSums = SCALE_KEYS.reduce(
        (acc, k) => {
          acc[k] = summary.rows.reduce((s, r) => s + r.d[k], 0);
          return acc;
        },
        createEmptyCounts(),
      );
      return {
        ...area,
        ...summary,
        scaleSums,
        pred: getPredicate(summary.avgSkor, summary.totResp),
      };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [extraMode, gsiV2Records, dataGsiEntries, outletFilter]);

  const outletComparison = useMemo(() => {
    if (extraMode !== 'OUTLET') return [];
    return OUTLETS.map((outletName) => {
      const summary = computeSubjectRows('ALL', outletName);
      return {
        outletName,
        area: getOutletArea(outletName),
        totResp: summary.totResp,
        totPoin: summary.totPoin,
        avgSkor: summary.avgSkor,
        pred: getPredicate(summary.avgSkor, summary.totResp),
      };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [extraMode, gsiV2Records, dataGsiEntries]);

  const handleSaveInlineGsi = (e: React.FormEvent) => {
    e.preventDefault();
    const activeUser = getActiveSessionUser();
    const entry: DataGsiEntry = {
      date: inDate || getTodayDateISO(now),
      subject: inSubject,
      excellent: Math.max(0, Number(inExcellent) || 0),
      good: Math.max(0, Number(inGood) || 0),
      average: Math.max(0, Number(inAverage) || 0),
      poor: Math.max(0, Number(inPoor) || 0),
      abstain: Math.max(0, Number(inAbstain) || 0),
      area: inOutlet ? getOutletArea(inOutlet) : gsiArea,
      ...(inOutlet ? { outlet: inOutlet } : {}),
      ...(activeUser.name ? { submittedByName: activeUser.name } : {}),
    };

    try {
      const all = readDataGsi();
      const idx = all.findIndex(
        (x) =>
          x.date === entry.date &&
          (x.subject ?? '').toUpperCase() === entry.subject &&
          (x.outlet ?? '') === (entry.outlet ?? '') &&
          (x.area ?? 'ALL') === (entry.area ?? 'ALL'),
      );
      if (idx >= 0) {
        all[idx] = entry;
      } else {
        all.push(entry);
      }
      localStorage.setItem('data_gsi', JSON.stringify(all));
      setDataVersion((v) => v + 1);
      void syncLocalArrayStoreToCloud('data_gsi', inOutlet || outletFilter);
    } catch {
      // Ignore storage write errors
    }

    setInputOpen(false);
    setInExcellent('0');
    setInGood('0');
    setInAverage('0');
    setInPoor('0');
    setInAbstain('0');
  };

  const scaleTotals = useMemo(() => {
    return SCALE_KEYS.reduce(
      (acc, k) => {
        acc[k] = rows.reduce((sum, r) => sum + r.d[k], 0);
        return acc;
      },
      createEmptyCounts(),
    );
  }, [rows]);

  const contributingUsers = useMemo(() => {
    const names = new Set<string>();
    for (const rec of gsiV2Records) {
      const recOutlet = (rec.outlet ?? '').trim();
      if (outletFilter && recOutlet !== outletFilter) continue;
      if (effectiveArea !== 'ALL' && getOutletArea(recOutlet) !== effectiveArea) continue;
      if (rec.submittedByName?.trim()) names.add(rec.submittedByName.trim());
    }
    for (const item of dataGsiEntries) {
      const itemOutlet = (item.outlet ?? '').trim();
      if (outletFilter && itemOutlet !== outletFilter) continue;
      if (effectiveArea !== 'ALL') {
        const resolvedArea = itemOutlet ? getOutletArea(itemOutlet) : normalizeArea(item.area);
        if (resolvedArea !== effectiveArea) continue;
      }
      if (item.submittedByName?.trim()) names.add(item.submittedByName.trim());
    }
    return Array.from(names);
  }, [gsiV2Records, dataGsiEntries, outletFilter, effectiveArea]);

  const computeCountsSummaryForSubset = (
    v2Sub: SubmissionRecord[],
    gsiSub: DataGsiEntry[],
  ) => {
    const counts = createEmptyCounts();
    for (const rec of v2Sub) {
      const recOutlet = (rec.outlet ?? '').trim();
      if (outletFilter && recOutlet !== outletFilter) continue;
      if (effectiveArea !== 'ALL' && getOutletArea(recOutlet) !== effectiveArea) continue;
      for (const row of rec.matrix?.values ?? []) {
        counts.excellent += Number(row?.[0] ?? 0) || 0;
        counts.good += Number(row?.[1] ?? 0) || 0;
        counts.average += Number(row?.[2] ?? 0) || 0;
        counts.poor += Number(row?.[3] ?? 0) || 0;
        counts.abstain += Number(row?.[4] ?? 0) || 0;
      }
    }
    for (const item of gsiSub) {
      const itemOutlet = (item.outlet ?? '').trim();
      if (outletFilter && itemOutlet !== outletFilter) continue;
      if (effectiveArea !== 'ALL') {
        const resolvedArea = itemOutlet ? getOutletArea(itemOutlet) : normalizeArea(item.area);
        if (resolvedArea !== effectiveArea) continue;
      }
      counts.excellent += Number(item.excellent ?? 0) || 0;
      counts.good += Number(item.good ?? 0) || 0;
      counts.average += Number(item.average ?? 0) || 0;
      counts.poor += Number(item.poor ?? 0) || 0;
      counts.abstain += Number(item.abstain ?? 0) || 0;
    }
    const resp = SCALE_KEYS.reduce((a, k) => a + counts[k], 0);
    const poin = SCALE_KEYS.reduce((a, k) => a + counts[k] * SCALE_WEIGHTS[k], 0);
    const skor = resp > 0 ? (poin / (resp * 4)) * 100 : 0;
    return { counts, resp, poin, skor, pred: getPredicate(skor, resp) };
  };

  const dailyBreakdown = useMemo(() => {
    if (dateRange || dateFilter || (period !== 'harian' && period !== 'bulanan')) return [];
    const yr = effectiveToday.getFullYear();
    const mo = effectiveToday.getMonth();
    const monthPrefix = `${yr}-${String(mo + 1).padStart(2, '0')}`;
    const daysInMonth = new Date(yr, mo + 1, 0).getDate();
    const maxDay = period === 'harian' ? Math.max(1, effectiveToday.getDate()) : daysInMonth;
    const mShort = effectiveToday.toLocaleString('id-ID', { month: 'short' });
    const rowsList = [];
    for (let d = 1; d <= maxDay; d++) {
      const dateISO = `${monthPrefix}-${String(d).padStart(2, '0')}`;
      const v2Sub = gsiV2Records.filter((r) => r.date === dateISO);
      const gsiSub = dataGsiEntries.filter((x) => x.date === dateISO);
      rowsList.push({
        dateISO,
        dayLabel: `${d} ${mShort}`,
        ...computeCountsSummaryForSubset(v2Sub, gsiSub),
      });
    }
    return rowsList;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dateRange, dateFilter, period, effectiveToday, gsiV2Records, dataGsiEntries, outletFilter, effectiveArea]);

  const weeklyBreakdown = useMemo(() => {
    if (dateRange || dateFilter || period !== 'mingguan') return [];
    return getMonthWeekRanges(effectiveToday).map((wk) => {
      const v2Sub = gsiV2Records.filter((r) => getMonthWeekNumber(r.date) === wk.weekNum);
      const gsiSub = dataGsiEntries.filter((x) => getMonthWeekNumber(x.date) === wk.weekNum);
      return {
        ...wk,
        ...computeCountsSummaryForSubset(v2Sub, gsiSub),
      };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dateRange, dateFilter, period, effectiveToday, gsiV2Records, dataGsiEntries, outletFilter, effectiveArea]);

  const yearlyBreakdown = useMemo(() => {
    if (dateRange || dateFilter || period !== 'tahunan') return [];
    const yr = String(effectiveToday.getFullYear());
    return MONTH_NAMES_ID.map((monthName, mIdx) => {
      const prefix = `${yr}-${String(mIdx + 1).padStart(2, '0')}`;
      const v2Sub = gsiV2Records.filter((r) => r.date?.startsWith(prefix));
      const gsiSub = dataGsiEntries.filter((x) => x.date?.startsWith(prefix));
      return {
        monthName,
        ...computeCountsSummaryForSubset(v2Sub, gsiSub),
      };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dateRange, dateFilter, period, effectiveToday, gsiV2Records, dataGsiEntries, outletFilter, effectiveArea]);

  return (
    <div
      id="gsiReportBox"
      data-page="gsi"
      className="mb-5 rounded-[18px] bg-[#0f172a] p-4 text-white shadow-md sm:p-5"
    >
      {/* Top Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-sm font-extrabold tracking-wide text-[#fbbf24] sm:text-base">
            📊 {isOutletLocked ? `REKAPAN NILAI GSI — ${outletFilter.toUpperCase()}` : 'REKAPAN TOTAL NILAI GSI REGIONAL'} ({periodLabel})
          </h3>
          <p className="mt-1 text-[11px] text-slate-400">
            Total akumulasi respon kuesioner berdasarkan skala penilaian Excellent, Good, Average, Poor, dan Abstain
          </p>
          {contributingUsers.length > 0 && (
            <p className="mt-1 text-[11px] font-semibold text-emerald-300">
              Diinput oleh: {contributingUsers.join(', ')}
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={() => setInputOpen((prev) => !prev)}
          className="inline-flex items-center gap-2 rounded-full border border-slate-700 bg-[#0f172a] px-3.5 py-2 text-xs font-bold text-white transition-colors hover:border-slate-500 hover:bg-slate-800"
        >
          <span>TOTAL SKOR NILAI</span>
          <span className="text-[#fbbf24]">●</span>
          <span className="text-slate-300">Respon Nilai</span>
        </button>
      </div>

      {/* Inline Quick Input Panel (opens on click) */}
      {inputOpen && (
        <form
          onSubmit={handleSaveInlineGsi}
          className="mt-4 rounded-xl border border-slate-700 bg-[#020617] p-4"
        >
          <div className="mb-3 flex items-center justify-between">
            <span className="text-xs font-extrabold tracking-wide text-[#fbbf24] uppercase">
              + INPUT / UPDATE RESPON GSI
            </span>
            <button
              type="button"
              onClick={() => setInputOpen(false)}
              className="rounded-lg px-2 py-1 text-xs font-bold text-slate-400 hover:bg-slate-800 hover:text-white"
            >
              TUTUP
            </button>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-[11px] font-bold text-slate-300">
                Subject GSI
              </label>
              <select
                value={inSubject}
                onChange={(e) =>
                  setInSubject(e.target.value as GsiSubjectMeta['code'])
                }
                className="w-full rounded-lg border border-slate-700 bg-[#0f172a] px-3 py-2 text-xs font-bold text-white focus:border-emerald-500 focus:outline-none"
              >
                {GSI_SUBJECTS.map((s) => (
                  <option key={s.code} value={s.code}>
                    {s.code} — {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-bold text-slate-300">
                Outlet {isOutletLocked ? '(Terkunci)' : '(Opsional)'}
              </label>
              <select
                value={inOutlet}
                disabled={isOutletLocked}
                onChange={(e) => setInOutlet(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-[#0f172a] px-3 py-2 text-xs font-bold text-white focus:border-emerald-500 focus:outline-none disabled:opacity-75"
              >
                {!isOutletLocked && (
                  <option value="">-- Sesuai Regional ({gsiArea}) --</option>
                )}
                {OUTLETS.map((o) => (
                  <option key={o} value={o}>
                    {o}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-bold text-slate-300">
                Tanggal
              </label>
              <input
                type="date"
                value={inDate}
                onChange={(e) => setInDate(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-[#0f172a] px-3 py-2 text-xs font-bold text-white focus:border-emerald-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-5">
            {[
              { label: 'EXCELLENT (4)', val: inExcellent, set: setInExcellent, color: '#10b981' },
              { label: 'GOOD (3)', val: inGood, set: setInGood, color: '#3b82f6' },
              { label: 'AVERAGE (2)', val: inAverage, set: setInAverage, color: '#f59e0b' },
              { label: 'POOR (1)', val: inPoor, set: setInPoor, color: '#ef4444' },
              { label: 'ABSTAIN (0)', val: inAbstain, set: setInAbstain, color: '#8b5cf6' },
            ].map((fld) => (
              <div key={fld.label}>
                <label
                  className="mb-1 block text-[10px] font-extrabold"
                  style={{ color: fld.color }}
                >
                  {fld.label}
                </label>
                <input
                  type="number"
                  min={0}
                  value={fld.val}
                  onChange={(e) => fld.set(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-[#0f172a] px-3 py-2 text-center font-mono text-xs font-bold text-white focus:border-emerald-500 focus:outline-none"
                />
              </div>
            ))}
          </div>

          <div className="mt-3 flex justify-end">
            <button
              type="submit"
              className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-extrabold text-white transition-colors hover:bg-emerald-500"
            >
              💾 SIMPAN NILAI GSI
            </button>
          </div>
        </form>
      )}

      {/* 5 Summary Scale Cards */}
      <div className="my-4 flex flex-wrap gap-2.5">
        {SCALE_CARDS.map((card) => {
          const total = scaleTotals[card.key];
          return (
            <div
              key={card.key}
              className="min-w-[140px] flex-1 rounded-[14px] bg-[#0f172a] p-3.5"
              style={{ border: `1px solid ${card.color}55` }}
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className="text-[11px] font-extrabold"
                  style={{ color: card.color }}
                >
                  ★ {card.label}
                </span>
                <span
                  className="rounded-[10px] px-2 py-0.5 text-[10px] font-bold text-white"
                  style={{ backgroundColor: card.color }}
                >
                  Skor: {card.skorLabel}
                </span>
              </div>
              <div className="mt-1.5 font-mono text-[26px] leading-tight font-extrabold text-white tabular-nums">
                {fmtNum(total)}
              </div>
              <div className="mt-1 text-[11px] text-slate-400">
                <span className="font-mono font-semibold text-slate-300 tabular-nums">
                  {fmtPct(total, totResp)}
                </span>
                {' \u00A0\u00A0 '}
                <span>{card.desc}</span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Format Badge + Regional Filter Buttons */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-md bg-[#10b981] px-2 py-1 text-[10px] font-extrabold text-white">
            FORMAT STANDAR REKAPAN GSI
          </span>
          <span className="text-xs font-bold text-slate-200">
            • Total Respon = Total dari Rata-Rata (Setiap Subject)
          </span>
        </div>

        {isOutletLocked ? (
          <div className="flex flex-wrap gap-1.5">
            <span className="rounded-full bg-[#10b981] px-3 py-2 text-[11px] font-extrabold text-white">
              📍 OUTLET TERKUNCI: {outletFilter.toUpperCase()}
            </span>
          </div>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {[
              { id: 'ALL' as const, label: '● SELURUH REGIONAL' },
              { id: 'JAKARTA' as const, label: '📍 JAKARTA' },
              { id: 'TANGERANG' as const, label: '📍 TANGERANG' },
              { id: 'BEKASI' as const, label: '📍 BEKASI & CIBUBUR' },
            ].map((btn) => {
              const active = gsiArea === btn.id;
              return (
                <button
                  key={btn.id}
                  type="button"
                  onClick={() => setGsiArea(btn.id)}
                  className={`rounded-full px-3 py-2 text-[11px] font-extrabold transition-colors ${
                    active
                      ? 'bg-[#10b981] text-white'
                      : 'bg-[#1e293b] text-slate-200 hover:bg-slate-700'
                  }`}
                >
                  {btn.label}
                </button>
              );
            })}

            <button
              type="button"
              onClick={() =>
                setExtraMode((m) => (m === 'COMPARE' ? 'NONE' : 'COMPARE'))
              }
              className={`rounded-full px-3 py-2 text-[11px] font-extrabold transition-colors ${
                extraMode === 'COMPARE'
                  ? 'bg-[#3b82f6] text-white'
                  : 'bg-[#1e293b] text-slate-200 hover:bg-slate-700'
              }`}
            >
              BANDINGKAN AREA
            </button>

            <button
              type="button"
              onClick={() =>
                setExtraMode((m) => (m === 'OUTLET' ? 'NONE' : 'OUTLET'))
              }
              className={`rounded-full px-3 py-2 text-[11px] font-extrabold transition-colors ${
                extraMode === 'OUTLET'
                  ? 'bg-[#3b82f6] text-white'
                  : 'bg-[#1e293b] text-slate-200 hover:bg-slate-700'
              }`}
            >
              📊 PER OUTLET
            </button>
          </div>
        )}
      </div>

      {/* Main Regional Table Title */}
      <div className="mb-2.5">
        <div className="text-[13px] font-extrabold text-white">
          📋 TABEL REKAPAN {isOutletLocked ? `GSI ${outletFilter.toUpperCase()}` : 'SELURUH GSI REGIONAL'} ({periodLabel})
        </div>
        <div className="mt-1 text-[11px] text-slate-400">
          Daftar 6 Subject GSI mengurut ke bawah. Skala (Nilai): Excellent, Good, Average, Poor, Abstain mengurut ke kanan. Total respon dihitung dari rata-rata respon setiap subjek.
        </div>
      </div>

      {/* Main Regional Table */}
      <div className="overflow-x-auto rounded-xl border border-slate-800 bg-[#020617]/40">
        <table className="w-full min-w-[980px] border-collapse text-center text-xs">
          <thead>
            <tr className="bg-[#020617] text-[11px] font-extrabold">
              <th className="border-b border-slate-800 px-2.5 py-2.5 text-slate-200">
                NO
              </th>
              <th className="border-b border-slate-800 px-3 py-2.5 text-left text-slate-200">
                SUBJECT GSI (MENGURUT KE BAWAH)
              </th>
              <th
                colSpan={2}
                className="border-b border-slate-800 px-2 py-2.5 text-[#10b981]"
              >
                ★ EXCELLENT (4)
              </th>
              <th
                colSpan={2}
                className="border-b border-slate-800 px-2 py-2.5 text-[#3b82f6]"
              >
                ★ GOOD (3)
              </th>
              <th
                colSpan={2}
                className="border-b border-slate-800 px-2 py-2.5 text-[#f59e0b]"
              >
                ● AVERAGE (2)
              </th>
              <th
                colSpan={2}
                className="border-b border-slate-800 px-2 py-2.5 text-[#ef4444]"
              >
                ● POOR (1)
              </th>
              <th
                colSpan={2}
                className="border-b border-slate-800 px-2 py-2.5 text-[#8b5cf6]"
              >
                ◐ ABSTAIN (0)
              </th>
              <th className="border-b border-slate-800 px-2.5 py-2.5 text-slate-200">
                TOTAL RESPON
              </th>
              <th className="border-b border-slate-800 px-2.5 py-2.5 text-slate-200">
                TOTAL POIN
              </th>
              <th className="border-b border-slate-800 px-2.5 py-2.5 text-slate-200">
                SKOR GSI (%)
              </th>
              <th className="border-b border-slate-800 px-2.5 py-2.5 text-slate-200">
                PREDIKAT
              </th>
            </tr>
            <tr className="bg-[#020617] text-[10px] font-bold text-slate-400">
              <th className="border-b border-slate-800 px-2 py-1.5" />
              <th className="border-b border-slate-800 px-3 py-1.5" />
              {SCALE_KEYS.map((k) => (
                <th
                  key={`subhdr-${k}-qty`}
                  className="border-b border-slate-800 px-2 py-1.5"
                >
                  QTY
                </th>
              )).flatMap((qtyEl, i) => [
                qtyEl,
                <th
                  key={`subhdr-${SCALE_KEYS[i]}-pct`}
                  className="border-b border-slate-800 px-2 py-1.5"
                >
                  %
                </th>,
              ])}
              <th className="border-b border-slate-800 px-2 py-1.5" />
              <th className="border-b border-slate-800 px-2 py-1.5" />
              <th className="border-b border-slate-800 px-2 py-1.5" />
              <th className="border-b border-slate-800 px-2 py-1.5" />
            </tr>
          </thead>

          <tbody className="font-mono tabular-nums">
            {rows.map((r) => {
              const badge = getPredicateBadgeStyle(r.pred);
              return (
                <tr
                  key={r.s.code}
                  className="border-b border-[#1e293b] transition-colors hover:bg-slate-800/40"
                >
                  <td className="px-2.5 py-3 text-slate-300">{r.idx + 1}</td>
                  <td className="px-3 py-3 text-left font-sans whitespace-nowrap">
                    <span style={{ color: r.s.color }} className="mr-1.5">
                      ●
                    </span>
                    <b className="text-white">{r.s.name}</b>{' '}
                    <span className="ml-1 rounded-md bg-[#1e293b] px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-300">
                      {r.s.code}
                    </span>
                  </td>
                  {SCALE_KEYS.map((k) => [
                    <td
                      key={`${r.s.code}-${k}-qty`}
                      className="px-2 py-3 font-bold text-white"
                    >
                      {fmtNum(r.d[k])}
                    </td>,
                    <td
                      key={`${r.s.code}-${k}-pct`}
                      className="px-2 py-3 text-[#94a3b8]"
                    >
                      {fmtPct(r.d[k], r.totalResp)}
                    </td>,
                  ])}
                  <td className="px-2.5 py-3 font-bold text-white">
                    {fmtNum(r.totalResp)}
                  </td>
                  <td className="px-2.5 py-3 font-bold text-white">
                    {fmtNum(r.totalPoin)}
                  </td>
                  <td className="px-2.5 py-3 font-extrabold text-[#fbbf24]">
                    {r.totalResp > 0 ? `${r.skor.toFixed(1)}%` : '-'}
                  </td>
                  <td className="px-2.5 py-3 font-sans">
                    <span
                      className="inline-block rounded-full px-2.5 py-1 text-[10px] font-extrabold whitespace-nowrap"
                      style={{ backgroundColor: badge.bg, color: badge.color }}
                    >
                      {r.pred}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>

          <tfoot className="font-mono tabular-nums">
            <tr className="bg-[#020617]">
              <td
                colSpan={2}
                className="px-3 py-3 text-left font-sans font-extrabold text-[#10b981] whitespace-nowrap"
              >
                TOTAL / RATA-RATA REGIONAL{' '}
                <span className="ml-1 text-[10px] font-semibold text-[#94a3b8]">
                  (6 SUBJEK GSI)
                </span>
              </td>
              {SCALE_KEYS.map((k) => [
                <td
                  key={`foot-${k}-qty`}
                  className="px-2 py-3 font-bold text-white"
                >
                  {fmtNum(scaleTotals[k])}
                </td>,
                <td
                  key={`foot-${k}-pct`}
                  className="px-2 py-3 text-[#94a3b8]"
                >
                  {fmtPct(scaleTotals[k], totResp)}
                </td>,
              ])}
              <td className="px-2.5 py-3 text-[10px] text-[#94a3b8]">
                <div className="font-sans">RATA-RATA 6 SUBJECT</div>
                <b className="text-xs text-white">
                  {fmtNum(Math.round(totResp / 6))}
                </b>
              </td>
              <td className="px-2.5 py-3 text-[10px] text-[#94a3b8]">
                <div className="font-sans">TOTAL POIN</div>
                <b className="text-xs text-white">{fmtNum(totPoin)}</b>
              </td>
              <td className="px-2.5 py-3 font-extrabold text-[#fbbf24]">
                <div className="font-sans text-[10px] font-semibold text-slate-400">
                  Target: 90.0%
                </div>
                <div>{totResp > 0 ? `${avgSkor.toFixed(1)}%` : '-'}</div>
              </td>
              <td className="px-2.5 py-3 font-sans">
                <span className="inline-block rounded-full bg-[#1e293b] px-2.5 py-1 text-[10px] font-extrabold text-slate-200 whitespace-nowrap">
                  {totResp > 0 ? 'ADA DATA' : 'NO DATA'}
                </span>
              </td>
            </tr>
          </tfoot>
        </table>
      </div>

      {/* Extra View 1: Bandingkan Area */}
      {extraMode === 'COMPARE' && (
        <div className="mt-4 overflow-x-auto rounded-xl border border-slate-800 bg-[#020617]/60 p-3.5">
          <div className="mb-2.5 text-xs font-extrabold text-[#60a5fa] uppercase">
            📊 PERBANDINGAN GSI PER AREA REGIONAL ({periodLabel})
          </div>
          <table className="w-full min-w-[680px] border-collapse text-center text-xs">
            <thead>
              <tr className="bg-[#020617] text-[10px] font-bold text-slate-300">
                <th className="border-b border-slate-800 px-3 py-2 text-left">
                  AREA REGIONAL
                </th>
                <th className="border-b border-slate-800 px-2 py-2 text-[#10b981]">
                  EXCELLENT
                </th>
                <th className="border-b border-slate-800 px-2 py-2 text-[#3b82f6]">
                  GOOD
                </th>
                <th className="border-b border-slate-800 px-2 py-2 text-[#f59e0b]">
                  AVERAGE
                </th>
                <th className="border-b border-slate-800 px-2 py-2 text-[#ef4444]">
                  POOR
                </th>
                <th className="border-b border-slate-800 px-2 py-2 text-[#8b5cf6]">
                  ABSTAIN
                </th>
                <th className="border-b border-slate-800 px-2 py-2">
                  TOTAL RESPON
                </th>
                <th className="border-b border-slate-800 px-2 py-2">
                  SKOR GSI (%)
                </th>
                <th className="border-b border-slate-800 px-2 py-2">
                  PREDIKAT
                </th>
              </tr>
            </thead>
            <tbody className="font-mono tabular-nums">
              {areaComparison.map((a) => {
                const badge = getPredicateBadgeStyle(a.pred);
                return (
                  <tr
                    key={a.key}
                    className="border-b border-slate-800/80 last:border-b-0"
                  >
                    <td className="px-3 py-2.5 text-left font-sans font-bold text-white">
                      {a.label}
                    </td>
                    <td className="px-2 py-2.5">{fmtNum(a.scaleSums.excellent)}</td>
                    <td className="px-2 py-2.5">{fmtNum(a.scaleSums.good)}</td>
                    <td className="px-2 py-2.5">{fmtNum(a.scaleSums.average)}</td>
                    <td className="px-2 py-2.5">{fmtNum(a.scaleSums.poor)}</td>
                    <td className="px-2 py-2.5">{fmtNum(a.scaleSums.abstain)}</td>
                    <td className="px-2 py-2.5 font-bold text-white">
                      {fmtNum(a.totResp)}
                    </td>
                    <td className="px-2 py-2.5 font-extrabold text-[#fbbf24]">
                      {a.totResp > 0 ? `${a.avgSkor.toFixed(1)}%` : '-'}
                    </td>
                    <td className="px-2 py-2.5 font-sans">
                      <span
                        className="inline-block rounded-full px-2.5 py-0.5 text-[10px] font-extrabold"
                        style={{ backgroundColor: badge.bg, color: badge.color }}
                      >
                        {a.pred}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Extra View 2: Per Outlet */}
      {extraMode === 'OUTLET' && (
        <div className="mt-4 overflow-x-auto rounded-xl border border-slate-800 bg-[#020617]/60 p-3.5">
          <div className="mb-2.5 text-xs font-extrabold text-[#60a5fa] uppercase">
            📊 REKAP NILAI GSI PER OUTLET ({periodLabel})
          </div>
          <table className="w-full min-w-[600px] border-collapse text-center text-xs">
            <thead>
              <tr className="bg-[#020617] text-[10px] font-bold text-slate-300">
                <th className="border-b border-slate-800 px-3 py-2 text-left">
                  OUTLET
                </th>
                <th className="border-b border-slate-800 px-2.5 py-2">AREA</th>
                <th className="border-b border-slate-800 px-2.5 py-2">
                  TOTAL RESPON
                </th>
                <th className="border-b border-slate-800 px-2.5 py-2">
                  TOTAL POIN
                </th>
                <th className="border-b border-slate-800 px-2.5 py-2">
                  SKOR GSI (%)
                </th>
                <th className="border-b border-slate-800 px-2.5 py-2">
                  PREDIKAT
                </th>
              </tr>
            </thead>
            <tbody className="font-mono tabular-nums">
              {outletComparison.map((row) => {
                const badge = getPredicateBadgeStyle(row.pred);
                return (
                  <tr
                    key={row.outletName}
                    className="border-b border-slate-800/80 last:border-b-0"
                  >
                    <td className="px-3 py-2.5 text-left font-sans font-bold text-white">
                      {row.outletName}
                    </td>
                    <td className="px-2.5 py-2.5 font-sans text-[11px] text-slate-400">
                      {row.area === 'BEKASI' ? 'BEKASI & CIBUBUR' : row.area}
                    </td>
                    <td className="px-2.5 py-2.5 font-bold text-white">
                      {fmtNum(row.totResp)}
                    </td>
                    <td className="px-2.5 py-2.5 font-bold text-white">
                      {fmtNum(row.totPoin)}
                    </td>
                    <td className="px-2.5 py-2.5 font-extrabold text-[#fbbf24]">
                      {row.totResp > 0 ? `${row.avgSkor.toFixed(1)}%` : '-'}
                    </td>
                    <td className="px-2.5 py-2.5 font-sans">
                      <span
                        className="inline-block rounded-full px-2.5 py-0.5 text-[10px] font-extrabold"
                        style={{ backgroundColor: badge.bg, color: badge.color }}
                      >
                        {row.pred}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Daily (Harian / Bulanan) Breakdown */}
      {dailyBreakdown.length > 0 && (
        <div className="mt-4 overflow-x-auto rounded-xl border border-slate-800 bg-[#020617]/60 p-3.5">
          <div className="mb-2.5 text-xs font-extrabold text-[#fbbf24] uppercase">
            📅 REKAPAN GSI {period === 'harian' ? 'HARIAN' : 'BULANAN'} ({periodLabel})
          </div>
          <div className="max-h-[420px] overflow-auto">
            <table className="w-full min-w-[680px] border-collapse text-center text-xs">
              <thead className="sticky top-0 z-10">
                <tr className="bg-[#020617] text-[10px] font-bold text-slate-300">
                  <th className="border-b border-slate-800 px-3 py-2 text-left">TANGGAL</th>
                  <th className="border-b border-slate-800 px-2 py-2 text-[#10b981]">EXCELLENT</th>
                  <th className="border-b border-slate-800 px-2 py-2 text-[#3b82f6]">GOOD</th>
                  <th className="border-b border-slate-800 px-2 py-2 text-[#f59e0b]">AVERAGE</th>
                  <th className="border-b border-slate-800 px-2 py-2 text-[#ef4444]">POOR</th>
                  <th className="border-b border-slate-800 px-2 py-2 text-[#8b5cf6]">ABSTAIN</th>
                  <th className="border-b border-slate-800 px-2 py-2">TOTAL RESPON</th>
                  <th className="border-b border-slate-800 px-2 py-2">SKOR GSI (%)</th>
                  <th className="border-b border-slate-800 px-2 py-2">PREDIKAT</th>
                </tr>
              </thead>
              <tbody className="font-mono tabular-nums">
                {dailyBreakdown.map((dayRow) => {
                  const badge = getPredicateBadgeStyle(dayRow.pred);
                  return (
                    <tr
                      key={dayRow.dateISO}
                      className="border-b border-slate-800/80 last:border-b-0"
                    >
                      <td className="px-3 py-2 text-left font-sans font-bold text-white whitespace-nowrap">
                        {dayRow.dayLabel}
                      </td>
                      <td className="px-2 py-2">{fmtNum(dayRow.counts.excellent)}</td>
                      <td className="px-2 py-2">{fmtNum(dayRow.counts.good)}</td>
                      <td className="px-2 py-2">{fmtNum(dayRow.counts.average)}</td>
                      <td className="px-2 py-2">{fmtNum(dayRow.counts.poor)}</td>
                      <td className="px-2 py-2">{fmtNum(dayRow.counts.abstain)}</td>
                      <td className="px-2 py-2 font-bold text-white">{fmtNum(dayRow.resp)}</td>
                      <td className="px-2 py-2 font-extrabold text-[#fbbf24]">
                        {dayRow.resp > 0 ? `${dayRow.skor.toFixed(1)}%` : '-'}
                      </td>
                      <td className="px-2 py-2 font-sans">
                        <span
                          className="inline-block rounded-full px-2.5 py-0.5 text-[10px] font-extrabold"
                          style={{ backgroundColor: badge.bg, color: badge.color }}
                        >
                          {dayRow.pred}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Weekly (Week 1–4) Breakdown */}
      {weeklyBreakdown.length > 0 && (
        <div className="mt-4 overflow-x-auto rounded-xl border border-slate-800 bg-[#020617]/60 p-3.5">
          <div className="mb-2.5 text-xs font-extrabold text-[#fbbf24] uppercase">
            📅 REKAPAN GSI PER MINGGU — WEEK 1 s/d WEEK 4 ({periodLabel})
          </div>
          <table className="w-full min-w-[680px] border-collapse text-center text-xs">
            <thead>
              <tr className="bg-[#020617] text-[10px] font-bold text-slate-300">
                <th className="border-b border-slate-800 px-3 py-2 text-left">MINGGU</th>
                <th className="border-b border-slate-800 px-2 py-2 text-[#10b981]">EXCELLENT</th>
                <th className="border-b border-slate-800 px-2 py-2 text-[#3b82f6]">GOOD</th>
                <th className="border-b border-slate-800 px-2 py-2 text-[#f59e0b]">AVERAGE</th>
                <th className="border-b border-slate-800 px-2 py-2 text-[#ef4444]">POOR</th>
                <th className="border-b border-slate-800 px-2 py-2 text-[#8b5cf6]">ABSTAIN</th>
                <th className="border-b border-slate-800 px-2 py-2">TOTAL RESPON</th>
                <th className="border-b border-slate-800 px-2 py-2">SKOR GSI (%)</th>
                <th className="border-b border-slate-800 px-2 py-2">PREDIKAT</th>
              </tr>
            </thead>
            <tbody className="font-mono tabular-nums">
              {weeklyBreakdown.map((wk) => {
                const badge = getPredicateBadgeStyle(wk.pred);
                return (
                  <tr key={wk.label} className="border-b border-slate-800/80 last:border-b-0">
                    <td className="px-3 py-2 text-left font-sans font-bold text-white whitespace-nowrap">
                      {wk.label}{' '}
                      <span className="font-normal text-[11px] text-slate-400">
                        ({wk.rangeLabel})
                      </span>
                    </td>
                    <td className="px-2 py-2">{fmtNum(wk.counts.excellent)}</td>
                    <td className="px-2 py-2">{fmtNum(wk.counts.good)}</td>
                    <td className="px-2 py-2">{fmtNum(wk.counts.average)}</td>
                    <td className="px-2 py-2">{fmtNum(wk.counts.poor)}</td>
                    <td className="px-2 py-2">{fmtNum(wk.counts.abstain)}</td>
                    <td className="px-2 py-2 font-bold text-white">{fmtNum(wk.resp)}</td>
                    <td className="px-2 py-2 font-extrabold text-[#fbbf24]">
                      {wk.resp > 0 ? `${wk.skor.toFixed(1)}%` : '-'}
                    </td>
                    <td className="px-2 py-2 font-sans">
                      <span
                        className="inline-block rounded-full px-2.5 py-0.5 text-[10px] font-extrabold"
                        style={{ backgroundColor: badge.bg, color: badge.color }}
                      >
                        {wk.pred}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Yearly (Januari–Desember) Breakdown */}
      {yearlyBreakdown.length > 0 && (
        <div className="mt-4 overflow-x-auto rounded-xl border border-slate-800 bg-[#020617]/60 p-3.5">
          <div className="mb-2.5 text-xs font-extrabold text-[#fbbf24] uppercase">
            📆 REKAPAN GSI TAHUNAN — JANUARI s/d DESEMBER {now.getFullYear()}
          </div>
          <table className="w-full min-w-[680px] border-collapse text-center text-xs">
            <thead>
              <tr className="bg-[#020617] text-[10px] font-bold text-slate-300">
                <th className="border-b border-slate-800 px-3 py-2 text-left">BULAN</th>
                <th className="border-b border-slate-800 px-2 py-2 text-[#10b981]">EXCELLENT</th>
                <th className="border-b border-slate-800 px-2 py-2 text-[#3b82f6]">GOOD</th>
                <th className="border-b border-slate-800 px-2 py-2 text-[#f59e0b]">AVERAGE</th>
                <th className="border-b border-slate-800 px-2 py-2 text-[#ef4444]">POOR</th>
                <th className="border-b border-slate-800 px-2 py-2 text-[#8b5cf6]">ABSTAIN</th>
                <th className="border-b border-slate-800 px-2 py-2">TOTAL RESPON</th>
                <th className="border-b border-slate-800 px-2 py-2">SKOR GSI (%)</th>
                <th className="border-b border-slate-800 px-2 py-2">PREDIKAT</th>
              </tr>
            </thead>
            <tbody className="font-mono tabular-nums">
              {yearlyBreakdown.map((mo) => {
                const badge = getPredicateBadgeStyle(mo.pred);
                return (
                  <tr key={mo.monthName} className="border-b border-slate-800/80 last:border-b-0">
                    <td className="px-3 py-2 text-left font-sans font-bold text-white whitespace-nowrap">
                      {mo.monthName}
                    </td>
                    <td className="px-2 py-2">{fmtNum(mo.counts.excellent)}</td>
                    <td className="px-2 py-2">{fmtNum(mo.counts.good)}</td>
                    <td className="px-2 py-2">{fmtNum(mo.counts.average)}</td>
                    <td className="px-2 py-2">{fmtNum(mo.counts.poor)}</td>
                    <td className="px-2 py-2">{fmtNum(mo.counts.abstain)}</td>
                    <td className="px-2 py-2 font-bold text-white">{fmtNum(mo.resp)}</td>
                    <td className="px-2 py-2 font-extrabold text-[#fbbf24]">
                      {mo.resp > 0 ? `${mo.skor.toFixed(1)}%` : '-'}
                    </td>
                    <td className="px-2 py-2 font-sans">
                      <span
                        className="inline-block rounded-full px-2.5 py-0.5 text-[10px] font-extrabold"
                        style={{ backgroundColor: badge.bg, color: badge.color }}
                      >
                        {mo.pred}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
