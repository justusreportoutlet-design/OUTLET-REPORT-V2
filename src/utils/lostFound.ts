import {
  getActiveRegionalServiceManager,
  getManpowerStaffOptions,
  type ManpowerStaffOption,
} from '../components/ManpowerTableSection';
import { getActiveSessionUser, getTodayDateISO } from './analytics';
import { syncLocalObjectStoreToCloud } from './cloudSync';

export const LOST_FOUND_UPDATED_EVENT = 'lostfound-updated';

export type LostFoundStatus = 'sudah_diambil' | 'belum_diambil' | 'expired';

export interface LostFoundItem {
  id: string;
  outlet: string;
  tanggalInput: string;
  tanggalTemuan: string;
  jenisBarang: string;
  picTemuan: string;
  picTemuanRole?: string;
  tanggalPengambilan?: string;
  namaTamu?: string;
  jaminanPengambilan?: string;
  picPengambilan?: string;
  picPengambilanRole?: string;
  createdAt: number;
  updatedAt: number;
  createdByName?: string;
  claimedByName?: string;
}

export interface LostFoundStorePayload {
  items: LostFoundItem[];
  updatedAt: number;
}

export interface LostFoundSummary {
  total: number;
  sudahDiambil: number;
  belumDiambil: number;
  expired: number;
}

function normalizeOutletScope(outlet?: string): string {
  const trimmed = (outlet ?? '').trim();
  if (!trimmed) return '';
  const lower = trimmed.toLowerCase();
  if (lower === 'all' || lower === 'semua outlet' || lower === 'default') {
    return '';
  }
  return trimmed;
}

export function getLostFoundStorageKey(outlet?: string): string {
  const normalized = normalizeOutletScope(outlet);
  return normalized ? `lostFound_${normalized}` : '';
}

export function addMonthsISO(isoDate: string, months: number): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec((isoDate || '').trim());
  if (!match) return '';
  const year = Number(match[1]);
  const monthIdx = Number(match[2]) - 1;
  const day = Number(match[3]);
  if (!Number.isFinite(year) || !Number.isFinite(monthIdx) || !Number.isFinite(day)) {
    return '';
  }
  const targetMonthTotal = year * 12 + monthIdx + months;
  const targetYear = Math.floor(targetMonthTotal / 12);
  const targetMonthIdx = ((targetMonthTotal % 12) + 12) % 12;
  const daysInTargetMonth = new Date(targetYear, targetMonthIdx + 1, 0).getDate();
  const clampedDay = Math.min(day, daysInTargetMonth);
  return `${targetYear}-${String(targetMonthIdx + 1).padStart(2, '0')}-${String(clampedDay).padStart(2, '0')}`;
}

export function getLostFoundExpiryDate(tanggalInput: string): string {
  return addMonthsISO(tanggalInput, 3);
}

export function getLostFoundStatus(
  item: LostFoundItem,
  todayISO: string = getTodayDateISO(),
): LostFoundStatus {
  if (item.tanggalPengambilan && item.tanggalPengambilan.trim() !== '') {
    return 'sudah_diambil';
  }
  const expiryISO = getLostFoundExpiryDate(item.tanggalInput);
  if (expiryISO && todayISO >= expiryISO) {
    return 'expired';
  }
  return 'belum_diambil';
}

export function formatLostFoundDateID(isoDate?: string): string {
  const trimmed = (isoDate ?? '').trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
  if (!match) return trimmed || '-';
  const d = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  if (Number.isNaN(d.getTime())) return trimmed;
  return d.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

const LEADER_ROLE_REGEX =
  /\b(leader|team\s*lead|supervisor|spv|captain|capt|manager|mgr|head|chef|sous|assistant|ass\.?|asst|pic|mod|koordinator|coord|coordinator|senior|oic|in\s*charge|gm|om|rm|sm|bm|km|floor\s*lead|shift\s*lead)\b/i;

export function getManpowerLeaderOptions(outlet?: string): {
  leaders: ManpowerStaffOption[];
  others: ManpowerStaffOption[];
} {
  const all = getManpowerStaffOptions(outlet);
  const leaders: ManpowerStaffOption[] = [];
  const others: ManpowerStaffOption[] = [];
  const rsm = getActiveRegionalServiceManager();
  if (rsm?.name) {
    leaders.push({
      department: 'REGIONAL',
      name: rsm.name,
      role: rsm.role,
    });
  }
  const seenLeader = new Set(leaders.map((l) => l.name.toLowerCase()));
  for (const staff of all) {
    if (seenLeader.has(staff.name.toLowerCase())) continue;
    const roleText = `${staff.role} ${staff.department}`.trim();
    if (LEADER_ROLE_REGEX.test(staff.role) || /\bleader\b/i.test(roleText)) {
      leaders.push(staff);
      seenLeader.add(staff.name.toLowerCase());
    } else {
      others.push(staff);
    }
  }
  return { leaders, others };
}

export function loadLostFoundItems(outlet?: string): LostFoundItem[] {
  const normalizedOutlet = normalizeOutletScope(outlet);
  const key = getLostFoundStorageKey(normalizedOutlet);
  if (!key) return [];
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as LostFoundStorePayload | LostFoundItem[];
    const list = Array.isArray(parsed)
      ? parsed
      : Array.isArray(parsed?.items)
        ? parsed.items
        : [];
    return list
      .filter((item) => item && typeof item.id === 'string' && typeof item.jenisBarang === 'string')
      .map((item) => ({
        ...item,
        outlet: item.outlet?.trim() || normalizedOutlet,
      }))
      .sort(
        (a, b) =>
          (b.tanggalTemuan || '').localeCompare(a.tanggalTemuan || '') ||
          (b.createdAt || 0) - (a.createdAt || 0),
      );
  } catch {
    return [];
  }
}

