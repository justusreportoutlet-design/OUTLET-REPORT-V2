import { getActiveSessionUser, getTodayDateISO } from './analytics';
import { syncLocalObjectStoreToCloud } from './cloudSync';

export const QUALITY_ASSURANCE_UPDATED_EVENT = 'qualityassurance-updated';

export type QaGrade = 'To Improve' | 'Satisfactory' | 'Excellent';

export interface QualityAssuranceItem {
  id: string;
  outlet: string;
  divisi: string;
  tanggalVisit: string; // YYYY-MM-DD
  percentage: number; // 0..100
  notes?: string;
  createdAt: number;
  updatedAt: number;
  submittedByName?: string;
  submittedByRole?: string;
}

interface QualityAssuranceStorePayload {
  items: QualityAssuranceItem[];
  updatedAt: number;
}

export interface QaPeriodDef {
  id: 1 | 2 | 3 | 4;
  label: string;
  months: readonly [number, number, number]; // 1-indexed months
  monthLabels: readonly [string, string, string];
  shortRange: string;
}

export const QA_PERIODS: readonly QaPeriodDef[] = [
  {
    id: 1,
    label: 'Periode 1',
    months: [1, 2, 3],
    monthLabels: ['Januari', 'Februari', 'Maret'],
    shortRange: 'Jan – Mar',
  },
  {
    id: 2,
    label: 'Periode 2',
    months: [4, 5, 6],
    monthLabels: ['April', 'Mei', 'Juni'],
    shortRange: 'Apr – Jun',
  },
  {
    id: 3,
    label: 'Periode 3',
    months: [7, 8, 9],
    monthLabels: ['Juli', 'Agustus', 'September'],
    shortRange: 'Jul – Sep',
  },
  {
    id: 4,
    label: 'Periode 4',
    months: [10, 11, 12],
    monthLabels: ['Oktober', 'November', 'Desember'],
    shortRange: 'Okt – Des',
  },
] as const;

export const QA_MONTH_NAMES: readonly string[] = [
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

export const QA_DIVISI_OPTIONS: readonly string[] = [
  'Service',
  'Kitchen',
  'Bar',
  'Back of House',
] as const;

export interface QaMonthlyRow {
  key: string;
  outlet: string;
  divisi: string;
  year: number;
  month: number; // 1..12
  monthLabel: string;
  visitCount: number;
  avgPercentage: number;
  grade: QaGrade;
}

export interface QaQuarterlyRow {
  key: string;
  outlet: string;
  divisi: string;
  year: number;
  period: QaPeriodDef;
  monthPercentages: [number | null, number | null, number | null];
  monthsWithData: number;
  avgPercentage: number | null;
  grade: QaGrade | null;
}

function normalizeOutlet(outlet?: string): string {
  const trimmed = (outlet ?? '').trim();
  if (!trimmed) return '';
  const lower = trimmed.toLowerCase();
  if (lower === 'all' || lower === 'semua outlet' || lower === 'default') return '';
  return trimmed;
}

export function getQualityAssuranceStorageKey(outlet?: string): string {
  const norm = normalizeOutlet(outlet);
  return norm ? `qualityAssurance_${norm}` : '';
}

export function clampQaPercentage(raw: number): number {
  if (!Number.isFinite(raw)) return 0;
  return Math.round(Math.min(100, Math.max(0, raw)) * 100) / 100;
}

export function getQaGrade(percentage: number): QaGrade {
  const rounded = Math.min(100, Math.max(0, percentage));
  if (rounded >= 91) return 'Excellent';
  if (rounded >= 85) return 'Satisfactory';
  return 'To Improve';
}

export function getQaGradeBadgeClasses(grade: QaGrade): string {
  switch (grade) {
    case 'Excellent':
      return 'border-emerald-200 bg-emerald-50 text-emerald-800';
    case 'Satisfactory':
      return 'border-amber-200 bg-amber-50 text-amber-800';
    case 'To Improve':
    default:
      return 'border-rose-200 bg-rose-50 text-rose-800';
  }
}

export function formatQaPercent(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '-';
  const rounded = Math.round(value * 100) / 100;
  return Number.isInteger(rounded) ? `${rounded}%` : `${rounded.toFixed(2).replace(/0+$/, '').replace(/\.$/, '')}%`;
}

export function formatQaDateID(dateISO: string): string {
  if (!dateISO || dateISO.length < 10) return dateISO || '-';
  const y = Number(dateISO.slice(0, 4));
  const m = Number(dateISO.slice(5, 7));
  const d = Number(dateISO.slice(8, 10));
  if (!y || !m || !d) return dateISO;
  return `${String(d).padStart(2, '0')} ${QA_MONTH_NAMES[m - 1] ?? ''} ${y}`;
}

export function loadQualityAssuranceItems(outlet: string): QualityAssuranceItem[] {
  const norm = normalizeOutlet(outlet);
  const key = getQualityAssuranceStorageKey(norm);
  if (!key) return [];
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as QualityAssuranceStorePayload | QualityAssuranceItem[];
    const list = Array.isArray(parsed)
      ? parsed
      : Array.isArray(parsed?.items)
        ? parsed.items
        : [];
    return list
      .filter((it) => it && typeof it.id === 'string' && typeof it.tanggalVisit === 'string')
      .map((it) => ({
        ...it,
        outlet: (it.outlet ?? '').trim() || norm,
        divisi: (it.divisi ?? '').trim() || 'Service',
        percentage: clampQaPercentage(Number(it.percentage)),
      }))
      .sort(
        (a, b) =>
          (b.tanggalVisit || '').localeCompare(a.tanggalVisit || '') ||
          (b.createdAt || 0) - (a.createdAt || 0),
      );
  } catch {
    return [];
  }
}

