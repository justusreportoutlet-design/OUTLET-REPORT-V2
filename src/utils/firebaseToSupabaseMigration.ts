import { collection, getDocs } from 'firebase/firestore';
import { auth, db } from '../firebase';
import { supabase } from '../supabase';
import { OUTLETS } from '../data/menus';
import { DEFAULT_MENU_STRATEGI_ITEMS, type MenuStrategiItem, type MenuStrategiRemark } from '../data/menuStrategiCatalog';
import type { SubmissionRecord } from '../types/report';
import { emitRealtimeSignal } from './cloudSync';
import {
  getSubmissionSupabaseId,
  recomputeAndSaveDashboardStatsToSupabase,
  refreshAllFromSupabase,
  type SupabaseDashboardStatsRow,
  type SupabaseLaporanRow,
  type SupabaseMenuRow,
} from './supabaseSync';

export interface MigrationResult {
  ok: boolean;
  outletsScanned: number;
  menuCount: number;
  laporanSubmissionsCount: number;
  laporanStoresCount: number;
  dashboardStatsCount: number;
  warnings: string[];
  error?: string;
}

const ARRAY_STORE_KEYS = new Set([
  'data_googleReview',
  'data_gsi',
  'data_pettyCash',
  'data_investor',
]);

const OBJECT_STORE_PREFIXES = [
  'manpower',
  'overtime',
  'mtd_budget',
  'lostFound',
  'menuStrategi',
] as const;

function safeSlug(val: string): string {
  return val.trim().replace(/[^a-zA-Z0-9_-]/g, '_');
}