function persistLostFoundItems(outlet: string, items: LostFoundItem[]): void {
  const normalizedOutlet = normalizeOutletScope(outlet);
  const key = getLostFoundStorageKey(normalizedOutlet);
  if (!key || !normalizedOutlet) return;
  const payload: LostFoundStorePayload = {
    items,
    updatedAt: Date.now(),
  };
  try {
    localStorage.setItem(key, JSON.stringify(payload));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event(LOST_FOUND_UPDATED_EVENT));
    }
    void syncLocalObjectStoreToCloud('lostFound', key, normalizedOutlet);
  } catch {
    // Ignore storage write error
  }
}

export function addLostFoundItem(params: {
  outlet: string;
  tanggalInput: string;
  tanggalTemuan: string;
  jenisBarang: string;
  picTemuan: string;
  picTemuanRole?: string;
}): LostFoundItem | null {
  const normalizedOutlet = normalizeOutletScope(params.outlet);
  if (!normalizedOutlet) return null;
  const now = Date.now();
  const activeUser = getActiveSessionUser();
  const item: LostFoundItem = {
    id: `lf_${now}_${Math.random().toString(36).slice(2, 8)}`,
    outlet: normalizedOutlet,
    tanggalInput: params.tanggalInput.trim() || getTodayDateISO(),
    tanggalTemuan: params.tanggalTemuan.trim() || getTodayDateISO(),
    jenisBarang: params.jenisBarang.trim(),
    picTemuan: params.picTemuan.trim(),
    ...(params.picTemuanRole?.trim() ? { picTemuanRole: params.picTemuanRole.trim() } : {}),
    createdAt: now,
    updatedAt: now,
    ...(activeUser.name ? { createdByName: activeUser.name } : {}),
  };
  const existing = loadLostFoundItems(normalizedOutlet);
  persistLostFoundItems(normalizedOutlet, [item, ...existing]);
  return item;
}

export function claimLostFoundItem(params: {
  outlet: string;
  itemId: string;
  tanggalPengambilan: string;
  namaTamu: string;
  jaminanPengambilan: string;
  picPengambilan: string;
  picPengambilanRole?: string;
}): LostFoundItem | null {
  const normalizedOutlet = normalizeOutletScope(params.outlet);
  if (!normalizedOutlet) return null;
  const existing = loadLostFoundItems(normalizedOutlet);
  const activeUser = getActiveSessionUser();
  let updatedItem: LostFoundItem | null = null;
  const next = existing.map((item) => {
    if (item.id !== params.itemId) return item;
    updatedItem = {
      ...item,
      tanggalPengambilan: params.tanggalPengambilan.trim() || getTodayDateISO(),
      namaTamu: params.namaTamu.trim(),
      jaminanPengambilan: params.jaminanPengambilan.trim(),
      picPengambilan: params.picPengambilan.trim(),
      ...(params.picPengambilanRole?.trim()
        ? { picPengambilanRole: params.picPengambilanRole.trim() }
        : {}),
      updatedAt: Date.now(),
      ...(activeUser.name ? { claimedByName: activeUser.name } : {}),
    };
    return updatedItem;
  });
  if (!updatedItem) return null;
  persistLostFoundItems(normalizedOutlet, next);
  return updatedItem;
}

export function revertLostFoundClaim(outlet: string, itemId: string): boolean {
  const normalizedOutlet = normalizeOutletScope(outlet);
  if (!normalizedOutlet) return false;
  const existing = loadLostFoundItems(normalizedOutlet);
  let changed = false;
  const next = existing.map((item) => {
    if (item.id !== itemId) return item;
    changed = true;
    const copy: LostFoundItem = {
      id: item.id,
      outlet: item.outlet,
      tanggalInput: item.tanggalInput,
      tanggalTemuan: item.tanggalTemuan,
      jenisBarang: item.jenisBarang,
      picTemuan: item.picTemuan,
      ...(item.picTemuanRole ? { picTemuanRole: item.picTemuanRole } : {}),
      createdAt: item.createdAt,
      updatedAt: Date.now(),
      ...(item.createdByName ? { createdByName: item.createdByName } : {}),
    };
    return copy;
  });
  if (!changed) return false;
  persistLostFoundItems(normalizedOutlet, next);
  return true;
}

export function deleteLostFoundItem(outlet: string, itemId: string): boolean {
  const normalizedOutlet = normalizeOutletScope(outlet);
  if (!normalizedOutlet) return false;
  const existing = loadLostFoundItems(normalizedOutlet);
  const next = existing.filter((item) => item.id !== itemId);
  if (next.length === existing.length) return false;
  persistLostFoundItems(normalizedOutlet, next);
  return true;
}

export function getLostFoundSummary(
  outlet?: string,
  todayISO: string = getTodayDateISO(),
): LostFoundSummary {
  const items = loadLostFoundItems(outlet);
  let sudahDiambil = 0;
  let belumDiambil = 0;
  let expired = 0;
  for (const item of items) {
    const status = getLostFoundStatus(item, todayISO);
    if (status === 'sudah_diambil') sudahDiambil += 1;
    else if (status === 'expired') expired += 1;
    else belumDiambil += 1;
  }
  return {
    total: items.length,
    sudahDiambil,
    belumDiambil,
    expired,
  };
}
