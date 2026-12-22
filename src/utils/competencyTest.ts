import { getActiveSessionUser, getTodayDateISO } from './analytics';
import { syncLocalObjectStoreToCloud } from './cloudSync';

export const COMPETENCY_TEST_UPDATED_EVENT = 'competencytest-updated';

export type CompetencyTestType =
  | 'SOS'
  | 'NPD Menu Description'
  | 'Product Knowledge';

export const COMPETENCY_TEST_TYPES: readonly CompetencyTestType[] = [
  'SOS',
  'NPD Menu Description',
  'Product Knowledge',
];

export type CompetencyStatus =
  | 'Menguasai'
  | 'Perlu Coaching'
  | 'Belum Menguasai';

export interface CompetencyTestItem {
  id: string;
  outlet: string;
  tanggal: string; // YYYY-MM-DD
  testType: CompetencyTestType;
  staffName: string;
  staffRole?: string;
  staffDepartment?: string;
  picName?: string;
  picRole?: string;
  menuCategory: string;
  menuItemId: string;
  menuItemName: string;
  menuPrice: number;
  score: number; // 0..100
  status: CompetencyStatus;
  notes?: string;
  createdAt: number;
  updatedAt: number;
  submittedByName?: string;
  submittedByRole?: string;
}

interface CompetencyTestStorePayload {
  items: CompetencyTestItem[];
  updatedAt: number;
}

export interface CompetencyStaffSummary {
  key: string;
  outlet: string;
  staffName: string;
  staffRole: string;
  totalTests: number;
  avgScore: number;
  sosCount: number;
  sosAvg: number | null;
  npdCount: number;
  npdAvg: number | null;
  pkCount: number;
  pkAvg: number | null;
  menguasaiCount: number;
  coachingCount: number;
  belumCount: number;
  status: CompetencyStatus;
  lastDate: string;
}

export function normalizeCompetencyTestType(raw?: unknown): CompetencyTestType {
  const val = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  if (val === 'sos' || val === 'sequence of service') return 'SOS';
  if (
    val === 'npd menu description' ||
    val === 'npd description' ||
    val === 'npd'
  ) {
    return 'NPD Menu Description';
  }
  return 'Product Knowledge';
}

export function getCompetencyTestTypeShortLabel(
  testType: CompetencyTestType,
): string {
  switch (testType) {
    case 'SOS':
      return 'SOS';
    case 'NPD Menu Description':
      return 'NPD Desc';
    case 'Product Knowledge':
    default:
      return 'Product Knowledge';
  }
}

