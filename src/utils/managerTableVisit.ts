import { getActiveSessionUser, getTodayDateISO } from './analytics';
import { syncLocalObjectStoreToCloud } from './cloudSync';

export const MANAGER_TABLE_VISIT_UPDATED_EVENT = 'managertablevisit-updated';

export type TableVisitJenis = 'Complaint' | 'Masukan' | 'Comment';

export const TABLE_VISIT_JENIS_OPTIONS: readonly TableVisitJenis[] = [
  'Complaint',
  'Masukan',
  'Comment',
];

export interface ManagerTableVisitItem {
  id: string;
  outlet: string;
  tanggal: string; // YYYY-MM-DD
  waktu: string; // HH:mm
  nomorTable: string;
  jenis: TableVisitJenis;
  detailKeluhan: string;
  handleBy: string; // Nama Staff (yang melakukan visit)
  staffOrder?: string; // Staff Order
  picLeader: string; // PIC
  actionPlan: string; // Action Plan (apabila ada Bad Comment)
  statusTamu?: string; // Status Tamu
  validated?: boolean;
  validatedAt?: number;
  createdAt: number;
  updatedAt: number;
  submittedByName?: string;
  submittedByRole?: string;
}

export const TABLE_VISIT_STATUS_TAMU_OPTIONS: readonly string[] = [
  'Puas',
  'Biasa / Netral',
  'Kurang Puas',
  'Perlu Follow-Up',
];

interface ManagerTableVisitStorePayload {
  items: ManagerTableVisitItem[];
  updatedAt: number;
}

