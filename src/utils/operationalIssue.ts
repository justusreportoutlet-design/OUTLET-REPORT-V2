import { getActiveSessionUser, getTodayDateISO } from './analytics';
import { syncLocalObjectStoreToCloud } from './cloudSync';

export const OPERATIONAL_ISSUE_UPDATED_EVENT = 'operationalissue-updated';

export type OperationalIssueKategori = 'SOS' | 'SPK 3' | 'DEFECT' | 'PROJECT';
export type OperationalIssueStatus = 'Open' | 'Closed';

export const OPERATIONAL_ISSUE_KATEGORI_OPTIONS: readonly OperationalIssueKategori[] = [
  'SOS',
  'SPK 3',
  'DEFECT',
  'PROJECT',
];

export const OPERATIONAL_ISSUE_STATUS_OPTIONS: readonly OperationalIssueStatus[] = [
  'Open',
  'Closed',
];

export interface OperationalIssueItem {
  id: string;
  outlet: string;
  tanggal: string; // YYYY-MM-DD
  kategori: OperationalIssueKategori;
  pointTemuan: string; // Point / Judul temuan (kunci pencocokan pelanggaran SOS yang sama)
  staffName?: string; // Wajib untuk SOS (nama staff yang melanggar)
  deskripsi?: string; // Detail tambahan / keterangan / lokasi
  actionPlan?: string; // Tindakan perbaikan / follow-up
  status: OperationalIssueStatus;
  createdAt: number;
  updatedAt: number;
  submittedByName?: string;
  submittedByRole?: string;
}

interface OperationalIssueStorePayload {
  items: OperationalIssueItem[];
  updatedAt: number;
}