export function getCompetencyTestTypeBadgeClasses(
  testType: CompetencyTestType,
): string {
  switch (testType) {
    case 'SOS':
      return 'border-emerald-200 bg-emerald-50 text-emerald-800';
    case 'NPD Menu Description':
      return 'border-[#6C3BFF]/25 bg-[#F5F2FF] text-[#6C3BFF]';
    case 'Product Knowledge':
    default:
      return 'border-[#C7D2FE] bg-[#EEF2FF] text-[#1E2A8A]';
  }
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

export function getCompetencyTestStorageKey(outlet?: string): string {
  const norm = normalizeOutlet(outlet);
  return norm ? `competencyTest_${norm}` : '';
}

export function clampCompetencyScore(raw: number): number {
  if (!Number.isFinite(raw)) return 0;
  return Math.round(Math.min(100, Math.max(0, raw)) * 100) / 100;
}

export function getCompetencyStatus(score: number): CompetencyStatus {
  const s = clampCompetencyScore(score);
  if (s >= 85) return 'Menguasai';
  if (s >= 70) return 'Perlu Coaching';
  return 'Belum Menguasai';
}

export function getCompetencyStatusBadgeClasses(status: CompetencyStatus): string {
  switch (status) {
    case 'Menguasai':
      return 'border-emerald-200 bg-emerald-50 text-emerald-800';
    case 'Perlu Coaching':
      return 'border-amber-200 bg-amber-50 text-amber-800';
    case 'Belum Menguasai':
    default:
      return 'border-rose-200 bg-rose-50 text-rose-800';
  }
}

export function formatCompetencyScore(value: number): string {
  if (!Number.isFinite(value)) return '0';
  const rounded = Math.round(value * 10) / 10;
  return Number.isInteger(rounded) ? `${rounded}` : rounded.toFixed(1);
}

export function formatCompetencyDateID(isoDate?: string): string {
  const trimmed = (isoDate ?? '').trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
  if (!match) return trimmed || '-';
  const dt = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  if (Number.isNaN(dt.getTime())) return trimmed;
  return dt.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function loadCompetencyTestItems(outlet: string): CompetencyTestItem[] {
  const norm = normalizeOutlet(outlet);
  const key = getCompetencyTestStorageKey(norm);
  if (!key) return [];
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as
      | CompetencyTestStorePayload
      | CompetencyTestItem[];
    const list = Array.isArray(parsed)
      ? parsed
      : Array.isArray(parsed?.items)
        ? parsed.items
        : [];
    return list
      .filter(
        (it) =>
          it &&
          typeof it.id === 'string' &&
          typeof it.staffName === 'string' &&
          typeof it.menuItemName === 'string',
      )
      .map((it) => {
        const score = clampCompetencyScore(Number(it.score));
        return {
          ...it,
          outlet: (it.outlet ?? '').trim() || norm,
          testType: normalizeCompetencyTestType(it.testType),
          score,
          status: getCompetencyStatus(score),
        };
      })
      .sort(
        (a, b) =>
          (b.tanggal || '').localeCompare(a.tanggal || '') ||
          (b.createdAt || 0) - (a.createdAt || 0),
      );
  } catch {
    return [];
  }
}

export function loadCompetencyTestItemsForOutlets(
  outlets: readonly string[],
): CompetencyTestItem[] {
  const all: CompetencyTestItem[] = [];
  for (const outName of outlets) {
    all.push(...loadCompetencyTestItems(outName));
  }
  return all.sort(
    (a, b) =>
      (b.tanggal || '').localeCompare(a.tanggal || '') ||
      (a.outlet || '').localeCompare(b.outlet || '') ||
      (b.createdAt || 0) - (a.createdAt || 0),
  );
}

function persistCompetencyTestItems(
  outlet: string,
  items: CompetencyTestItem[],
): void {
  const norm = normalizeOutlet(outlet);
  const key = getCompetencyTestStorageKey(norm);
  if (!key || !norm) return;
  const payload: CompetencyTestStorePayload = {
    items,
    updatedAt: Date.now(),
  };
  try {
    localStorage.setItem(key, JSON.stringify(payload));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event(COMPETENCY_TEST_UPDATED_EVENT));
    }
    void syncLocalObjectStoreToCloud('competencyTest', key, norm);
  } catch {
    // Ignore storage write errors
  }
}

export function addCompetencyTestItems(params: {
  outlet: string;
  tanggal: string;
  testType?: CompetencyTestType;
  staffName: string;
  staffRole?: string;
  staffDepartment?: string;
  picName?: string;
  picRole?: string;
  entries: Array<{
    menuCategory: string;
    menuItemId: string;
    menuItemName: string;
    menuPrice: number;
    score: number;
    notes?: string;
  }>;
}): CompetencyTestItem[] {
  const norm = normalizeOutlet(params.outlet);
  const staffName = (params.staffName ?? '').trim();
  if (!norm || !staffName || params.entries.length === 0) return [];

  const testType = normalizeCompetencyTestType(params.testType);
  const now = Date.now();
  const activeUser = getActiveSessionUser();
  const created: CompetencyTestItem[] = params.entries.map((entry, idx) => {
    const score = clampCompetencyScore(entry.score);
    return {
      id: `ct_${now}_${idx}_${Math.random().toString(36).slice(2, 7)}`,
      outlet: norm,
      tanggal: (params.tanggal ?? '').trim() || getTodayDateISO(),
      testType,
      staffName,
      ...(params.staffRole?.trim() ? { staffRole: params.staffRole.trim() } : {}),
      ...(params.staffDepartment?.trim()
        ? { staffDepartment: params.staffDepartment.trim() }
        : {}),
      ...(params.picName?.trim() ? { picName: params.picName.trim() } : {}),
      ...(params.picRole?.trim() ? { picRole: params.picRole.trim() } : {}),
      menuCategory: (entry.menuCategory ?? '').trim() || '-',
      menuItemId: entry.menuItemId,
      menuItemName: entry.menuItemName.trim(),
      menuPrice: Math.max(0, Math.round(Number(entry.menuPrice) || 0)),
      score,
      status: getCompetencyStatus(score),
      ...(entry.notes?.trim() ? { notes: entry.notes.trim() } : {}),
      createdAt: now + idx,
      updatedAt: now + idx,
      ...(activeUser.name ? { submittedByName: activeUser.name } : {}),
      ...(activeUser.role ? { submittedByRole: activeUser.role } : {}),
    };
  });

  const existing = loadCompetencyTestItems(norm);
  persistCompetencyTestItems(norm, [...created, ...existing]);
  return created;
}