export interface ManagerTableVisitDayGroup {
  tanggal: string;
  label: string;
  items: ManagerTableVisitItem[];
  complaintCount: number;
  masukanCount: number;
  commentCount: number;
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

export function getManagerTableVisitStorageKey(outlet: string): string {
  return `managerTableVisit_${outlet.trim()}`;
}

export function normalizeTableVisitJenis(raw?: unknown): TableVisitJenis {
  const val = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  if (
    val.includes('complaint') ||
    val.includes('komplain') ||
    val.includes('keluhan') ||
    val.includes('bad')
  ) {
    return 'Complaint';
  }
  if (val.includes('masukan') || val.includes('saran') || val.includes('suggest')) {
    return 'Masukan';
  }
  return 'Comment';
}

export function getTableVisitJenisDisplayLabel(jenis: TableVisitJenis): string {
  switch (jenis) {
    case 'Complaint':
      return 'Bad Comment';
    case 'Masukan':
      return 'Masukan';
    case 'Comment':
    default:
      return 'Good Comment';
  }
}

export function getTableVisitStatusTamuBadgeClasses(status?: string): string {
  const s = (status ?? '').trim().toLowerCase();
  if (!s) return 'border-slate-200 bg-slate-50 text-slate-500';
  if (s.includes('tidak puas') || s.includes('kurang puas') || s.includes('escalat')) {
    return 'border-rose-200 bg-rose-50 text-rose-700';
  }
  if (s.includes('follow')) {
    return 'border-amber-200 bg-amber-50 text-amber-800';
  }
  if (s.includes('puas') || s.includes('resolved')) {
    return 'border-emerald-200 bg-emerald-50 text-emerald-700';
  }
  return 'border-sky-200 bg-sky-50 text-sky-700';
}

export function getTableVisitJenisBadgeClasses(jenis: TableVisitJenis): string {
  switch (jenis) {
    case 'Complaint':
      return 'border-rose-200 bg-rose-50 text-rose-700';
    case 'Masukan':
      return 'border-amber-200 bg-amber-50 text-amber-800';
    case 'Comment':
    default:
      return 'border-sky-200 bg-sky-50 text-sky-700';
  }
}

export function getTableVisitJenisButtonActiveClasses(jenis: TableVisitJenis): string {
  switch (jenis) {
    case 'Complaint':
      return 'border-rose-600 bg-rose-600 text-white shadow-xs';
    case 'Masukan':
      return 'border-amber-500 bg-amber-500 text-white shadow-xs';
    case 'Comment':
    default:
      return 'border-[#3B5BDB] bg-[#3B5BDB] text-white shadow-xs';
  }
}

function sanitizeItem(raw: Partial<ManagerTableVisitItem>, fallbackOutlet: string): ManagerTableVisitItem | null {
  const id = String(raw.id ?? '').trim();
  if (!id) return null;
  const outlet = normalizeOutlet(raw.outlet) || fallbackOutlet;
  const tanggal = /^\d{4}-\d{2}-\d{2}$/.test(String(raw.tanggal ?? ''))
    ? String(raw.tanggal)
    : getTodayDateISO();
  return {
    id,
    outlet,
    tanggal,
    waktu: String(raw.waktu ?? '').trim(),
    nomorTable: String(raw.nomorTable ?? '').trim(),
    jenis: normalizeTableVisitJenis(raw.jenis),
    detailKeluhan: String(raw.detailKeluhan ?? '').trim(),
    handleBy: String(raw.handleBy ?? '').trim(),
    staffOrder: String(raw.staffOrder ?? '').trim(),
    picLeader: String(raw.picLeader ?? '').trim(),
    actionPlan: String(raw.actionPlan ?? '').trim(),
    statusTamu: String(raw.statusTamu ?? '').trim(),
    validated: Boolean(raw.validated),
    ...(raw.validatedAt ? { validatedAt: Number(raw.validatedAt) || undefined } : {}),
    createdAt: Number(raw.createdAt) || Date.now(),
    updatedAt: Number(raw.updatedAt) || Date.now(),
    ...(raw.submittedByName ? { submittedByName: String(raw.submittedByName).trim() } : {}),
    ...(raw.submittedByRole ? { submittedByRole: String(raw.submittedByRole).trim() } : {}),
  };
}

export function getManagerTableVisitMissingFields(input: {
  outlet?: string;
  tanggal?: string;
  waktu?: string;
  nomorTable?: string;
  jenis?: string;
  detailKeluhan?: string;
  handleBy?: string;
  picLeader?: string;
  actionPlan?: string;
  statusTamu?: string;
}): string[] {
  const missing: string[] = [];
  if (!normalizeOutlet(input.outlet)) missing.push('Nama Outlet');
  if (!/^\d{4}-\d{2}-\d{2}$/.test((input.tanggal ?? '').trim())) missing.push('Tanggal Kunjungan');
  if (!(input.waktu ?? '').trim()) missing.push('Jam Visit');
  if (!(input.nomorTable ?? '').trim()) missing.push('Nomor Table');
  if (!(input.handleBy ?? '').trim()) missing.push('Nama Staff');
  if (!(input.detailKeluhan ?? '').trim()) missing.push('Feedback Tamu');
  const normalizedJenis = normalizeTableVisitJenis(input.jenis);
  if (normalizedJenis === 'Complaint' && !(input.actionPlan ?? '').trim()) {
    missing.push('Action Plan (wajib untuk Bad Comment)');
  }
  if (!(input.statusTamu ?? '').trim()) missing.push('Status Tamu');
  if (!(input.picLeader ?? '').trim()) missing.push('PIC');
  return missing;
}

export function loadManagerTableVisitItems(outlet?: string): ManagerTableVisitItem[] {
  const cleanOutlet = normalizeOutlet(outlet);
  if (!cleanOutlet || typeof window === 'undefined') return [];
  const key = getManagerTableVisitStorageKey(cleanOutlet);
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as Partial<ManagerTableVisitStorePayload> | ManagerTableVisitItem[];
    const list = Array.isArray(parsed)
      ? parsed
      : Array.isArray(parsed?.items)
        ? parsed.items
        : [];
    return list
      .map((it) => sanitizeItem(it, cleanOutlet))
      .filter((x): x is ManagerTableVisitItem => x !== null)
      .sort(
        (a, b) =>
          b.tanggal.localeCompare(a.tanggal) ||
          (b.waktu || '').localeCompare(a.waktu || '') ||
          b.createdAt - a.createdAt,
      );
  } catch {
    return [];
  }
}

export function loadManagerTableVisitItemsForOutlets(
  outlets: readonly string[],
): ManagerTableVisitItem[] {
  const merged: ManagerTableVisitItem[] = [];
  for (const outName of outlets) {
    merged.push(...loadManagerTableVisitItems(outName));
  }
  return merged.sort(
    (a, b) =>
      b.tanggal.localeCompare(a.tanggal) ||
      (b.waktu || '').localeCompare(a.waktu || '') ||
      b.createdAt - a.createdAt,
  );
}