export interface SosStaffMonthlyRecapRow {
  key: string;
  monthKey: string; // YYYY-MM
  monthLabel: string;
  outlet: string;
  staffName: string;
  pointTemuan: string;
  count: number;
  openCount: number;
  closedCount: number;
  dates: string[];
  items: OperationalIssueItem[];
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

export function getOperationalIssueStorageKey(outlet: string): string {
  return `operationalIssue_${outlet.trim()}`;
}

export function normalizeOperationalIssueKategori(raw?: unknown): OperationalIssueKategori {
  const val = typeof raw === 'string' ? raw.trim().toUpperCase().replace(/\s+/g, ' ') : '';
  if (val === 'SOS' || val.startsWith('SOS ')) return 'SOS';
  if (val.includes('SPK')) return 'SPK 3';
  if (val.includes('DEFECT') || val.includes('DEFEK')) return 'DEFECT';
  if (val.includes('PROJECT') || val.includes('PROYEK')) return 'PROJECT';
  return 'SOS';
}

export function normalizeOperationalIssueStatus(raw?: unknown): OperationalIssueStatus {
  const val = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  if (val.includes('closed') || val.includes('selesai') || val.includes('done')) {
    return 'Closed';
  }
  return 'Open';
}

export function normalizeTextMatchKey(raw?: string): string {
  return (raw ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
}

export function getSosViolationGroupKey(item: {
  outlet?: string;
  tanggal?: string;
  staffName?: string;
  pointTemuan?: string;
}): string {
  const monthKey = (item.tanggal ?? '').slice(0, 7);
  const outletKey = normalizeTextMatchKey(item.outlet);
  const staffKey = normalizeTextMatchKey(item.staffName);
  const pointKey = normalizeTextMatchKey(item.pointTemuan);
  return `${monthKey}|${outletKey}|${staffKey}|${pointKey}`;
}

export function getOperationalIssueKategoriMeta(kategori: OperationalIssueKategori): {
  label: string;
  shortLabel: string;
  description: string;
  badgeClass: string;
  activeBtnClass: string;
  headerBgClass: string;
  borderClass: string;
  accentTextClass: string;
  dotColor: string;
} {
  switch (kategori) {
    case 'SOS':
      return {
        label: 'SOS (Pelanggaran Staff)',
        shortLabel: 'SOS',
        description: 'Catat nama staff yang melanggar beserta point SOS',
        badgeClass: 'border-rose-200 bg-rose-50 text-rose-700',
        activeBtnClass: 'border-rose-600 bg-rose-600 text-white shadow-xs',
        headerBgClass: 'bg-rose-50/80',
        borderClass: 'border-rose-200',
        accentTextClass: 'text-rose-700',
        dotColor: 'bg-rose-500',
      };
    case 'SPK 3':
      return {
        label: 'SPK 3',
        shortLabel: 'SPK 3',
        description: 'Temuan terkait SPK 3',
        badgeClass: 'border-amber-200 bg-amber-50 text-amber-800',
        activeBtnClass: 'border-amber-500 bg-amber-500 text-white shadow-xs',
        headerBgClass: 'bg-amber-50/80',
        borderClass: 'border-amber-200',
        accentTextClass: 'text-amber-800',
        dotColor: 'bg-amber-500',
      };
    case 'DEFECT':
      return {
        label: 'DEFECT',
        shortLabel: 'DEFECT',
        description: 'Temuan kerusakan / cacat fasilitas atau produk',
        badgeClass: 'border-orange-200 bg-orange-50 text-orange-700',
        activeBtnClass: 'border-orange-600 bg-orange-600 text-white shadow-xs',
        headerBgClass: 'bg-orange-50/80',
        borderClass: 'border-orange-200',
        accentTextClass: 'text-orange-700',
        dotColor: 'bg-orange-500',
      };
    case 'PROJECT':
    default:
      return {
        label: 'PROJECT',
        shortLabel: 'PROJECT',
        description: 'Temuan atau progres pekerjaan project outlet',
        badgeClass: 'border-indigo-200 bg-indigo-50 text-indigo-700',
        activeBtnClass: 'border-[#3B5BDB] bg-[#3B5BDB] text-white shadow-xs',
        headerBgClass: 'bg-indigo-50/80',
        borderClass: 'border-indigo-200',
        accentTextClass: 'text-[#1E2A8A]',
        dotColor: 'bg-[#3B5BDB]',
      };
  }
}

export function getOperationalIssueStatusBadgeClasses(status: OperationalIssueStatus): string {
  return status === 'Closed'
    ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
    : 'border-rose-200 bg-rose-50 text-rose-700';
}

function sanitizeItem(
  raw: Partial<OperationalIssueItem>,
  fallbackOutlet: string,
): OperationalIssueItem | null {
  const id = String(raw.id ?? '').trim();
  if (!id) return null;
  const outlet = normalizeOutlet(raw.outlet) || fallbackOutlet;
  const tanggal = /^\d{4}-\d{2}-\d{2}$/.test(String(raw.tanggal ?? ''))
    ? String(raw.tanggal)
    : getTodayDateISO();
  const kategori = normalizeOperationalIssueKategori(raw.kategori);
  const pointTemuan = String(raw.pointTemuan ?? '').trim();
  const deskripsi = String(raw.deskripsi ?? '').trim();
  if (!pointTemuan && !deskripsi) return null;
  return {
    id,
    outlet,
    tanggal,
    kategori,
    pointTemuan: pointTemuan || deskripsi,
    ...(raw.staffName ? { staffName: String(raw.staffName).trim() } : {}),
    ...(deskripsi && deskripsi !== pointTemuan ? { deskripsi } : {}),
    ...(raw.actionPlan ? { actionPlan: String(raw.actionPlan).trim() } : {}),
    status: normalizeOperationalIssueStatus(raw.status),
    createdAt: Number(raw.createdAt) || Date.now(),
    updatedAt: Number(raw.updatedAt) || Date.now(),
    ...(raw.submittedByName ? { submittedByName: String(raw.submittedByName).trim() } : {}),
    ...(raw.submittedByRole ? { submittedByRole: String(raw.submittedByRole).trim() } : {}),
  };
}

export function loadOperationalIssueItems(outlet?: string): OperationalIssueItem[] {
  const cleanOutlet = normalizeOutlet(outlet);
  if (!cleanOutlet || typeof window === 'undefined') return [];
  const key = getOperationalIssueStorageKey(cleanOutlet);
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as Partial<OperationalIssueStorePayload> | OperationalIssueItem[];
    const list = Array.isArray(parsed)
      ? parsed
      : Array.isArray(parsed?.items)
        ? parsed.items
        : [];
    return list
      .map((it) => sanitizeItem(it, cleanOutlet))
      .filter((x): x is OperationalIssueItem => x !== null)
      .sort(
        (a, b) =>
          b.tanggal.localeCompare(a.tanggal) || b.createdAt - a.createdAt,
      );
  } catch {
    return [];
  }
}

export function loadOperationalIssueItemsForOutlets(
  outlets: readonly string[],
): OperationalIssueItem[] {
  const merged: OperationalIssueItem[] = [];
  for (const outName of outlets) {
    merged.push(...loadOperationalIssueItems(outName));
  }
  return merged.sort(
    (a, b) => b.tanggal.localeCompare(a.tanggal) || b.createdAt - a.createdAt,
  );
}

function saveOperationalIssueItems(
  outlet: string,
  items: OperationalIssueItem[],
): void {
  const cleanOutlet = normalizeOutlet(outlet);
  if (!cleanOutlet || typeof window === 'undefined') return;
  const key = getOperationalIssueStorageKey(cleanOutlet);
  const payload: OperationalIssueStorePayload = {
    items,
    updatedAt: Date.now(),
  };
  try {
    localStorage.setItem(key, JSON.stringify(payload));
    window.dispatchEvent(new Event(OPERATIONAL_ISSUE_UPDATED_EVENT));
  } catch {
    // Ignore storage quota issues
  }
  void syncLocalObjectStoreToCloud('operationalIssue', key, cleanOutlet);
}

export interface OperationalIssueInput {
  tanggal: string;
  kategori: OperationalIssueKategori;
  pointTemuan: string;
  staffName?: string;
  deskripsi?: string;
  actionPlan?: string;
  status?: OperationalIssueStatus;
}

export function addOperationalIssueItems(
  outlet: string,
  entries: readonly OperationalIssueInput[],
): OperationalIssueItem[] {
  const cleanOutlet = normalizeOutlet(outlet);
  if (!cleanOutlet || entries.length === 0) return [];
  const now = Date.now();
  const user = getActiveSessionUser();
  const created: OperationalIssueItem[] = [];
  entries.forEach((input, idx) => {
    const point = input.pointTemuan.trim();
    const desc = (input.deskripsi ?? '').trim();
    if (!point && !desc) return;
    const kategori = normalizeOperationalIssueKategori(input.kategori);
    const staffName = kategori === 'SOS' ? (input.staffName ?? '').trim() : '';
    const item: OperationalIssueItem = {
      id: `opi_${now}_${idx}_${Math.random().toString(36).slice(2, 7)}`,
      outlet: cleanOutlet,
      tanggal: input.tanggal.trim() || getTodayDateISO(),
      kategori,
      pointTemuan: point || desc,
      ...(staffName ? { staffName } : {}),
      ...(desc && desc !== point ? { deskripsi: desc } : {}),
      ...(input.actionPlan?.trim() ? { actionPlan: input.actionPlan.trim() } : {}),
      status: normalizeOperationalIssueStatus(input.status),
      createdAt: now + idx,
      updatedAt: now + idx,
      ...(user.name ? { submittedByName: user.name } : {}),
      ...(user.role ? { submittedByRole: user.role } : {}),
    };
    created.push(item);
  });
  if (created.length === 0) return [];
  const current = loadOperationalIssueItems(cleanOutlet);
  saveOperationalIssueItems(cleanOutlet, [...created, ...current]);
  return created;
}

export function updateOperationalIssueItem(
  outlet: string,
  id: string,
  updates: Partial<OperationalIssueInput>,
): boolean {
  const cleanOutlet = normalizeOutlet(outlet);
  if (!cleanOutlet || !id) return false;
  const current = loadOperationalIssueItems(cleanOutlet);
  const now = Date.now();
  let found = false;
  const next = current.map((it) => {
    if (it.id !== id) return it;
    found = true;
    const nextKategori =
      updates.kategori !== undefined
        ? normalizeOperationalIssueKategori(updates.kategori)
        : it.kategori;
    const nextPoint =
      updates.pointTemuan !== undefined ? updates.pointTemuan.trim() : it.pointTemuan;
    const nextDesc =
      updates.deskripsi !== undefined ? updates.deskripsi.trim() : (it.deskripsi ?? '');
    const nextStaff =
      nextKategori === 'SOS'
        ? updates.staffName !== undefined
          ? updates.staffName.trim()
          : (it.staffName ?? '')
        : '';
    const nextAction =
      updates.actionPlan !== undefined
        ? updates.actionPlan.trim()
        : (it.actionPlan ?? '');
    const nextStatus =
      updates.status !== undefined
        ? normalizeOperationalIssueStatus(updates.status)
        : it.status;
    return {
      ...it,
      tanggal: updates.tanggal?.trim() || it.tanggal,
      kategori: nextKategori,
      pointTemuan: nextPoint || nextDesc || it.pointTemuan,
      ...(nextStaff ? { staffName: nextStaff } : { staffName: undefined }),
      ...(nextDesc && nextDesc !== nextPoint ? { deskripsi: nextDesc } : { deskripsi: undefined }),
      ...(nextAction ? { actionPlan: nextAction } : { actionPlan: undefined }),
      status: nextStatus,
      updatedAt: now,
    };
  });
  if (!found) return false;
  saveOperationalIssueItems(cleanOutlet, next);
  return true;
}

export function deleteOperationalIssueItem(outlet: string, id: string): boolean {
  const cleanOutlet = normalizeOutlet(outlet);
  if (!cleanOutlet || !id) return false;
  const current = loadOperationalIssueItems(cleanOutlet);
  const next = current.filter((it) => it.id !== id);
  if (next.length === current.length) return false;
  saveOperationalIssueItems(cleanOutlet, next);
  return true;
}

export function formatOperationalIssueDateID(dateISO: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateISO)) return dateISO || '-';
  const [y, m, d] = dateISO.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  if (Number.isNaN(dt.getTime())) return dateISO;
  return dt.toLocaleDateString('id-ID', {
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
}

export function formatOperationalIssueMonthID(monthKey: string): string {
  if (!/^\d{4}-\d{2}$/.test(monthKey)) return monthKey || '-';
  const [y, m] = monthKey.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, 1);
  if (Number.isNaN(dt.getTime())) return monthKey;
  return dt.toLocaleDateString('id-ID', {
    month: 'long',
    year: 'numeric',
  });
}