export function updateCompetencyTestItem(
  outlet: string,
  id: string,
  patch: Partial<
    Pick<
      CompetencyTestItem,
      'tanggal' | 'picName' | 'picRole' | 'score' | 'notes'
    >
  >,
): boolean {
  const norm = normalizeOutlet(outlet);
  if (!norm || !id) return false;
  const list = loadCompetencyTestItems(norm);
  let found = false;
  const next = list.map((it) => {
    if (it.id !== id) return it;
    found = true;
    const score =
      patch.score !== undefined ? clampCompetencyScore(patch.score) : it.score;
    return {
      ...it,
      ...patch,
      score,
      status: getCompetencyStatus(score),
      updatedAt: Date.now(),
    };
  });
  if (!found) return false;
  persistCompetencyTestItems(norm, next);
  return true;
}

export function deleteCompetencyTestItem(outlet: string, id: string): boolean {
  const norm = normalizeOutlet(outlet);
  if (!norm || !id) return false;
  const list = loadCompetencyTestItems(norm);
  const next = list.filter((it) => it.id !== id);
  if (next.length === list.length) return false;
  persistCompetencyTestItems(norm, next);
  return true;
}

function averageOrNull(scores: number[]): number | null {
  if (scores.length === 0) return null;
  return (
    Math.round((scores.reduce((s, n) => s + n, 0) / scores.length) * 100) / 100
  );
}

export function buildCompetencyStaffSummary(
  items: readonly CompetencyTestItem[],
): CompetencyStaffSummary[] {
  const map = new Map<
    string,
    {
      outlet: string;
      staffName: string;
      staffRole: string;
      scores: number[];
      sosScores: number[];
      npdScores: number[];
      pkScores: number[];
      menguasaiCount: number;
      coachingCount: number;
      belumCount: number;
      lastDate: string;
    }
  >();

  for (const it of items) {
    const key = `${it.outlet.toLowerCase()}::${it.staffName.toLowerCase()}`;
    const cur = map.get(key) ?? {
      outlet: it.outlet,
      staffName: it.staffName,
      staffRole: it.staffRole || '',
      scores: [],
      sosScores: [],
      npdScores: [],
      pkScores: [],
      menguasaiCount: 0,
      coachingCount: 0,
      belumCount: 0,
      lastDate: it.tanggal || '',
    };
    cur.scores.push(it.score);
    if (it.testType === 'SOS') cur.sosScores.push(it.score);
    else if (it.testType === 'NPD Menu Description') cur.npdScores.push(it.score);
    else cur.pkScores.push(it.score);

    if (!cur.staffRole && it.staffRole) cur.staffRole = it.staffRole;
    if (it.status === 'Menguasai') cur.menguasaiCount += 1;
    else if (it.status === 'Perlu Coaching') cur.coachingCount += 1;
    else cur.belumCount += 1;
    if ((it.tanggal || '') > cur.lastDate) cur.lastDate = it.tanggal || '';
    map.set(key, cur);
  }

  return Array.from(map.entries())
    .map(([key, v]) => {
      const avgScore = averageOrNull(v.scores) ?? 0;
      return {
        key,
        outlet: v.outlet,
        staffName: v.staffName,
        staffRole: v.staffRole,
        totalTests: v.scores.length,
        avgScore,
        sosCount: v.sosScores.length,
        sosAvg: averageOrNull(v.sosScores),
        npdCount: v.npdScores.length,
        npdAvg: averageOrNull(v.npdScores),
        pkCount: v.pkScores.length,
        pkAvg: averageOrNull(v.pkScores),
        menguasaiCount: v.menguasaiCount,
        coachingCount: v.coachingCount,
        belumCount: v.belumCount,
        status: getCompetencyStatus(avgScore),
        lastDate: v.lastDate,
      };
    })
    .sort(
      (a, b) =>
        b.avgScore - a.avgScore ||
        a.outlet.localeCompare(b.outlet) ||
        a.staffName.localeCompare(b.staffName),
    );
}