function saveManagerTableVisitItems(
  outlet: string,
  items: ManagerTableVisitItem[],
): void {
  const cleanOutlet = normalizeOutlet(outlet);
  if (!cleanOutlet || typeof window === 'undefined') return;
  const key = getManagerTableVisitStorageKey(cleanOutlet);
  const payload: ManagerTableVisitStorePayload = {
    items,
    updatedAt: Date.now(),
  };
  try {
    localStorage.setItem(key, JSON.stringify(payload));
    window.dispatchEvent(new Event(MANAGER_TABLE_VISIT_UPDATED_EVENT));
  } catch {
    // Ignore storage quota issues
  }
  void syncLocalObjectStoreToCloud('managerTableVisit', key, cleanOutlet);
}

export function addManagerTableVisitItem(
  outlet: string,
  input: {
    tanggal: string;
    waktu: string;
    nomorTable: string;
    jenis: TableVisitJenis;
    detailKeluhan: string;
    handleBy: string;
    staffOrder?: string;
    picLeader: string;
    actionPlan: string;
    statusTamu?: string;
    validated?: boolean;
  },
): ManagerTableVisitItem | null {
  const cleanOutlet = normalizeOutlet(outlet);
  if (!cleanOutlet) return null;
  const now = Date.now();
  const user = getActiveSessionUser();
  const isValidated = Boolean(input.validated);
  const item: ManagerTableVisitItem = {
    id: `mtv_${now}_${Math.random().toString(36).slice(2, 8)}`,
    outlet: cleanOutlet,
    tanggal: input.tanggal.trim() || getTodayDateISO(),
    waktu: input.waktu.trim(),
    nomorTable: input.nomorTable.trim(),
    jenis: normalizeTableVisitJenis(input.jenis),
    detailKeluhan: input.detailKeluhan.trim(),
    handleBy: input.handleBy.trim(),
    staffOrder: (input.staffOrder ?? '').trim(),
    picLeader: input.picLeader.trim(),
    actionPlan: input.actionPlan.trim(),
    statusTamu: (input.statusTamu ?? '').trim(),
    validated: isValidated,
    ...(isValidated ? { validatedAt: now } : {}),
    createdAt: now,
    updatedAt: now,
    ...(user.name ? { submittedByName: user.name } : {}),
    ...(user.role ? { submittedByRole: user.role } : {}),
  };
  const current = loadManagerTableVisitItems(cleanOutlet);
  saveManagerTableVisitItems(cleanOutlet, [item, ...current]);
  return item;
}

export function updateManagerTableVisitItem(
  outlet: string,
  id: string,
  updates: {
    tanggal: string;
    waktu: string;
    nomorTable: string;
    jenis: TableVisitJenis;
    detailKeluhan: string;
    handleBy: string;
    staffOrder?: string;
    picLeader: string;
    actionPlan: string;
    statusTamu?: string;
    validated?: boolean;
  },
): boolean {
  const cleanOutlet = normalizeOutlet(outlet);
  if (!cleanOutlet || !id) return false;
  const current = loadManagerTableVisitItems(cleanOutlet);
  const now = Date.now();
  let found = false;
  const next = current.map((it) => {
    if (it.id !== id) return it;
    found = true;
    const nextValidated =
      updates.validated !== undefined ? Boolean(updates.validated) : Boolean(it.validated);
    return {
      ...it,
      tanggal: updates.tanggal.trim() || it.tanggal,
      waktu: updates.waktu.trim(),
      nomorTable: updates.nomorTable.trim(),
      jenis: normalizeTableVisitJenis(updates.jenis),
      detailKeluhan: updates.detailKeluhan.trim(),
      handleBy: updates.handleBy.trim(),
      staffOrder:
        updates.staffOrder !== undefined
          ? updates.staffOrder.trim()
          : (it.staffOrder ?? ''),
      picLeader: updates.picLeader.trim(),
      actionPlan: updates.actionPlan.trim(),
      statusTamu: updates.statusTamu !== undefined ? updates.statusTamu.trim() : (it.statusTamu ?? ''),
      validated: nextValidated,
      ...(nextValidated
        ? { validatedAt: it.validatedAt || now }
        : { validatedAt: undefined }),
      updatedAt: now,
    };
  });
  if (!found) return false;
  saveManagerTableVisitItems(cleanOutlet, next);
  return true;
}

