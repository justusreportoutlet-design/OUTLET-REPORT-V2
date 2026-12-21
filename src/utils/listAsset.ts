import { getActiveSessionUser, getTodayDateISO } from './analytics';
import { syncLocalObjectStoreToCloud } from './cloudSync';

export const LIST_ASSET_UPDATED_EVENT = 'listasset-updated';

export type AssetCondition = 'Good' | 'Not Good';

export interface AssetMasterItem {
  id: string;
  outlet: string;
  namaBarang: string;
  photoGood: string;
  qtyStockAwal: number;
  createdAt: number;
  updatedAt: number;
}

export interface AssetConditionLog {
  id: string;
  outlet: string;
  assetId: string;
  tanggal: string; // YYYY-MM-DD
  qtyRusak: number;
  kondisi: AssetCondition;
  photoRusak: string;
  temuanMasalah: string;
  createdAt: number;
  updatedAt: number;
  submittedByName?: string;
  submittedByRole?: string;
}

export interface ListAssetStorePayload {
  assets: AssetMasterItem[];
  logs: AssetConditionLog[];
  updatedAt: number;
}

export interface AssetComputedRow {
  key: string;
  outlet: string;
  assetId: string;
  namaBarang: string;
  photoGood: string;
  qtyStockAwal: number;
  totalQtyRusak: number;
  qtyGoodRemaining: number;
  log?: AssetConditionLog;
  kondisi: AssetCondition;
  qtyRusakRow: number;
  photoRusak: string;
  temuanMasalah: string;
  tanggal: string;
}

function normalizeOutlet(outlet?: string): string {
  const trimmed = (outlet ?? '').trim();
  if (!trimmed) return '';
  const lower = trimmed.toLowerCase();
  if (lower === 'all' || lower === 'semua outlet' || lower === 'default') return '';
  return trimmed;
}

export function getListAssetStorageKey(outlet?: string): string {
  const norm = normalizeOutlet(outlet);
  return norm ? `listAsset_${norm}` : '';
}

export function formatAssetDateID(dateISO: string): string {
  if (!dateISO || dateISO.length < 10) return dateISO || '-';
  const months = [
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
  const y = Number(dateISO.slice(0, 4));
  const m = Number(dateISO.slice(5, 7));
  const d = Number(dateISO.slice(8, 10));
  if (!y || !m || !d) return dateISO;
  return `${String(d).padStart(2, '0')} ${months[m - 1] ?? ''} ${y}`;
}

export function loadListAssetStore(outlet: string): ListAssetStorePayload {
  const norm = normalizeOutlet(outlet);
  const key = getListAssetStorageKey(norm);
  if (!key) return { assets: [], logs: [], updatedAt: 0 };
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return { assets: [], logs: [], updatedAt: 0 };
    const parsed = JSON.parse(raw) as Partial<ListAssetStorePayload>;
    const assets = Array.isArray(parsed.assets)
      ? parsed.assets
          .filter((a) => a && typeof a.id === 'string' && typeof a.namaBarang === 'string')
          .map((a) => ({
            ...a,
            outlet: (a.outlet ?? '').trim() || norm,
            photoGood: typeof a.photoGood === 'string' ? a.photoGood : '',
            qtyStockAwal: Math.max(0, Math.round(Number(a.qtyStockAwal) || 0)),
          }))
      : [];
    const logs = Array.isArray(parsed.logs)
      ? parsed.logs
          .filter((l) => l && typeof l.id === 'string' && typeof l.assetId === 'string')
          .map((l) => ({
            ...l,
            outlet: (l.outlet ?? '').trim() || norm,
            qtyRusak: Math.max(0, Math.round(Number(l.qtyRusak) || 0)),
            kondisi: (l.kondisi === 'Good' ? 'Good' : 'Not Good') as AssetCondition,
            photoRusak: typeof l.photoRusak === 'string' ? l.photoRusak : '',
            temuanMasalah: typeof l.temuanMasalah === 'string' ? l.temuanMasalah : '',
          }))
          .sort(
            (a, b) =>
              (b.tanggal || '').localeCompare(a.tanggal || '') ||
              (b.createdAt || 0) - (a.createdAt || 0),
          )
      : [];
    return {
      assets,
      logs,
      updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : 0,
    };
  } catch {
    return { assets: [], logs: [], updatedAt: 0 };
  }
}