function getTodayISO(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function normalizeRemark(val: unknown): MenuStrategiRemark {
  if (val === 'NPD' || val === 'ENHANCMENT') return val;
  return '';
}

function detectObjectStorePrefix(docId: string): string | null {
  for (const prefix of OBJECT_STORE_PREFIXES) {
    if (docId.startsWith(`${prefix}_`)) return prefix;
  }
  return null;
}

async function upsertInBatches(
  table: 'menu' | 'laporan' | 'dashboard_stats',
  rows: Array<Record<string, unknown>>,
  batchSize = 100,
): Promise<{ count: number; error?: string }> {
  if (rows.length === 0) return { count: 0 };
  let total = 0;
  for (let i = 0; i < rows.length; i += batchSize) {
    const chunk = rows.slice(i, i + batchSize);
    const { error } = await supabase
      .from(table)
      .upsert(chunk, { onConflict: 'id' });
    if (error) {
      return { count: total, error: `${table}: ${error.message}` };
    }
    total += chunk.length;
  }
  return { count: total };
}

export async function migrateFirebaseDataToSupabase(): Promise<MigrationResult> {
  const warnings: string[] = [];

  if (!auth.currentUser) {
    return {
      ok: false,
      outletsScanned: 0,
      menuCount: 0,
      laporanSubmissionsCount: 0,
      laporanStoresCount: 0,
      dashboardStatsCount: 0,
      warnings,
      error:
        'Akun Google Firebase belum login. Silakan login terlebih dahulu agar aplikasi memiliki izin membaca data lama dari Firestore.',
    };
  }

  const nowIso = new Date().toISOString();
  const todayISO = getTodayISO();
  const outletSet = new Set<string>([...OUTLETS]);

  // 1. Discover any outlet IDs present in Firestore collection "outlets"
  try {
    const outletsSnap = await getDocs(collection(db, 'outlets'));
    outletsSnap.forEach((d) => {
      const id = d.id.trim();
      if (id) outletSet.add(id);
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    warnings.push(`Daftar koleksi outlets tidak sepenuhnya terbaca: ${msg}`);
  }

  const menuRowMap = new Map<string, SupabaseMenuRow>();
  const laporanMap = new Map<string, SupabaseLaporanRow>();
  const flatDashboardRows: SupabaseDashboardStatsRow[] = [];

  let latestCatalogTs = -1;
  let mergedCustomItems: MenuStrategiItem[] = [];
  let mergedPriceOverrides: Record<string, number> = {};
  let mergedRemarkOverrides: Record<string, MenuStrategiRemark> = {};

  let outletsScanned = 0;
  let submissionsCount = 0;
  let storesCount = 0;

  // 2. Scan outlets/{outlet}/data subcollections (legacy primary schema)
  for (const outlet of Array.from(outletSet)) {
    try {
      const snap = await getDocs(collection(db, 'outlets', outlet, 'data'));
      outletsScanned += 1;
      if (snap.empty) continue;

      snap.forEach((docSnap) => {
        const docId = docSnap.id;
        const docVal = docSnap.data() as Record<string, unknown>;

        if (docId === 'v2_data' && Array.isArray(docVal.items)) {
          for (const rawItem of docVal.items) {
            if (!rawItem || typeof rawItem !== 'object') continue;
            const rec = rawItem as SubmissionRecord;
            if (!rec.menu || typeof rec.menu !== 'string') continue;
            const normalizedRec: SubmissionRecord = {
              ...rec,
              outlet: (rec.outlet ?? '').trim() || outlet,
              date: rec.date || '',
              ts: Number(rec.ts) || Date.now(),
            };
            const rowId = getSubmissionSupabaseId(normalizedRec);
            if (!laporanMap.has(rowId)) {
              laporanMap.set(rowId, {
                id: rowId,
                jenis_laporan: normalizedRec.menu,
                outlet: normalizedRec.outlet,
                tanggal: normalizedRec.date,
                data: normalizedRec as unknown as Record<string, unknown>,
                ts: normalizedRec.ts,
                updated_at: nowIso,
              });
            }
          }
          return;
        }

        if (ARRAY_STORE_KEYS.has(docId) && Array.isArray(docVal.items)) {
          const rowId = `store:${safeSlug(docId)}:${safeSlug(outlet)}`;
          laporanMap.set(rowId, {
            id: rowId,
            jenis_laporan: docId,
            outlet,
            tanggal: todayISO,
            data: { outlet, items: docVal.items },
            ts: Number(docVal.updatedAt) || Date.now(),
            updated_at: nowIso,
          });
          return;
        }

        if (docId === 'menuStrategiCatalog') {
          const payload = (docVal.data ?? docVal) as {
            customItems?: unknown;
            priceOverrides?: unknown;
            remarkOverrides?: unknown;
            updatedAt?: unknown;
          };
          const ts =
            typeof payload.updatedAt === 'number' && Number.isFinite(payload.updatedAt)
              ? payload.updatedAt
              : Number(docVal.updatedAt) || 0;
          if (ts >= latestCatalogTs) {
            latestCatalogTs = ts;
            if (Array.isArray(payload.customItems)) {
              mergedCustomItems = payload.customItems as MenuStrategiItem[];
            }
            if (payload.priceOverrides && typeof payload.priceOverrides === 'object') {
              mergedPriceOverrides = payload.priceOverrides as Record<string, number>;
            }
            if (payload.remarkOverrides && typeof payload.remarkOverrides === 'object') {
              mergedRemarkOverrides = payload.remarkOverrides as Record<
                string,
                MenuStrategiRemark
              >;
            }
          }
          return;
        }

        const objPrefix = detectObjectStorePrefix(docId);
        if (objPrefix && docVal.data !== undefined) {
          const storageKey =
            typeof docVal.storageKey === 'string' && docVal.storageKey
              ? docVal.storageKey
              : `${objPrefix}_${outlet}`;
          const rowId = `store:${safeSlug(objPrefix)}:${safeSlug(outlet)}`;
          laporanMap.set(rowId, {
            id: rowId,
            jenis_laporan: objPrefix,
            outlet,
            tanggal: todayISO,
            data: {
              outlet,
              storageKey,
              data: docVal.data,
            },
            ts: Number(docVal.updatedAt) || Date.now(),
            updated_at: nowIso,
          });
        }
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.toLowerCase().includes('resource-exhausted')) {
        warnings.push(`Kuota Firebase habis saat membaca outlet ${outlet}.`);
        break;
      }
      warnings.push(`Outlet ${outlet} dilewati: ${msg}`);
    }
  }

  // 3. Also check flat top-level Firestore collections ("menu", "laporan", "dashboard") if present
  try {
    const flatMenuSnap = await getDocs(collection(db, 'menu'));
    flatMenuSnap.forEach((docSnap) => {
      const d = docSnap.data() as Record<string, unknown>;
      const id = String(d.id ?? docSnap.id);
      if (!id) return;
      menuRowMap.set(id, {
        id,
        name: String(d.name ?? d.nama ?? id),
        category: String(d.category ?? d.kategori ?? 'LAINNYA'),
        price: Math.max(0, Math.round(Number(d.price ?? d.harga) || 0)),
        remark: normalizeRemark(d.remark),
        is_custom: Boolean(d.is_custom ?? d.isCustom ?? true),
        is_deleted: Boolean(d.is_deleted ?? false),
        updated_at: nowIso,
      });
    });
  } catch {
    // Top-level "menu" collection may not exist or be blocked by rules
  }

  try {
    const flatLapSnap = await getDocs(collection(db, 'laporan'));
    flatLapSnap.forEach((docSnap) => {
      const d = docSnap.data() as Record<string, unknown>;
      const id = String(d.id ?? docSnap.id);
      if (!id) return;
      laporanMap.set(id, {
        id,
        jenis_laporan: String(d.jenis_laporan ?? d.menu ?? 'report'),
        outlet: String(d.outlet ?? ''),
        tanggal: String(d.tanggal ?? d.date ?? todayISO),
        data: (d.data ?? d) as Record<string, unknown>,
        ts: Number(d.ts) || Date.now(),
        updated_at: nowIso,
      });
    });
  } catch {
    // Top-level "laporan" collection may not exist or be blocked by rules
  }

  try {
    const flatDashSnap = await getDocs(collection(db, 'dashboard'));
    flatDashSnap.forEach((docSnap) => {
      const d = docSnap.data() as Record<string, unknown>;
      const outlet = String(d.outlet ?? docSnap.id);
      const tanggal = String(d.tanggal ?? todayISO);
      flatDashboardRows.push({
        id: `${safeSlug(outlet)}:${tanggal}`,
        outlet,
        tanggal,
        today_revenue: Math.round(Number(d.today_revenue ?? d.todayRevenue) || 0),
        mtd_revenue: Math.round(Number(d.mtd_revenue ?? d.mtdRevenue) || 0),
        today_cover: Math.round(Number(d.today_cover ?? d.todayCover) || 0),
        mtd_cover: Math.round(Number(d.mtd_cover ?? d.mtdCover) || 0),
        today_menu_qty: Math.round(Number(d.today_menu_qty ?? d.todayMenuQty) || 0),
        today_lost_found: Math.round(
          Number(d.today_lost_found ?? d.todayLostFound) || 0,
        ),
        total_reports: Math.round(Number(d.total_reports ?? d.totalReports) || 0),
        stats_json:
          d.stats_json && typeof d.stats_json === 'object'
            ? (d.stats_json as Record<string, unknown>)
            : d,
        updated_at: nowIso,
      });
    });
  } catch {
    // Top-level "dashboard" collection may not exist or be blocked by rules
  }

  // 4. Build merged menu rows from default catalog + Firestore menuStrategiCatalog overrides
  if (
    latestCatalogTs >= 0 ||
    mergedCustomItems.length > 0 ||
    Object.keys(mergedPriceOverrides).length > 0 ||
    Object.keys(mergedRemarkOverrides).length > 0
  ) {
    for (const base of DEFAULT_MENU_STRATEGI_ITEMS) {
      const price =
        typeof mergedPriceOverrides[base.id] === 'number'
          ? mergedPriceOverrides[base.id]
          : base.price;
      const remark = Object.prototype.hasOwnProperty.call(
        mergedRemarkOverrides,
        base.id,
      )
        ? normalizeRemark(mergedRemarkOverrides[base.id])
        : normalizeRemark(base.remark);
      if (!menuRowMap.has(base.id)) {
        menuRowMap.set(base.id, {
          id: base.id,
          name: base.name,
          category: base.category,
          price: Math.max(0, Math.round(price)),
          remark,
          is_custom: false,
          is_deleted: false,
          updated_at: nowIso,
        });
      }
    }
    for (const custom of mergedCustomItems) {
      if (!custom?.id) continue;
      const price =
        typeof mergedPriceOverrides[custom.id] === 'number'
          ? mergedPriceOverrides[custom.id]
          : custom.price;
      const remark = Object.prototype.hasOwnProperty.call(
        mergedRemarkOverrides,
        custom.id,
      )
        ? normalizeRemark(mergedRemarkOverrides[custom.id])
        : normalizeRemark(custom.remark);
      menuRowMap.set(custom.id, {
        id: custom.id,
        name: custom.name,
        category: custom.category,
        price: Math.max(0, Math.round(Number(price) || 0)),
        remark,
        is_custom: true,
        is_deleted: false,
        updated_at: nowIso,
      });
    }
  }

  const allMenuRows = Array.from(menuRowMap.values());
  const allLaporanRows = Array.from(laporanMap.values());

  for (const row of allLaporanRows) {
    if (row.id.startsWith('v2:')) submissionsCount += 1;
    else storesCount += 1;
  }

  // 5. Upsert into Supabase tables: menu, laporan, dashboard_stats
  const menuRes = await upsertInBatches(
    'menu',
    allMenuRows as unknown as Array<Record<string, unknown>>,
  );
  if (menuRes.error) {
    return {
      ok: false,
      outletsScanned,
      menuCount: menuRes.count,
      laporanSubmissionsCount: 0,
      laporanStoresCount: 0,
      dashboardStatsCount: 0,
      warnings,
      error: menuRes.error,
    };
  }

  const lapRes = await upsertInBatches(
    'laporan',
    allLaporanRows as unknown as Array<Record<string, unknown>>,
  );
  if (lapRes.error) {
    return {
      ok: false,
      outletsScanned,
      menuCount: menuRes.count,
      laporanSubmissionsCount: 0,
      laporanStoresCount: 0,
      dashboardStatsCount: 0,
      warnings,
      error: lapRes.error,
    };
  }

  let dashboardStatsCount = 0;
  if (flatDashboardRows.length > 0) {
    const dashRes = await upsertInBatches(
      'dashboard_stats',
      flatDashboardRows as unknown as Array<Record<string, unknown>>,
    );
    dashboardStatsCount += dashRes.count;
    if (dashRes.error) warnings.push(dashRes.error);
  }

  const recomputed = await recomputeAndSaveDashboardStatsToSupabase(
    allLaporanRows.length > 0 ? allLaporanRows : undefined,
  );
  if (recomputed) {
    dashboardStatsCount += 1 + outletSet.size;
  }

  // 6. Refresh local app caches and notify other devices via lightweight Firestore signal
  await refreshAllFromSupabase();
  await emitRealtimeSignal('laporan');

  return {
    ok: true,
    outletsScanned,
    menuCount: menuRes.count,
    laporanSubmissionsCount: submissionsCount,
    laporanStoresCount: storesCount,
    dashboardStatsCount,
    warnings,
  };
}