export function loadQualityAssuranceItemsForOutlets(
  outlets: readonly string[],
): QualityAssuranceItem[] {
  const all: QualityAssuranceItem[] = [];
  for (const outName of outlets) {
    all.push(...loadQualityAssuranceItems(outName));
  }
  return all.sort(
    (a, b) =>
      (b.tanggalVisit || '').localeCompare(a.tanggalVisit || '') ||
      (a.outlet || '').localeCompare(b.outlet || '') ||
      (b.createdAt || 0) - (a.createdAt || 0),
  );
}

function persistQualityAssuranceItems(
  outlet: string,
  items: QualityAssuranceItem[],
): void {
  const norm = normalizeOutlet(outlet);
  const key = getQualityAssuranceStorageKey(norm);
  if (!key || !norm) return;
  const payload: QualityAssuranceStorePayload = {
    items,
    updatedAt: Date.now(),
  };
  try {
    localStorage.setItem(key, JSON.stringify(payload));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event(QUALITY_ASSURANCE_UPDATED_EVENT));
    }
    void syncLocalObjectStoreToCloud('qualityAssurance', key, norm);
  } catch {
    // Ignore storage write error
  }
}

export function addQualityAssuranceItem(params: {
  outlet: string;
  divisi?: string;
  tanggalVisit: string;
  percentage: number;
  notes?: string;
}): QualityAssuranceItem | null {
  const norm = normalizeOutlet(params.outlet);
  if (!norm) return null;
  const now = Date.now();
  const activeUser = getActiveSessionUser();
  const item: QualityAssuranceItem = {
    id: `qa_${now}_${Math.random().toString(36).slice(2, 8)}`,
    outlet: norm,
    divisi: (params.divisi ?? '').trim() || 'Service',
    tanggalVisit: (params.tanggalVisit ?? '').trim() || getTodayDateISO(),
    percentage: clampQaPercentage(params.percentage),
    ...(params.notes?.trim() ? { notes: params.notes.trim() } : {}),
    createdAt: now,
    updatedAt: now,
    submittedByName: activeUser?.name || '',
    submittedByRole: activeUser?.role || '',
  };
  const current = loadQualityAssuranceItems(norm);
  persistQualityAssuranceItems(norm, [item, ...current]);
  return item;
}

export function updateQualityAssuranceItem(params: {
  outlet: string;
  id: string;
  divisi?: string;
  tanggalVisit: string;
  percentage: number;
  notes?: string;
}): boolean {
  const norm = normalizeOutlet(params.outlet);
  if (!norm || !params.id) return false;
  const current = loadQualityAssuranceItems(norm);
  let found = false;
  const next = current.map((it) => {
    if (it.id !== params.id) return it;
    found = true;
    const updated: QualityAssuranceItem = {
      ...it,
      divisi: (params.divisi ?? '').trim() || it.divisi || 'Service',
      tanggalVisit: (params.tanggalVisit ?? '').trim() || it.tanggalVisit,
      percentage: clampQaPercentage(params.percentage),
      updatedAt: Date.now(),
    };
    if (params.notes?.trim()) updated.notes = params.notes.trim();
    else delete updated.notes;
    return updated;
  });
  if (!found) return false;
  persistQualityAssuranceItems(norm, next);
  return true;
}

export function deleteQualityAssuranceItem(outlet: string, id: string): boolean {
  const norm = normalizeOutlet(outlet);
  if (!norm || !id) return false;
  const current = loadQualityAssuranceItems(norm);
  const next = current.filter((it) => it.id !== id);
  if (next.length === current.length) return false;
  persistQualityAssuranceItems(norm, next);
  return true;
}