export function loadListAssetStoresForOutlets(outlets: readonly string[]): {
  assets: AssetMasterItem[];
  logs: AssetConditionLog[];
} {
  const assets: AssetMasterItem[] = [];
  const logs: AssetConditionLog[] = [];
  for (const outName of outlets) {
    const store = loadListAssetStore(outName);
    assets.push(...store.assets);
    logs.push(...store.logs);
  }
  logs.sort(
    (a, b) =>
      (b.tanggal || '').localeCompare(a.tanggal || '') ||
      (a.outlet || '').localeCompare(b.outlet || '') ||
      (b.createdAt || 0) - (a.createdAt || 0),
  );
  return { assets, logs };
}

function persistListAssetStore(
  outlet: string,
  assets: AssetMasterItem[],
  logs: AssetConditionLog[],
): void {
  const norm = normalizeOutlet(outlet);
  const key = getListAssetStorageKey(norm);
  if (!key || !norm) return;
  const payload: ListAssetStorePayload = {
    assets,
    logs,
    updatedAt: Date.now(),
  };
  try {
    localStorage.setItem(key, JSON.stringify(payload));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event(LIST_ASSET_UPDATED_EVENT));
    }
    void syncLocalObjectStoreToCloud('listAsset', key, norm);
  } catch {
    // Ignore storage write error (e.g. quota)
  }
}

export function getAssetStockStats(
  asset: AssetMasterItem,
  logs: readonly AssetConditionLog[],
): { totalQtyRusak: number; qtyGoodRemaining: number } {
  let totalQtyRusak = 0;
  for (const log of logs) {
    if (log.assetId === asset.id && log.kondisi === 'Not Good') {
      totalQtyRusak += Math.max(0, Math.round(Number(log.qtyRusak) || 0));
    }
  }
  const qtyGoodRemaining = Math.max(0, asset.qtyStockAwal - totalQtyRusak);
  return { totalQtyRusak, qtyGoodRemaining };
}

export function buildAssetReportRows(
  assets: readonly AssetMasterItem[],
  logs: readonly AssetConditionLog[],
): AssetComputedRow[] {
  const rows: AssetComputedRow[] = [];
  const assetIdsWithLogs = new Set<string>();

  for (const asset of assets) {
    const { totalQtyRusak, qtyGoodRemaining } = getAssetStockStats(asset, logs);
    const assetLogs = logs.filter((l) => l.assetId === asset.id);
    if (assetLogs.length > 0) {
      assetIdsWithLogs.add(asset.id);
      for (const log of assetLogs) {
        rows.push({
          key: `log_${log.id}`,
          outlet: asset.outlet,
          assetId: asset.id,
          namaBarang: asset.namaBarang,
          photoGood: asset.photoGood,
          qtyStockAwal: asset.qtyStockAwal,
          totalQtyRusak,
          qtyGoodRemaining,
          log,
          kondisi: log.kondisi,
          qtyRusakRow: log.qtyRusak,
          photoRusak: log.photoRusak,
          temuanMasalah: log.temuanMasalah,
          tanggal: log.tanggal,
        });
      }
    } else {
      rows.push({
        key: `asset_${asset.id}`,
        outlet: asset.outlet,
        assetId: asset.id,
        namaBarang: asset.namaBarang,
        photoGood: asset.photoGood,
        qtyStockAwal: asset.qtyStockAwal,
        totalQtyRusak,
        qtyGoodRemaining,
        kondisi: 'Good',
        qtyRusakRow: 0,
        photoRusak: '',
        temuanMasalah: '',
        tanggal: '',
      });
    }
  }

  return rows.sort((a, b) => {
    // Show Not Good entries first, then newest date, then name
    if (a.kondisi !== b.kondisi) return a.kondisi === 'Not Good' ? -1 : 1;
    const dCmp = (b.tanggal || '').localeCompare(a.tanggal || '');
    if (dCmp !== 0) return dCmp;
    return a.namaBarang.localeCompare(b.namaBarang);
  });
}

export function addAssetMasterItem(params: {
  outlet: string;
  namaBarang: string;
  photoGood?: string;
  qtyStockAwal: number;
}): AssetMasterItem | null {
  const norm = normalizeOutlet(params.outlet);
  const nama = params.namaBarang.trim();
  if (!norm || !nama) return null;
  const store = loadListAssetStore(norm);
  const now = Date.now();
  const item: AssetMasterItem = {
    id: `ast_${now}_${Math.random().toString(36).slice(2, 8)}`,
    outlet: norm,
    namaBarang: nama,
    photoGood: params.photoGood || '',
    qtyStockAwal: Math.max(0, Math.round(Number(params.qtyStockAwal) || 0)),
    createdAt: now,
    updatedAt: now,
  };
  persistListAssetStore(norm, [item, ...store.assets], store.logs);
  return item;
}