export function getDistinctSosPoints(items: readonly OperationalIssueItem[]): string[] {
  const seen = new Map<string, string>();
  for (const it of items) {
    if (it.kategori !== 'SOS') continue;
    const raw = (it.pointTemuan || '').trim();
    if (!raw) continue;
    const key = normalizeTextMatchKey(raw);
    if (!seen.has(key)) {
      seen.set(key, raw);
    }
  }
  return Array.from(seen.values()).sort((a, b) => a.localeCompare(b, 'id'));
}

export function getDistinctPointsForKategori(
  items: readonly OperationalIssueItem[],
  kategori: OperationalIssueKategori,
): string[] {
  const seen = new Map<string, string>();
  for (const it of items) {
    if (it.kategori !== kategori) continue;
    const raw = (it.pointTemuan || '').trim();
    if (!raw) continue;
    const key = normalizeTextMatchKey(raw);
    if (!seen.has(key)) {
      seen.set(key, raw);
    }
  }
  return Array.from(seen.values()).sort((a, b) => a.localeCompare(b, 'id'));
}

export function buildSosStaffMonthlyRecap(
  items: readonly OperationalIssueItem[],
): SosStaffMonthlyRecapRow[] {
  const groups = new Map<string, SosStaffMonthlyRecapRow>();
  for (const it of items) {
    if (it.kategori !== 'SOS') continue;
    const monthKey = (it.tanggal || '').slice(0, 7);
    const staffName = (it.staffName || '').trim() || 'Tidak Diketahui';
    const pointTemuan = (it.pointTemuan || '').trim() || '-';
    const key = getSosViolationGroupKey({
      outlet: it.outlet,
      tanggal: it.tanggal,
      staffName,
      pointTemuan,
    });
    const existing = groups.get(key);
    if (existing) {
      existing.count += 1;
      if (it.status === 'Closed') existing.closedCount += 1;
      else existing.openCount += 1;
      if (!existing.dates.includes(it.tanggal)) {
        existing.dates.push(it.tanggal);
        existing.dates.sort();
      }
      existing.items.push(it);
    } else {
      groups.set(key, {
        key,
        monthKey,
        monthLabel: formatOperationalIssueMonthID(monthKey),
        outlet: it.outlet,
        staffName,
        pointTemuan,
        count: 1,
        openCount: it.status === 'Closed' ? 0 : 1,
        closedCount: it.status === 'Closed' ? 1 : 0,
        dates: [it.tanggal],
        items: [it],
      });
    }
  }
  return Array.from(groups.values()).sort(
    (a, b) =>
      b.monthKey.localeCompare(a.monthKey) ||
      b.count - a.count ||
      a.staffName.localeCompare(b.staffName, 'id') ||
      a.pointTemuan.localeCompare(b.pointTemuan, 'id'),
  );
}

