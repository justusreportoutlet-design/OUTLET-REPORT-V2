import { getActiveSessionUser, getTodayDateISO } from './analytics';
import { syncLocalObjectStoreToCloud } from './cloudSync';

export const GUEST_COMPLAINT_UPDATED_EVENT = 'guestcomplaint-updated';

export const COMPLAINT_SOURCE_OPTIONS: readonly string[] = [
  'Manager Table Visit',
  'Google Review',
  'GSI / QR Survey',
  'WhatsApp',
  'Instagram / Sosmed',
  'Telepon',
  'Langsung / Walk-in',
];

export const COMPLAINT_FINAL_STATUS_OPTIONS: readonly string[] = [
  'Puas / Resolved',
  'Cukup Puas',
  'Masih Follow-Up',
  'Tidak Puas / Escalated',
];

export interface GuestComplaintItem {
  id: string;
  outlet: string;
  sumberKeluhan: string;
  // 1. Informasi Tamu
  namaTamu: string;
  nomorTelepon: string;
  tanggalKunjungan: string; // YYYY-MM-DD
  waktuKunjungan: string; // HH:mm
  jumlahTamu: string;
  // 2 - 7
  detailKeluhan: string;
  kronologiKejadian: string;
  hasilInvestigasi: string;
  actionPlan: string;
  langkahPreventif: string;
  statusAkhirTamu: string;
  createdAt: number;
  updatedAt: number;
  submittedByName?: string;
  submittedByRole?: string;
}

interface GuestComplaintStorePayload {
  items: GuestComplaintItem[];
  updatedAt: number;
}