export function updateAssetMasterItem(params: {
  outlet: string;
  id: string;
  namaBarang: string;
  photoGood?: string;
  qtyStockAwal: number;
}): boolean {
  const norm = normalizeOutlet(params.outlet);
  if (!norm || !params.id || !params.namaBarang.trim()) return false;
  const store = loadListAssetStore(norm);
  let found = false;
  const nextAssets = store.assets.map((a) => {
    if (a.id !== params.id) return a;
    found = true;
    return {
      ...a,
      namaBarang: params.namaBarang.trim(),
      photoGood: params.photoGood !== undefined ? params.photoGood : a.photoGood,
      qtyStockAwal: Math.max(0, Math.round(Number(params.qtyStockAwal) || 0)),
      updatedAt: Date.now(),
    };
  });
  if (!found) return false;
  persistListAssetStore(norm, nextAssets, store.logs);
  return true;
}

export function deleteAssetMasterItem(outlet: string, id: string): boolean {
  const norm = normalizeOutlet(outlet);
  if (!norm || !id) return false;
  const store = loadListAssetStore(norm);
  const nextAssets = store.assets.filter((a) => a.id !== id);
  if (nextAssets.length === store.assets.length) return false;
  const nextLogs = store.logs.filter((l) => l.assetId !== id);
  persistListAssetStore(norm, nextAssets, nextLogs);
  return true;
}

export function addAssetConditionLog(params: {
  outlet: string;
  assetId: string;
  tanggal: string;
  qtyRusak: number;
  photoRusak?: string;
  temuanMasalah: string;
}): AssetConditionLog | null {
  const norm = normalizeOutlet(params.outlet);
  if (!norm || !params.assetId) return null;
  const store = loadListAssetStore(norm);
  if (!store.assets.some((a) => a.id === params.assetId)) return null;
  const now = Date.now();
  const activeUser = getActiveSessionUser();
  const cleanQtyRusak = Math.max(0, Math.round(Number(params.qtyRusak) || 0));
  const kondisi: AssetCondition = cleanQtyRusak > 0 ? 'Not Good' : 'Good';

  const log: AssetConditionLog = {
    id: `astlog_${now}_${Math.random().toString(36).slice(2, 8)}`,
    outlet: norm,
    assetId: params.assetId,
    tanggal: params.tanggal.trim() || getTodayDateISO(),
    qtyRusak: cleanQtyRusak,
    kondisi,
    photoRusak: params.photoRusak || '',
    temuanMasalah: params.temuanMasalah.trim(),
    createdAt: now,
    updatedAt: now,
    submittedByName: activeUser?.name || '',
    submittedByRole: activeUser?.role || '',
  };
  persistListAssetStore(norm, store.assets, [log, ...store.logs]);
  return log;
}

export function updateAssetConditionLog(params: {
  outlet: string;
  id: string;
  assetId: string;
  tanggal: string;
  qtyRusak: number;
  photoRusak?: string;
  temuanMasalah: string;
}): boolean {
  const norm = normalizeOutlet(params.outlet);
  if (!norm || !params.id) return false;
  const store = loadListAssetStore(norm);
  let found = false;
  const cleanQtyRusak = Math.max(0, Math.round(Number(params.qtyRusak) || 0));
  const kondisi: AssetCondition = cleanQtyRusak > 0 ? 'Not Good' : 'Good';
  const nextLogs = store.logs.map((l) => {
    if (l.id !== params.id) return l;
    found = true;
    return {
      ...l,
      assetId: params.assetId || l.assetId,
      tanggal: params.tanggal.trim() || l.tanggal,
      qtyRusak: cleanQtyRusak,
      kondisi,
      photoRusak: params.photoRusak !== undefined ? params.photoRusak : l.photoRusak,
      temuanMasalah: params.temuanMasalah.trim(),
      updatedAt: Date.now(),
    };
  });
  if (!found) return false;
  persistListAssetStore(norm, store.assets, nextLogs);
  return true;
}

export function deleteAssetConditionLog(outlet: string, id: string): boolean {
  const norm = normalizeOutlet(outlet);
  if (!norm || !id) return false;
  const store = loadListAssetStore(norm);
  const nextLogs = store.logs.filter((l) => l.id !== id);
  if (nextLogs.length === store.logs.length) return false;
  persistListAssetStore(norm, store.assets, nextLogs);
  return true;
}

export function compressImageFileToDataUrl(
  file: File,
  maxDimension = 640,
  quality = 0.72,
): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('File harus berupa gambar (JPG/PNG/WebP).'));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Gambar tidak dapat dimuat.'));
      img.onload = () => {
        const scale = Math.min(1, maxDimension / Math.max(img.width, img.height, 1));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas tidak tersedia.'));
          return;
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