export function getAvailableQaYears(items: readonly QualityAssuranceItem[]): number[] {
  const currentYear = new Date().getFullYear();
  const years = new Set<number>([currentYear]);
  for (const it of items) {
    const y = Number((it.tanggalVisit || '').slice(0, 4));
    if (y >= 2000 && y <= 2100) years.add(y);
  }
  return Array.from(years).sort((a, b) => b - a);
}

export function buildQaMonthlyRows(
  items: readonly QualityAssuranceItem[],
  yearFilter?: number,
): QaMonthlyRow[] {
  const buckets = new Map<
    string,
    { outlet: string; divisi: string; year: number; month: number; sum: number; count: number }
  >();

  for (const it of items) {
    const y = Number((it.tanggalVisit || '').slice(0, 4));
    const m = Number((it.tanggalVisit || '').slice(5, 7));
    if (!y || m < 1 || m > 12) continue;
    if (yearFilter && y !== yearFilter) continue;

    const key = `${it.outlet}||${it.divisi}||${y}||${String(m).padStart(2, '0')}`;
    const existing = buckets.get(key);
    if (existing) {
      existing.sum += it.percentage;
      existing.count += 1;
    } else {
      buckets.set(key, {
        outlet: it.outlet,
        divisi: it.divisi,
        year: y,
        month: m,
        sum: it.percentage,
        count: 1,
      });
    }
  }

  return Array.from(buckets.entries())
    .map(([key, b]) => {
      const avg = clampQaPercentage(b.sum / b.count);
      return {
        key,
        outlet: b.outlet,
        divisi: b.divisi,
        year: b.year,
        month: b.month,
        monthLabel: `${QA_MONTH_NAMES[b.month - 1]} ${b.year}`,
        visitCount: b.count,
        avgPercentage: avg,
        grade: getQaGrade(avg),
      };
    })
    .sort(
      (a, b) =>
        b.year - a.year ||
        b.month - a.month ||
        a.outlet.localeCompare(b.outlet) ||
        a.divisi.localeCompare(b.divisi),
    );
}

export function buildQaQuarterlyRows(
  monthlyRows: readonly QaMonthlyRow[],
  targetOutlets: readonly string[],
  year: number,
  divisiFilter?: string,
  periodFilter?: 1 | 2 | 3 | 4 | 'ALL',
): QaQuarterlyRow[] {
  // Group existing monthly rows by outlet + divisi for this year
  const groupKeys = new Map<string, { outlet: string; divisi: string; byMonth: Map<number, number> }>();

  for (const row of monthlyRows) {
    if (row.year !== year) continue;
    if (divisiFilter && divisiFilter !== 'ALL' && row.divisi !== divisiFilter) continue;
    const gKey = `${row.outlet}||${row.divisi}`;
    let grp = groupKeys.get(gKey);
    if (!grp) {
      grp = { outlet: row.outlet, divisi: row.divisi, byMonth: new Map() };
      groupKeys.set(gKey, grp);
    }
    grp.byMonth.set(row.month, row.avgPercentage);
  }

  // Ensure outlets with no data yet still appear cleanly if single/filtered view has empty state
  if (groupKeys.size === 0 && targetOutlets.length === 1 && targetOutlets[0]) {
    const defaultDiv =
      divisiFilter && divisiFilter !== 'ALL' ? divisiFilter : 'Service';
    groupKeys.set(`${targetOutlets[0]}||${defaultDiv}`, {
      outlet: targetOutlets[0],
      divisi: defaultDiv,
      byMonth: new Map(),
    });
  }

  const periodsToShow =
    periodFilter && periodFilter !== 'ALL'
      ? QA_PERIODS.filter((p) => p.id === periodFilter)
      : QA_PERIODS;

  const result: QaQuarterlyRow[] = [];
  for (const grp of groupKeys.values()) {
    for (const period of periodsToShow) {
      const m1 = grp.byMonth.get(period.months[0]) ?? null;
      const m2 = grp.byMonth.get(period.months[1]) ?? null;
      const m3 = grp.byMonth.get(period.months[2]) ?? null;
      const present = [m1, m2, m3].filter((v): v is number => v !== null);
      const avg =
        present.length > 0
          ? clampQaPercentage(present.reduce((s, n) => s + n, 0) / present.length)
          : null;
      result.push({
        key: `${grp.outlet}||${grp.divisi}||${year}||P${period.id}`,
        outlet: grp.outlet,
        divisi: grp.divisi,
        year,
        period,
        monthPercentages: [m1, m2, m3],
        monthsWithData: present.length,
        avgPercentage: avg,
        grade: avg !== null ? getQaGrade(avg) : null,
      });
    }
  }

  return result.sort(
    (a, b) =>
      a.outlet.localeCompare(b.outlet) ||
      a.divisi.localeCompare(b.divisi) ||
      a.period.id - b.period.id,
  );
}