export function buildSosViolationCountMap(
  items: readonly OperationalIssueItem[],
): Map<string, number> {
  const map = new Map<string, number>();
  for (const it of items) {
    if (it.kategori !== 'SOS') continue;
    const key = getSosViolationGroupKey({
      outlet: it.outlet,
      tanggal: it.tanggal,
      staffName: (it.staffName || '').trim() || 'Tidak Diketahui',
      pointTemuan: (it.pointTemuan || '').trim() || '-',
    });
    map.set(key, (map.get(key) ?? 0) + 1);
  }
  return map;
}

export function countExistingSosViolationInMonth(
  items: readonly OperationalIssueItem[],
  params: {
    outlet: string;
    tanggal: string;
    staffName: string;
    pointTemuan: string;
    excludeId?: string;
  },
): number {
  const monthKey = params.tanggal.slice(0, 7);
  const outletKey = normalizeTextMatchKey(params.outlet);
  const staffKey = normalizeTextMatchKey(params.staffName);
  const pointKey = normalizeTextMatchKey(params.pointTemuan);
  if (!monthKey || !staffKey || !pointKey) return 0;
  let count = 0;
  for (const it of items) {
    if (it.kategori !== 'SOS') continue;
    if (params.excludeId && it.id === params.excludeId) continue;
    if (it.tanggal.slice(0, 7) !== monthKey) continue;
    if (outletKey && normalizeTextMatchKey(it.outlet) !== outletKey) continue;
    if (normalizeTextMatchKey(it.staffName) !== staffKey) continue;
    if (normalizeTextMatchKey(it.pointTemuan) !== pointKey) continue;
    count += 1;
  }
  return count;
}