export interface GuestComplaintDayGroup {
  tanggal: string;
  label: string;
  items: GuestComplaintItem[];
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

export function getGuestComplaintStorageKey(outlet: string): string {
  return `guestComplaintReport_${outlet.trim()}`;
}

export function formatGuestComplaintDateID(dateISO: string): string {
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

export function getGuestComplaintStatusBadgeClasses(status?: string): string {
  const s = (status ?? '').trim().toLowerCase();
  if (!s) return 'border-slate-200 bg-slate-50 text-slate-500';
  if (s.includes('tidak puas') || s.includes('escalat')) {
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

function sanitizeComplaintItem(
  raw: Partial<GuestComplaintItem>,
  fallbackOutlet: string,
): GuestComplaintItem | null {
  const id = String(raw.id ?? '').trim();
  if (!id) return null;
  const outlet = normalizeOutlet(raw.outlet) || fallbackOutlet;
  const tanggalKunjungan = /^\d{4}-\d{2}-\d{2}$/.test(String(raw.tanggalKunjungan ?? ''))
    ? String(raw.tanggalKunjungan)
    : getTodayDateISO();
  return {
    id,
    outlet,
    sumberKeluhan: String(raw.sumberKeluhan ?? '').trim(),
    namaTamu: String(raw.namaTamu ?? '').trim(),
    nomorTelepon: String(raw.nomorTelepon ?? '').trim(),
    tanggalKunjungan,
    waktuKunjungan: String(raw.waktuKunjungan ?? '').trim(),
    jumlahTamu: String(raw.jumlahTamu ?? '').trim(),
    detailKeluhan: String(raw.detailKeluhan ?? '').trim(),
    kronologiKejadian: String(raw.kronologiKejadian ?? '').trim(),
    hasilInvestigasi: String(raw.hasilInvestigasi ?? '').trim(),
    actionPlan: String(raw.actionPlan ?? '').trim(),
    langkahPreventif: String(raw.langkahPreventif ?? '').trim(),
    statusAkhirTamu: String(raw.statusAkhirTamu ?? '').trim(),
    createdAt: Number(raw.createdAt) || Date.now(),
    updatedAt: Number(raw.updatedAt) || Date.now(),
    ...(raw.submittedByName ? { submittedByName: String(raw.submittedByName).trim() } : {}),
    ...(raw.submittedByRole ? { submittedByRole: String(raw.submittedByRole).trim() } : {}),
  };
}

export function loadGuestComplaintItems(outlet?: string): GuestComplaintItem[] {
  const cleanOutlet = normalizeOutlet(outlet);
  if (!cleanOutlet || typeof window === 'undefined') return [];
  const key = getGuestComplaintStorageKey(cleanOutlet);
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as Partial<GuestComplaintStorePayload> | GuestComplaintItem[];
    const list = Array.isArray(parsed)
      ? parsed
      : Array.isArray(parsed?.items)
        ? parsed.items
        : [];
    return list
      .map((it) => sanitizeComplaintItem(it, cleanOutlet))
      .filter((x): x is GuestComplaintItem => x !== null)
      .sort(
        (a, b) =>
          b.tanggalKunjungan.localeCompare(a.tanggalKunjungan) ||
          (b.waktuKunjungan || '').localeCompare(a.waktuKunjungan || '') ||
          b.createdAt - a.createdAt,
      );
  } catch {
    return [];
  }
}

export function loadGuestComplaintItemsForOutlets(
  outlets: readonly string[],
): GuestComplaintItem[] {
  const merged: GuestComplaintItem[] = [];
  for (const outName of outlets) {
    merged.push(...loadGuestComplaintItems(outName));
  }
  return merged.sort(
    (a, b) =>
      b.tanggalKunjungan.localeCompare(a.tanggalKunjungan) ||
      (b.waktuKunjungan || '').localeCompare(a.waktuKunjungan || '') ||
      b.createdAt - a.createdAt,
  );
}

function saveGuestComplaintItems(outlet: string, items: GuestComplaintItem[]): void {
  const cleanOutlet = normalizeOutlet(outlet);
  if (!cleanOutlet || typeof window === 'undefined') return;
  const key = getGuestComplaintStorageKey(cleanOutlet);
  const payload: GuestComplaintStorePayload = {
    items,
    updatedAt: Date.now(),
  };
  try {
    localStorage.setItem(key, JSON.stringify(payload));
    window.dispatchEvent(new Event(GUEST_COMPLAINT_UPDATED_EVENT));
  } catch {
    // Ignore storage quota errors
  }
  void syncLocalObjectStoreToCloud('guestComplaintReport', key, cleanOutlet);
}

export type GuestComplaintInput = Omit<
  GuestComplaintItem,
  'id' | 'outlet' | 'createdAt' | 'updatedAt' | 'submittedByName' | 'submittedByRole'
>;

export function addGuestComplaintItem(
  outlet: string,
  input: GuestComplaintInput,
): GuestComplaintItem | null {
  const cleanOutlet = normalizeOutlet(outlet);
  if (!cleanOutlet) return null;
  const now = Date.now();
  const user = getActiveSessionUser();
  const item: GuestComplaintItem = {
    id: `gecr_${now}_${Math.random().toString(36).slice(2, 8)}`,
    outlet: cleanOutlet,
    sumberKeluhan: input.sumberKeluhan.trim(),
    namaTamu: input.namaTamu.trim(),
    nomorTelepon: input.nomorTelepon.trim(),
    tanggalKunjungan: input.tanggalKunjungan.trim() || getTodayDateISO(),
    waktuKunjungan: input.waktuKunjungan.trim(),
    jumlahTamu: input.jumlahTamu.trim(),
    detailKeluhan: input.detailKeluhan.trim(),
    kronologiKejadian: input.kronologiKejadian.trim(),
    hasilInvestigasi: input.hasilInvestigasi.trim(),
    actionPlan: input.actionPlan.trim(),
    langkahPreventif: input.langkahPreventif.trim(),
    statusAkhirTamu: input.statusAkhirTamu.trim(),
    createdAt: now,
    updatedAt: now,
    ...(user.name ? { submittedByName: user.name } : {}),
    ...(user.role ? { submittedByRole: user.role } : {}),
  };
  const current = loadGuestComplaintItems(cleanOutlet);
  saveGuestComplaintItems(cleanOutlet, [item, ...current]);
  return item;
}

export function updateGuestComplaintItem(
  outlet: string,
  id: string,
  updates: GuestComplaintInput,
): boolean {
  const cleanOutlet = normalizeOutlet(outlet);
  if (!cleanOutlet || !id) return false;
  const current = loadGuestComplaintItems(cleanOutlet);
  let found = false;
  const next = current.map((it) => {
    if (it.id !== id) return it;
    found = true;
    return {
      ...it,
      sumberKeluhan: updates.sumberKeluhan.trim(),
      namaTamu: updates.namaTamu.trim(),
      nomorTelepon: updates.nomorTelepon.trim(),
      tanggalKunjungan: updates.tanggalKunjungan.trim() || it.tanggalKunjungan,
      waktuKunjungan: updates.waktuKunjungan.trim(),
      jumlahTamu: updates.jumlahTamu.trim(),
      detailKeluhan: updates.detailKeluhan.trim(),
      kronologiKejadian: updates.kronologiKejadian.trim(),
      hasilInvestigasi: updates.hasilInvestigasi.trim(),
      actionPlan: updates.actionPlan.trim(),
      langkahPreventif: updates.langkahPreventif.trim(),
      statusAkhirTamu: updates.statusAkhirTamu.trim(),
      updatedAt: Date.now(),
    };
  });
  if (!found) return false;
  saveGuestComplaintItems(cleanOutlet, next);
  return true;
}

export function deleteGuestComplaintItem(outlet: string, id: string): boolean {
  const cleanOutlet = normalizeOutlet(outlet);
  if (!cleanOutlet || !id) return false;
  const current = loadGuestComplaintItems(cleanOutlet);
  const next = current.filter((it) => it.id !== id);
  if (next.length === current.length) return false;
  saveGuestComplaintItems(cleanOutlet, next);
  return true;
}

export function groupGuestComplaintsByDate(
  items: readonly GuestComplaintItem[],
): GuestComplaintDayGroup[] {
  const map = new Map<string, GuestComplaintItem[]>();
  for (const it of items) {
    const key = it.tanggalKunjungan || 'Tanpa Tanggal';
    const arr = map.get(key) ?? [];
    arr.push(it);
    map.set(key, arr);
  }
  return Array.from(map.entries())
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([tanggal, list]) => ({
      tanggal,
      label: formatGuestComplaintDateID(tanggal),
      items: list
        .slice()
        .sort(
          (a, b) =>
            (b.waktuKunjungan || '').localeCompare(a.waktuKunjungan || '') ||
            b.createdAt - a.createdAt,
        ),
    }));
}

export function buildGuestComplaintWaText(item: GuestComplaintItem): string {
  return [
    '*GUEST EXPERIENCE COMPLAINT REPORT*',
    '',
    `Outlet : ${item.outlet || '-'}`,
    `Sumber Keluhan : ${item.sumberKeluhan || '-'}`,
    '',
    '*1. INFORMASI TAMU*',
    '',
    `- Nama Tamu: ${item.namaTamu || '-'}`,
    `- Nomor Telepon : ${item.nomorTelepon || '-'}`,
    `- Tanggal Kunjungan : ${item.tanggalKunjungan ? formatGuestComplaintDateID(item.tanggalKunjungan) : '-'}`,
    `- Waktu Kunjungan : ${item.waktuKunjungan || '-'}`,
    `- Jumlah Tamu : ${item.jumlahTamu || '-'}`,
    '',
    '*2. DETAIL KELUHAN*',
    item.detailKeluhan || '-',
    '',
    '*3. KRONOLOGI KEJADIAN*',
    item.kronologiKejadian || '-',
    '',
    '*4. HASIL INVESTIGASI DAN ANALISA*',
    item.hasilInvestigasi || '-',
    '',
    '*5. ACTION PLAN / TINDAKAN PERBAIKAN*',
    item.actionPlan || '-',
    '',
    '*6. LANGKAH PREVENTIF*',
    item.langkahPreventif || '-',
    '',
    '*7. STATUS AKHIR TAMU*',
    item.statusAkhirTamu || '-',
  ].join('\n');
}