export function validateManagerTableVisitItem(outlet: string, id: string): boolean {
  const cleanOutlet = normalizeOutlet(outlet);
  if (!cleanOutlet || !id) return false;
  const current = loadManagerTableVisitItems(cleanOutlet);
  const target = current.find((it) => it.id === id);
  if (!target) return false;
  const missing = getManagerTableVisitMissingFields(target);
  if (missing.length > 0) return false;
  return updateManagerTableVisitItem(cleanOutlet, id, {
    tanggal: target.tanggal,
    waktu: target.waktu,
    nomorTable: target.nomorTable,
    jenis: target.jenis,
    detailKeluhan: target.detailKeluhan,
    handleBy: target.handleBy,
    staffOrder: target.staffOrder,
    picLeader: target.picLeader,
    actionPlan: target.actionPlan,
    statusTamu: target.statusTamu,
    validated: true,
  });
}

export function deleteManagerTableVisitItem(outlet: string, id: string): boolean {
  const cleanOutlet = normalizeOutlet(outlet);
  if (!cleanOutlet || !id) return false;
  const current = loadManagerTableVisitItems(cleanOutlet);
  const next = current.filter((it) => it.id !== id);
  if (next.length === current.length) return false;
  saveManagerTableVisitItems(cleanOutlet, next);
  return true;
}

export function formatTableVisitDateID(dateISO: string): string {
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

export function groupManagerTableVisitsByDate(
  items: readonly ManagerTableVisitItem[],
): ManagerTableVisitDayGroup[] {
  const map = new Map<string, ManagerTableVisitItem[]>();
  for (const it of items) {
    const key = it.tanggal || 'Tanpa Tanggal';
    const arr = map.get(key) ?? [];
    arr.push(it);
    map.set(key, arr);
  }
  return Array.from(map.entries())
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([tanggal, list]) => {
      const sorted = list
        .slice()
        .sort(
          (a, b) =>
            (b.waktu || '').localeCompare(a.waktu || '') ||
            b.createdAt - a.createdAt,
        );
      let complaintCount = 0;
      let masukanCount = 0;
      let commentCount = 0;
      for (const row of sorted) {
        if (row.jenis === 'Complaint') complaintCount += 1;
        else if (row.jenis === 'Masukan') masukanCount += 1;
        else commentCount += 1;
      }
      return {
        tanggal,
        label: formatTableVisitDateID(tanggal),
        items: sorted,
        complaintCount,
        masukanCount,
        commentCount,
      };
    });
}

export function buildManagerTableVisitWaText(
  outletLabel: string,
  group: ManagerTableVisitDayGroup,
): string {
  const lines: string[] = [
    '*MANAGER TABLE VISIT REPORT*',
    `Outlet: *${outletLabel}*`,
    `Tanggal Kunjungan: ${group.label}`,
    `Total: *${group.items.length}* (Bad Comment: ${group.complaintCount} | Masukan: ${group.masukanCount} | Good Comment: ${group.commentCount})`,
    '',
  ];
  group.items.forEach((it, idx) => {
    lines.push(
      `${idx + 1}. *[${getTableVisitJenisDisplayLabel(it.jenis)}]* Table *${it.nomorTable || '-'}*${it.waktu ? ` (${it.waktu})` : ''} — ${it.validated ? 'Tervalidasi' : 'Draft'}`,
      `   • Nama Staff: ${it.handleBy || '-'}`,
      `   • Staff Order: ${it.staffOrder || '-'}`,
      `   • Feedback Tamu: ${it.detailKeluhan || '-'}`,
      `   • Action Plan: ${it.actionPlan || '-'}`,
      `   • Status Tamu: ${it.statusTamu || '-'}`,
      `   • PIC: ${it.picLeader || '-'}`,
      '',
    );
  });
  return lines.join('\n').trim();
}