export function buildOperationalIssueWaText(params: {
  outletLabel: string;
  periodLabel: string;
  items: readonly OperationalIssueItem[];
  kategoriFilter?: OperationalIssueKategori;
}): string {
  const { outletLabel, periodLabel, items, kategoriFilter } = params;
  const openCnt = items.filter((it) => it.status === 'Open').length;
  const closedCnt = items.filter((it) => it.status === 'Closed').length;
  const lines: string[] = [
    `*OPERATIONAL ISSUE REPORT${kategoriFilter ? ` — ${kategoriFilter}` : ''}*`,
    `Outlet: *${outletLabel}*`,
    `Periode: ${periodLabel}`,
    `Total: *${items.length}* (Open: ${openCnt} | Closed: ${closedCnt})`,
    '',
  ];

  const categoriesToPrint = kategoriFilter
    ? [kategoriFilter]
    : OPERATIONAL_ISSUE_KATEGORI_OPTIONS;

  for (const kat of categoriesToPrint) {
    const group = items.filter((it) => it.kategori === kat);
    if (group.length === 0) continue;
    lines.push(`*▸ ${kat} (${group.length})*`);
    if (kat === 'SOS') {
      const sosRecap = buildSosStaffMonthlyRecap(group);
      const repeatRows = sosRecap.filter((r) => r.count >= 2);
      if (repeatRows.length > 0) {
        lines.push('  _Rekap Pelanggaran Berulang (Point Sama / Bulan):_');
        repeatRows.forEach((r) => {
          lines.push(`  • *${r.staffName}* — "${r.pointTemuan}" (*${r.count}×* di ${r.monthLabel})`);
        });
        lines.push('');
      }
    }
    group.forEach((it, idx) => {
      const head =
        it.kategori === 'SOS'
          ? `${idx + 1}. [${it.status}] ${it.tanggal} · *${it.staffName || '-'}* — ${it.pointTemuan}`
          : `${idx + 1}. [${it.status}] ${it.tanggal} · ${it.pointTemuan}`;
      lines.push(head);
      if (it.deskripsi) {
        lines.push(`   • ${it.kategori === 'SOS' ? 'Catatan' : 'Keterangan'}: ${it.deskripsi}`);
      }
      if (it.actionPlan) lines.push(`   • Action Plan: ${it.actionPlan}`);
    });
    lines.push('');
  }

  return lines.join('\n').trim();
}
