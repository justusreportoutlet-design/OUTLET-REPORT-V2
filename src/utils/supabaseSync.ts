import { supabase } from '../supabase';
import {
  OUTLETS,
  OUTLETS_STORAGE_KEY,
  applyOutletsList,
  normalizeOutletsList,
} from '../data/menus';
import type { SubmissionRecord } from '../types/report';

export const SHARED_MENU_CATALOG_STORAGE_KEY = 'menu_strategi_shared_catalog_v1';
export const SUPABASE_SYNC_UPDATED_EVENT = 'v2:cloud-updated';
export const SUPABASE_ERROR_EVENT = 'supabase:error';
export const SUPABASE_OK_EVENT = 'supabase:ok';

export type RealtimeSource = 'menu' | 'laporan';

export interface SupabaseErrorDetail {
  context: string;
  code: string;
  message: string;
  hint?: string;
  ts: number;
}

export interface SupabaseMenuRow {
  id: string;
  name: string;
  category: string;
  price: number;
  remark: '' | 'NPD' | 'ENHANCMENT';
  is_custom: boolean;
  is_deleted: boolean;
  updated_at?: string;
}

export interface SupabaseLaporanRow {
  id: string;
  jenis_laporan: string;
  outlet: string;
  tanggal: string;
  data: Record<string, unknown> | SubmissionRecord;
  ts: number;
  updated_at?: string;
}

export interface SupabaseDashboardStatsRow {
  id: string;
  outlet: string;
  tanggal: string;
  today_revenue: number;
  mtd_revenue: number;
  today_cover: number;
  mtd_cover: number;
  today_menu_qty: number;
  today_lost_found: number;
  total_reports: number;
  stats_json: Record<string, unknown>;
  updated_at?: string;
}

const ARRAY_STORE_KEYS = new Set([
  'data_googleReview',
  'data_gsi',
  'data_pettyCash',
  'data_investor',
]);

const OBJECT_STORE_PREFIXES = new Set([
  'manpower',
  'overtime',
  'mtd_budget',
  'lostFound',
  'menuStrategi',
  'qualityAssurance',
  'listAsset',
  'competencyTest',
  'regionalServiceManager',
  'competencyMateri',
  'manpowerSchedule',
  'menuProjection',
  'managerTableVisit',
  'guestComplaintReport',
  'operationalIssue',
  'tableCapacity',
  'appOutlets',
]);

const warnedErrors = new Set<string>();
let schemaMissingDetected = false;

function warnOnce(key: string, message: string): void {
  if (warnedErrors.has(key)) return;
  warnedErrors.add(key);
  console.warn(message);
}

function isMissingTableError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const err = error as { code?: string; message?: string; status?: number };
  if (err.code === 'PGRST205' || err.code === '42P01') return true;
  if (
    typeof err.message === 'string' &&
    err.message.toLowerCase().includes('could not find the table')
  ) {
    return true;
  }
  return false;
}

function emitSupabaseError(detail: SupabaseErrorDetail): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent<SupabaseErrorDetail>(SUPABASE_ERROR_EVENT, { detail }),
    );
  }
}

function markSupabaseHealthy(): void {
  const wasMissing = schemaMissingDetected;
  schemaMissingDetected = false;
  if (hadErrorState || wasMissing) {
    hadErrorState = false;
    dispatchSafe(SUPABASE_OK_EVENT);
  }
}

let hadErrorState = false;

function handleSupabaseError(context: string, error: unknown): void {
  hadErrorState = true;
  const errObj =
    error && typeof error === 'object'
      ? (error as { code?: unknown; message?: unknown; hint?: unknown })
      : null;
  const code = errObj?.code ? String(errObj.code) : '';
  const msg =
    error instanceof Error
      ? error.message
      : errObj?.message
        ? String(errObj.message)
        : String(error);

  if (code === '42501' || msg.toLowerCase().includes('permission denied')) {
    emitSupabaseError({
      context,
      code: '42501',
      message: `${context}: ${msg}`,
      hint: 'Jalankan ulang perintah GRANT di bagian bawah file supabase_schema.sql pada Supabase Dashboard > SQL Editor agar role anon/authenticated diizinkan membaca dan menyimpan data.',
      ts: Date.now(),
    });
    warnOnce(
      `perm:${context}`,
      `Supabase (${context}) [42501]: ${msg}. Jalankan perintah GRANT di supabase_schema.sql.`,
    );
    return;
  }

  if (isMissingTableError(error)) {
    schemaMissingDetected = true;
    emitSupabaseError({
      context,
      code: code || 'PGRST205',
      message: `${context}: ${msg}`,
      hint: 'Tabel menu / laporan / dashboard_stats belum ditemukan di Supabase. Jalankan file supabase_schema.sql di Supabase Dashboard > SQL Editor.',
      ts: Date.now(),
    });
    warnOnce(
      'missing-schema',
      'Tabel Supabase (menu / laporan / dashboard_stats) belum dibuat. Jalankan file supabase_schema.sql di Supabase SQL Editor. Sementara aplikasi berjalan dengan penyimpanan lokal.',
    );
    return;
  }

  emitSupabaseError({
    context,
    code,
    message: msg,
    hint: errObj?.hint ? String(errObj.hint) : undefined,
    ts: Date.now(),
  });
  warnOnce(`sb:${context}:${msg.slice(0, 80)}`, `Supabase (${context}): ${msg}`);
}

export function isSupabaseSchemaMissing(): boolean {
  return schemaMissingDetected;
}

function getTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function safeSlug(val: string): string {
  return val.trim().replace(/[^a-zA-Z0-9_-]/g, '_');
}

function parseNum(raw: unknown): number {
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : 0;
  if (typeof raw !== 'string') return 0;
  const cleaned = raw.replace(/[^\d.,-]/g, '').trim();
  if (!cleaned) return 0;
  const normalized =
    cleaned.includes(',') && cleaned.includes('.')
      ? cleaned.replace(/\./g, '').replace(',', '.')
      : cleaned.replace(/\./g, '').replace(',', '.');
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : 0;
}

function normalizeRemark(raw: unknown): '' | 'NPD' | 'ENHANCMENT' {
  if (raw === 'NPD' || raw === 'ENHANCMENT') return raw;
  return '';
}

export function getSubmissionSupabaseId(record: SubmissionRecord): string {
  const safeId = (record.id || '').trim();
  if (safeId) return `v2:${safeId}`;
  return `v2:${safeSlug(record.menu || 'report')}:${safeSlug(record.outlet || 'default')}:${record.ts}`;
}

function getStoreSupabaseId(jenis: string, outlet: string): string {
  return `store:${safeSlug(jenis)}:${safeSlug(outlet || 'default')}`;
}

function dispatchSafe(eventName: string): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(eventName));
  }
}

/* ==========================================================================
   MENU (public.menu)
   ========================================================================== */

export async function fetchMenuRowsFromSupabase(): Promise<SupabaseMenuRow[] | null> {
  try {
    const { data, error } = await supabase
      .from('menu')
      .select('id, name, category, price, remark, is_custom, is_deleted, updated_at')
      .eq('is_deleted', false);
    if (error) {
      handleSupabaseError('fetch menu', error);
      return null;
    }
    markSupabaseHealthy();
    return (Array.isArray(data) ? data : []).map((row) => ({
      id: String(row.id ?? ''),
      name: String(row.name ?? ''),
      category: String(row.category ?? ''),
      price: Math.max(0, Number(row.price) || 0),
      remark: normalizeRemark(row.remark),
      is_custom: Boolean(row.is_custom),
      is_deleted: Boolean(row.is_deleted),
      updated_at: typeof row.updated_at === 'string' ? row.updated_at : undefined,
    }));
  } catch (err) {
    handleSupabaseError('fetch menu', err);
    return null;
  }
}

export async function upsertMenuRowsToSupabase(
  rows: Array<Omit<SupabaseMenuRow, 'updated_at'>>,
): Promise<boolean> {
  if (!rows.length) return true;
  try {
    const nowIso = new Date().toISOString();
    const payload = rows.map((r) => ({
      id: r.id,
      name: r.name,
      category: r.category,
      price: Math.max(0, Math.round(Number(r.price) || 0)),
      remark: normalizeRemark(r.remark),
      is_custom: Boolean(r.is_custom),
      is_deleted: Boolean(r.is_deleted),
      updated_at: nowIso,
    }));
    const { error } = await supabase
      .from('menu')
      .upsert(payload, { onConflict: 'id' });
    if (error) {
      handleSupabaseError('upsert menu', error);
      return false;
    }
    markSupabaseHealthy();
    return true;
  } catch (err) {
    handleSupabaseError('upsert menu', err);
    return false;
  }
}

export async function deleteMenuRowFromSupabase(itemId: string): Promise<boolean> {
  if (!itemId) return false;
  try {
    const { error } = await supabase.from('menu').delete().eq('id', itemId);
    if (error) {
      handleSupabaseError('delete menu', error);
      return false;
    }
    markSupabaseHealthy();
    return true;
  } catch (err) {
    handleSupabaseError('delete menu', err);
    return false;
  }
}

export interface SharedCatalogMergeBase {
  defaultItems: ReadonlyArray<{
    id: string;
    name: string;
    category: string;
    price: number;
    remark?: '' | 'NPD' | 'ENHANCMENT';
  }>;
}

let catalogBaseRef: SharedCatalogMergeBase | null = null;

export function registerMenuCatalogBase(base: SharedCatalogMergeBase): void {
  catalogBaseRef = base;
}

function applyMenuRowsToLocalCache(rows: SupabaseMenuRow[]): boolean {
  if (!catalogBaseRef) return false;
  const defaultMap = new Map(catalogBaseRef.defaultItems.map((it) => [it.id, it]));
  const customItems: Array<{
    id: string;
    name: string;
    category: string;
    price: number;
    remark?: '' | 'NPD' | 'ENHANCMENT';
    isCustom: true;
  }> = [];
  const priceOverrides: Record<string, number> = {};
  const remarkOverrides: Record<string, '' | 'NPD' | 'ENHANCMENT'> = {};
  let latestTs = 0;

  for (const row of rows) {
    if (!row.id || row.is_deleted) continue;
    const rowTs = row.updated_at ? Date.parse(row.updated_at) : 0;
    if (Number.isFinite(rowTs) && rowTs > latestTs) latestTs = rowTs;

    const base = defaultMap.get(row.id);
    if (base && !row.is_custom) {
      if (row.price !== base.price) {
        priceOverrides[row.id] = row.price;
      }
      const baseRemark = base.remark ?? '';
      if ((row.remark || '') !== baseRemark) {
        remarkOverrides[row.id] = normalizeRemark(row.remark);
      }
    } else {
      customItems.push({
        id: row.id,
        name: row.name,
        category: row.category,
        price: row.price,
        ...(row.remark ? { remark: row.remark } : {}),
        isCustom: true,
      });
    }
  }

  try {
    const nextPayload = {
      customItems,
      priceOverrides,
      remarkOverrides,
      updatedAt: latestTs || Date.now(),
    };
    localStorage.setItem(
      SHARED_MENU_CATALOG_STORAGE_KEY,
      JSON.stringify(nextPayload),
    );
    return true;
  } catch {
    return false;
  }
}

export async function syncMenuCatalogToSupabase(
  customItems: ReadonlyArray<{
    id: string;
    name: string;
    category: string;
    price: number;
    remark?: '' | 'NPD' | 'ENHANCMENT';
  }>,
  priceOverrides: Record<string, number>,
  remarkOverrides: Record<string, '' | 'NPD' | 'ENHANCMENT'>,
): Promise<boolean> {
  const rows: Array<Omit<SupabaseMenuRow, 'updated_at'>> = [];
  if (catalogBaseRef) {
    for (const base of catalogBaseRef.defaultItems) {
      const price =
        typeof priceOverrides[base.id] === 'number'
          ? priceOverrides[base.id]
          : base.price;
      const remark = Object.prototype.hasOwnProperty.call(remarkOverrides, base.id)
        ? normalizeRemark(remarkOverrides[base.id])
        : normalizeRemark(base.remark);
      rows.push({
        id: base.id,
        name: base.name,
        category: base.category,
        price,
        remark,
        is_custom: false,
        is_deleted: false,
      });
    }
  }
  for (const item of customItems) {
    const price =
      typeof priceOverrides[item.id] === 'number'
        ? priceOverrides[item.id]
        : item.price;
    const remark = Object.prototype.hasOwnProperty.call(remarkOverrides, item.id)
      ? normalizeRemark(remarkOverrides[item.id])
      : normalizeRemark(item.remark);
    rows.push({
      id: item.id,
      name: item.name,
      category: item.category,
      price,
      remark,
      is_custom: true,
      is_deleted: false,
    });
  }
  return upsertMenuRowsToSupabase(rows);
}

/* ==========================================================================
   LAPORAN (public.laporan)
   ========================================================================== */

export async function fetchLaporanRowsFromSupabase(
  outlet?: string,
): Promise<SupabaseLaporanRow[] | null> {
  try {
    let query = supabase
      .from('laporan')
      .select('id, jenis_laporan, outlet, tanggal, data, ts, updated_at')
      .order('ts', { ascending: false });
    const cleanOutlet = outlet?.trim();
    if (cleanOutlet && cleanOutlet !== 'ALL' && cleanOutlet !== 'default') {
      query = query.eq('outlet', cleanOutlet);
    }
    const { data, error } = await query;
    if (error) {
      handleSupabaseError('fetch laporan', error);
      return null;
    }
    markSupabaseHealthy();
    return (Array.isArray(data) ? data : []).map((row) => ({
      id: String(row.id ?? ''),
      jenis_laporan: String(row.jenis_laporan ?? ''),
      outlet: String(row.outlet ?? ''),
      tanggal: String(row.tanggal ?? ''),
      data: (row.data ?? {}) as Record<string, unknown>,
      ts: Number(row.ts) || 0,
      updated_at: typeof row.updated_at === 'string' ? row.updated_at : undefined,
    }));
  } catch (err) {
    handleSupabaseError('fetch laporan', err);
    return null;
  }
}

export const RSM_PROFILE_STORAGE_KEY = 'regional_service_manager_profile_v1';

export interface RegionalServiceManagerProfile {
  name: string;
  role: 'Regional Service Manager';
  updatedAt: number;
}

export async function fetchManpowerForOutletFromSupabase(
  outlet: string,
): Promise<boolean> {
  const cleanOutlet = outlet.trim();
  if (!cleanOutlet || cleanOutlet === 'ALL' || cleanOutlet === 'default') {
    return false;
  }
  try {
    const { data, error } = await supabase
      .from('laporan')
      .select('id, jenis_laporan, outlet, tanggal, data, ts, updated_at')
      .eq('jenis_laporan', 'manpower')
      .eq('outlet', cleanOutlet)
      .limit(1);
    if (error) {
      handleSupabaseError('fetch manpower outlet', error);
      return false;
    }
    markSupabaseHealthy();
    const row = Array.isArray(data) && data.length > 0 ? data[0] : null;
    if (!row) return false;
    const rawObj = row.data as { storageKey?: unknown; data?: unknown };
    if (rawObj?.data === undefined) return false;
    const key =
      typeof rawObj.storageKey === 'string' && rawObj.storageKey
        ? rawObj.storageKey
        : `manpower_${cleanOutlet}`;
    try {
      localStorage.setItem(key, JSON.stringify(rawObj.data));
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event('manpower-updated'));
      }
    } catch {
      // Ignore storage write error
    }
    return true;
  } catch (err) {
    handleSupabaseError('fetch manpower outlet', err);
    return false;
  }
}

export async function saveRegionalServiceManagerToSupabase(
  name: string,
): Promise<void> {
  const trimmed = name.trim();
  if (!trimmed) return;
  const profile: RegionalServiceManagerProfile = {
    name: trimmed,
    role: 'Regional Service Manager',
    updatedAt: Date.now(),
  };
  try {
    localStorage.setItem(RSM_PROFILE_STORAGE_KEY, JSON.stringify(profile));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('manpower-updated'));
    }
  } catch {
    // Ignore storage write error
  }
  try {
    const { error } = await supabase.from('laporan').upsert(
      [
        {
          id: 'obj:regionalServiceManager:ALL',
          jenis_laporan: 'regionalServiceManager',
          outlet: 'ALL',
          tanggal: '',
          data: {
            storageKey: RSM_PROFILE_STORAGE_KEY,
            data: profile,
          },
          ts: profile.updatedAt,
          updated_at: new Date().toISOString(),
        },
      ],
      { onConflict: 'id' },
    );
    if (error) {
      handleSupabaseError('save regional service manager', error);
      return;
    }
    markSupabaseHealthy();
  } catch (err) {
    handleSupabaseError('save regional service manager', err);
  }
}

export async function fetchRegionalServiceManagerFromSupabase(): Promise<boolean> {
  try {
    const { data, error } = await supabase
      .from('laporan')
      .select('data')
      .eq('id', 'obj:regionalServiceManager:ALL')
      .limit(1);
    if (error) {
      handleSupabaseError('fetch regional service manager', error);
      return false;
    }
    markSupabaseHealthy();
    const row = Array.isArray(data) && data.length > 0 ? data[0] : null;
    if (!row) return false;
    const rawObj = row.data as { data?: unknown };
    if (!rawObj?.data) return false;
    try {
      localStorage.setItem(RSM_PROFILE_STORAGE_KEY, JSON.stringify(rawObj.data));
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event('manpower-updated'));
      }
    } catch {
      // Ignore storage write error
    }
    return true;
  } catch (err) {
    handleSupabaseError('fetch regional service manager', err);
    return false;
  }
}

export async function saveOutletsToSupabase(outlets: string[]): Promise<void> {
  const cleaned = normalizeOutletsList(outlets);
  if (cleaned.length === 0) return;
  const updatedAt = Date.now();
  const payload = { items: cleaned, updatedAt };
  try {
    const { error } = await supabase.from('laporan').upsert(
      [
        {
          id: 'obj:appOutlets:ALL',
          jenis_laporan: 'appOutlets',
          outlet: 'ALL',
          tanggal: '',
          data: {
            storageKey: OUTLETS_STORAGE_KEY,
            data: payload,
          },
          ts: updatedAt,
          updated_at: new Date().toISOString(),
        },
      ],
      { onConflict: 'id' },
    );
    if (error) {
      handleSupabaseError('save outlets list', error);
      return;
    }
    markSupabaseHealthy();
  } catch (err) {
    handleSupabaseError('save outlets list', err);
  }
}

export async function fetchOutletsFromSupabase(): Promise<boolean> {
  try {
    const { data, error } = await supabase
      .from('laporan')
      .select('data')
      .eq('id', 'obj:appOutlets:ALL')
      .limit(1);
    if (error) {
      handleSupabaseError('fetch outlets list', error);
      return false;
    }
    markSupabaseHealthy();
    const row = Array.isArray(data) && data.length > 0 ? data[0] : null;
    if (!row) return false;
    const rawObj = row.data as { data?: unknown };
    const incoming = rawObj?.data as { items?: unknown; updatedAt?: number } | undefined;
    const items = normalizeOutletsList(incoming);
    if (items.length === 0) return false;
    const incomingUpdatedAt = Number(incoming?.updatedAt ?? 0);
    try {
      const existingRaw = localStorage.getItem(OUTLETS_STORAGE_KEY);
      if (existingRaw) {
        const existingParsed = JSON.parse(existingRaw) as { updatedAt?: number };
        const localUpdatedAt = Number(existingParsed?.updatedAt ?? 0);
        if (localUpdatedAt > incomingUpdatedAt) {
          return false;
        }
      }
    } catch {
      // Fall through to apply cloud list
    }
    applyOutletsList(items, { persist: true, updatedAt: incomingUpdatedAt || Date.now() });
    return true;
  } catch (err) {
    handleSupabaseError('fetch outlets list', err);
    return false;
  }
}

export async function deleteSubmissionFromSupabase(
  record: Pick<SubmissionRecord, 'id' | 'menu' | 'outlet' | 'ts'>,
): Promise<boolean> {
  try {
    const rowId = getSubmissionSupabaseId(record as SubmissionRecord);
    const { error } = await supabase.from('laporan').delete().eq('id', rowId);
    if (error) {
      handleSupabaseError('delete laporan', error);
      return false;
    }
    markSupabaseHealthy();
    return true;
  } catch (err) {
    handleSupabaseError('delete laporan', err);
    return false;
  }
}

export async function syncSubmissionsForOutletToSupabase(
  outlet: string,
  submissions: SubmissionRecord[],
): Promise<boolean> {
  const cleanOutlet = outlet.trim();
  if (!cleanOutlet || cleanOutlet === 'default') return false;
  try {
    const nowIso = new Date().toISOString();
    const desiredIds = new Set<string>();
    const rows = submissions.map((rec) => {
      const id = getSubmissionSupabaseId(rec);
      desiredIds.add(id);
      return {
        id,
        jenis_laporan: rec.menu || 'report',
        outlet: rec.outlet?.trim() || cleanOutlet,
        tanggal: rec.date || '',
        data: rec as unknown as Record<string, unknown>,
        ts: Number(rec.ts) || Date.now(),
        updated_at: nowIso,
      };
    });

    // Fetch existing v2 submission IDs for this outlet so deletions are propagated
    const { data: existingRows, error: listErr } = await supabase
      .from('laporan')
      .select('id')
      .eq('outlet', cleanOutlet)
      .like('id', 'v2:%');
    if (listErr) {
      handleSupabaseError('list laporan', listErr);
      return false;
    }

    const toDelete = (Array.isArray(existingRows) ? existingRows : [])
      .map((r) => String(r.id ?? ''))
      .filter((id) => id && !desiredIds.has(id));

    if (rows.length > 0) {
      const { error: upsertErr } = await supabase
        .from('laporan')
        .upsert(rows, { onConflict: 'id' });
      if (upsertErr) {
        handleSupabaseError('upsert laporan', upsertErr);
        return false;
      }
    }

    if (toDelete.length > 0) {
      const { error: delErr } = await supabase
        .from('laporan')
        .delete()
        .in('id', toDelete);
      if (delErr) {
        handleSupabaseError('delete removed laporan', delErr);
        return false;
      }
    }

    markSupabaseHealthy();
    return true;
  } catch (err) {
    handleSupabaseError('sync submissions', err);
    return false;
  }
}

export async function syncAuxiliaryStoreToSupabase(
  jenis: string,
  outlet: string,
  payload: Record<string, unknown>,
): Promise<boolean> {
  const cleanOutlet = outlet.trim();
  if (!jenis || !cleanOutlet || cleanOutlet === 'default') return false;
  try {
    const row = {
      id: getStoreSupabaseId(jenis, cleanOutlet),
      jenis_laporan: jenis,
      outlet: cleanOutlet,
      tanggal: getTodayISO(),
      data: payload,
      ts: Date.now(),
      updated_at: new Date().toISOString(),
    };
    const { error } = await supabase
      .from('laporan')
      .upsert(row, { onConflict: 'id' });
    if (error) {
      handleSupabaseError(`upsert ${jenis}`, error);
      return false;
    }
    markSupabaseHealthy();
    return true;
  } catch (err) {
    handleSupabaseError(`upsert ${jenis}`, err);
    return false;
  }
}

function applyLaporanRowsToLocalCache(
  rows: SupabaseLaporanRow[],
  scopedOutlet?: string,
): {
  submissions: SubmissionRecord[];
  manpowerUpdated: boolean;
  overtimeUpdated: boolean;
  lostFoundUpdated: boolean;
  menuStrategiUpdated: boolean;
  qualityAssuranceUpdated: boolean;
  listAssetUpdated: boolean;
  competencyTestUpdated: boolean;
} {
  const activeLoggedInOutlet = (() => {
    try {
      return localStorage.getItem('inputOutlet')?.trim() || '';
    } catch {
      return '';
    }
  })();

  const submissionRows: SubmissionRecord[] = [];
  const arrayBuckets = new Map<string, Array<Record<string, unknown>>>();
  let manpowerUpdated = false;
  let overtimeUpdated = false;
  let lostFoundUpdated = false;
  let menuStrategiUpdated = false;
  let qualityAssuranceUpdated = false;
  let listAssetUpdated = false;
  let competencyTestUpdated = false;

  for (const row of rows) {
    if (row.id.startsWith('v2:')) {
      const rec = row.data as unknown as SubmissionRecord;
      if (rec && typeof rec.menu === 'string') {
        submissionRows.push({
          ...rec,
          outlet: rec.outlet || row.outlet,
          date: rec.date || row.tanggal,
          ts: Number(rec.ts) || row.ts || 0,
        });
      }
      continue;
    }

    if (ARRAY_STORE_KEYS.has(row.jenis_laporan)) {
      const rawObj = row.data as { items?: unknown };
      const items = Array.isArray(rawObj?.items)
        ? (rawObj.items as Array<Record<string, unknown>>)
        : [];
      const cur = arrayBuckets.get(row.jenis_laporan) ?? [];
      arrayBuckets.set(row.jenis_laporan, [...cur, ...items]);
      continue;
    }

    if (OBJECT_STORE_PREFIXES.has(row.jenis_laporan)) {
      const rawObj = row.data as { storageKey?: unknown; data?: unknown };
      if (rawObj?.data === undefined) continue;
      // Never overwrite another outlet's manpower cache
      if (
        row.jenis_laporan === 'manpower' &&
        activeLoggedInOutlet &&
        row.outlet !== activeLoggedInOutlet
      ) {
        continue;
      }
      const key =
        typeof rawObj.storageKey === 'string' && rawObj.storageKey
          ? rawObj.storageKey
          : `${row.jenis_laporan}_${row.outlet}`;
      try {
        if (
          row.jenis_laporan === 'managerTableVisit' ||
          row.jenis_laporan === 'guestComplaintReport' ||
          row.jenis_laporan === 'operationalIssue' ||
          row.jenis_laporan === 'appOutlets'
        ) {
          try {
            const existingRaw = localStorage.getItem(key);
            if (existingRaw) {
              const existingParsed = JSON.parse(existingRaw) as { updatedAt?: number };
              const incomingUpdatedAt = Number(
                (rawObj.data as { updatedAt?: number } | null)?.updatedAt ?? 0,
              );
              const localUpdatedAt = Number(existingParsed?.updatedAt ?? 0);
              if (localUpdatedAt > incomingUpdatedAt) {
                continue;
              }
            }
          } catch {
            // Fall through to apply incoming cloud payload
          }
        }
        if (row.jenis_laporan === 'appOutlets') {
          const incoming = rawObj.data as { items?: unknown; updatedAt?: number } | undefined;
          const items = normalizeOutletsList(incoming);
          if (items.length > 0) {
            applyOutletsList(items, {
              persist: true,
              updatedAt: Number(incoming?.updatedAt ?? Date.now()),
            });
          }
          continue;
        }
        localStorage.setItem(key, JSON.stringify(rawObj.data));
        if (row.jenis_laporan === 'manpower' || row.jenis_laporan === 'regionalServiceManager') {
          manpowerUpdated = true;
        }
        if (row.jenis_laporan === 'overtime') overtimeUpdated = true;
        if (row.jenis_laporan === 'lostFound') lostFoundUpdated = true;
        if (row.jenis_laporan === 'menuStrategi') menuStrategiUpdated = true;
        if (row.jenis_laporan === 'qualityAssurance') qualityAssuranceUpdated = true;
        if (row.jenis_laporan === 'listAsset') listAssetUpdated = true;
        if (row.jenis_laporan === 'competencyTest') competencyTestUpdated = true;
        if (row.jenis_laporan === 'competencyMateri') {
          try {
            window.dispatchEvent(new Event('competencymateri-updated'));
          } catch {
            // Ignore dispatch error
          }
        }
        if (row.jenis_laporan === 'manpowerSchedule') {
          try {
            window.dispatchEvent(new Event('manpowerschedule-updated'));
          } catch {
            // Ignore dispatch error
          }
        }
        if (row.jenis_laporan === 'menuProjection') {
          try {
            window.dispatchEvent(new Event('menuprojection-updated'));
          } catch {
            // Ignore dispatch error
          }
        }
        if (row.jenis_laporan === 'managerTableVisit') {
          try {
            window.dispatchEvent(new Event('managertablevisit-updated'));
          } catch {
            // Ignore dispatch error
          }
        }
        if (row.jenis_laporan === 'guestComplaintReport') {
          try {
            window.dispatchEvent(new Event('guestcomplaint-updated'));
          } catch {
            // Ignore dispatch error
          }
        }
        if (row.jenis_laporan === 'operationalIssue') {
          try {
            window.dispatchEvent(new Event('operationalissue-updated'));
          } catch {
            // Ignore dispatch error
          }
        }
        if (row.jenis_laporan === 'tableCapacity') {
          try {
            window.dispatchEvent(new Event('tablecapacity-updated'));
          } catch {
            // Ignore dispatch error
          }
        }
      } catch {
        // Ignore storage write error
      }
    }
  }

  // Merge v2_data cleanly
  try {
    const cleanScoped =
      scopedOutlet && scopedOutlet !== 'ALL' && scopedOutlet !== 'default'
        ? scopedOutlet.trim()
        : '';
    if (cleanScoped) {
      const raw = localStorage.getItem('v2_data');
      const localArr: SubmissionRecord[] = raw ? JSON.parse(raw) : [];
      const others = (Array.isArray(localArr) ? localArr : []).filter(
        (r) => (r.outlet ?? '').trim() !== cleanScoped,
      );
      const merged = [...others, ...submissionRows].sort(
        (a, b) => (b.ts || 0) - (a.ts || 0),
      );
      localStorage.setItem('v2_data', JSON.stringify(merged));
    } else if (rows.some((r) => r.id.startsWith('v2:')) || rows.length === 0) {
      // Full fetch across all outlets: replace v2_data only when table has rows
      if (submissionRows.length > 0) {
        const sorted = [...submissionRows].sort((a, b) => (b.ts || 0) - (a.ts || 0));
        localStorage.setItem('v2_data', JSON.stringify(sorted));
      }
    }
  } catch {
    // Ignore storage write error
  }

  // Merge auxiliary array stores cleanly
  for (const storeKey of ARRAY_STORE_KEYS) {
    if (!arrayBuckets.has(storeKey)) continue;
    const fetchedItems = arrayBuckets.get(storeKey) ?? [];
    try {
      const cleanScoped =
        scopedOutlet && scopedOutlet !== 'ALL' && scopedOutlet !== 'default'
          ? scopedOutlet.trim()
          : '';
      if (cleanScoped) {
        const raw = localStorage.getItem(storeKey);
        const localArr: Array<{ outlet?: string }> = raw ? JSON.parse(raw) : [];
        const others = (Array.isArray(localArr) ? localArr : []).filter(
          (item) =>
            (item?.outlet ?? '').trim() !== '' &&
            item.outlet?.trim() !== cleanScoped,
        );
        localStorage.setItem(storeKey, JSON.stringify([...others, ...fetchedItems]));
      } else {
        localStorage.setItem(storeKey, JSON.stringify(fetchedItems));
      }
    } catch {
      // Ignore storage write error
    }
  }

  return {
    submissions: submissionRows,
    manpowerUpdated,
    overtimeUpdated,
    lostFoundUpdated,
    menuStrategiUpdated,
    qualityAssuranceUpdated,
    listAssetUpdated,
    competencyTestUpdated,
  };
}

/* ==========================================================================
   DASHBOARD STATS (public.dashboard_stats)
   ========================================================================== */

function computeStatsSnapshotForOutlet(
  outlet: string,
  todayISO: string,
  allSubmissions: SubmissionRecord[],
  menuSalesByOutlet: Map<string, Record<string, Record<string, number>>>,
  lostFoundByOutlet: Map<string, Array<{ tanggalTemuan?: string; tanggalInput?: string }>>,
): Omit<SupabaseDashboardStatsRow, 'updated_at'> {
  const monthPrefix = todayISO.slice(0, 7);
  const scoped =
    outlet === 'ALL'
      ? allSubmissions
      : allSubmissions.filter((r) => (r.outlet ?? '').trim() === outlet);

  let todayRevenue = 0;
  let mtdRevenue = 0;
  let todayCover = 0;
  let mtdCover = 0;

  for (const rec of scoped) {
    if (rec.menu !== 'dailyRevenue') continue;
    const d = rec.date || '';
    const lunchRev = parseNum(rec.vals?.[1]);
    const dinnerRev = parseNum(rec.vals?.[4]);
    const closingRev = parseNum(rec.vals?.[11]);
    const rev = closingRev > 0 ? closingRev : lunchRev + dinnerRev;

    const lunchCov = parseNum(rec.vals?.[0]);
    const dinnerCov = parseNum(rec.vals?.[3]);
    const closingCov = parseNum(rec.vals?.[10]);
    const cov = closingCov > 0 ? closingCov : lunchCov + dinnerCov;

    if (d === todayISO) {
      todayRevenue += rev;
      todayCover += cov;
    }
    if (d.startsWith(monthPrefix) && d <= todayISO) {
      mtdRevenue += rev;
      mtdCover += cov;
    }
  }

  const targetOutlets = outlet === 'ALL' ? [...OUTLETS] : [outlet];
  let todayMenuQty = 0;
  let mtdMenuQty = 0;
  let todayLostFound = 0;
  let totalLostFound = 0;

  for (const o of targetOutlets) {
    const salesByDate = menuSalesByOutlet.get(o);
    if (salesByDate) {
      for (const [d, dayMap] of Object.entries(salesByDate)) {
        if (!dayMap || typeof dayMap !== 'object') continue;
        let dayTotal = 0;
        for (const q of Object.values(dayMap)) {
          dayTotal += Math.max(0, Number(q) || 0);
        }
        if (d === todayISO) todayMenuQty += dayTotal;
        if (d.startsWith(monthPrefix) && d <= todayISO) mtdMenuQty += dayTotal;
      }
    }
    const lfItems = lostFoundByOutlet.get(o) ?? [];
    totalLostFound += lfItems.length;
    for (const item of lfItems) {
      if ((item.tanggalTemuan || item.tanggalInput || '') === todayISO) {
        todayLostFound += 1;
      }
    }
  }

  return {
    id: `${safeSlug(outlet)}:${todayISO}`,
    outlet,
    tanggal: todayISO,
    today_revenue: Math.round(todayRevenue),
    mtd_revenue: Math.round(mtdRevenue),
    today_cover: Math.round(todayCover),
    mtd_cover: Math.round(mtdCover),
    today_menu_qty: Math.round(todayMenuQty),
    today_lost_found: Math.round(todayLostFound),
    total_reports: scoped.length,
    stats_json: {
      mtd_menu_qty: Math.round(mtdMenuQty),
      total_lost_found: Math.round(totalLostFound),
      outlet_count: outlet === 'ALL' ? OUTLETS.length : 1,
    },
  };
}

export async function recomputeAndSaveDashboardStatsToSupabase(
  laporanRows?: SupabaseLaporanRow[],
): Promise<boolean> {
  try {
    const rows = laporanRows ?? (await fetchLaporanRowsFromSupabase());
    if (!rows) return false;

    const submissions: SubmissionRecord[] = [];
    const menuSalesByOutlet = new Map<string, Record<string, Record<string, number>>>();
    const lostFoundByOutlet = new Map<
      string,
      Array<{ tanggalTemuan?: string; tanggalInput?: string }>
    >();

    for (const row of rows) {
      if (row.id.startsWith('v2:')) {
        const rec = row.data as unknown as SubmissionRecord;
        if (rec && typeof rec.menu === 'string') {
          submissions.push({
            ...rec,
            outlet: rec.outlet || row.outlet,
            date: rec.date || row.tanggal,
            ts: Number(rec.ts) || row.ts || 0,
          });
        }
      } else if (row.jenis_laporan === 'menuStrategi') {
        const payload = row.data as {
          data?: { salesByDate?: Record<string, Record<string, number>> };
        };
        if (payload?.data?.salesByDate && typeof payload.data.salesByDate === 'object') {
          menuSalesByOutlet.set(row.outlet, payload.data.salesByDate);
        }
      } else if (row.jenis_laporan === 'lostFound') {
        const payload = row.data as {
          data?: { items?: Array<{ tanggalTemuan?: string; tanggalInput?: string }> };
        };
        if (Array.isArray(payload?.data?.items)) {
          lostFoundByOutlet.set(row.outlet, payload.data.items);
        }
      }
    }

    const todayISO = getTodayISO();
    const nowIso = new Date().toISOString();
    const allOutletIds = Array.from(
      new Set([
        'ALL',
        ...OUTLETS,
        ...submissions.map((s) => (s.outlet ?? '').trim()).filter(Boolean),
      ]),
    );

    const statsRows = allOutletIds.map((outlet) => ({
      ...computeStatsSnapshotForOutlet(
        outlet,
        todayISO,
        submissions,
        menuSalesByOutlet,
        lostFoundByOutlet,
      ),
      updated_at: nowIso,
    }));

    const { error } = await supabase
      .from('dashboard_stats')
      .upsert(statsRows, { onConflict: 'id' });
    if (error) {
      handleSupabaseError('upsert dashboard_stats', error);
      return false;
    }
    markSupabaseHealthy();
    return true;
  } catch (err) {
    handleSupabaseError('recompute dashboard_stats', err);
    return false;
  }
}

export async function fetchDashboardStatsFromSupabase(
  outlet?: string,
): Promise<SupabaseDashboardStatsRow[] | null> {
  try {
    let query = supabase
      .from('dashboard_stats')
      .select(
        'id, outlet, tanggal, today_revenue, mtd_revenue, today_cover, mtd_cover, today_menu_qty, today_lost_found, total_reports, stats_json, updated_at',
      )
      .order('tanggal', { ascending: false });
    const cleanOutlet = outlet?.trim();
    if (cleanOutlet) {
      query = query.eq('outlet', cleanOutlet);
    }
    const { data, error } = await query;
    if (error) {
      handleSupabaseError('fetch dashboard_stats', error);
      return null;
    }
    markSupabaseHealthy();
    return (Array.isArray(data) ? data : []) as SupabaseDashboardStatsRow[];
  } catch (err) {
    handleSupabaseError('fetch dashboard_stats', err);
    return null;
  }
}

/* ==========================================================================
   FULL REFRESH (pull latest menu + laporan + recompute dashboard_stats)
   ========================================================================== */

let refreshInFlight: Promise<boolean> | null = null;

export async function refreshAllFromSupabase(outlet?: string): Promise<boolean> {
  if (refreshInFlight) return refreshInFlight;

  refreshInFlight = (async () => {
    const [menuRows, laporanRows] = await Promise.all([
      fetchMenuRowsFromSupabase(),
      fetchLaporanRowsFromSupabase(outlet),
    ]);

    let menuUpdated = false;
    if (menuRows && catalogBaseRef) {
      if (menuRows.length === 0) {
        // Seed default catalog into empty Supabase menu table once
        let customItems: Array<{
          id: string;
          name: string;
          category: string;
          price: number;
          remark?: '' | 'NPD' | 'ENHANCMENT';
        }> = [];
        let priceOverrides: Record<string, number> = {};
        let remarkOverrides: Record<string, '' | 'NPD' | 'ENHANCMENT'> = {};
        try {
          const raw = localStorage.getItem(SHARED_MENU_CATALOG_STORAGE_KEY);
          if (raw) {
            const parsed = JSON.parse(raw) as {
              customItems?: typeof customItems;
              priceOverrides?: typeof priceOverrides;
              remarkOverrides?: typeof remarkOverrides;
            };
            if (Array.isArray(parsed.customItems)) customItems = parsed.customItems;
            if (parsed.priceOverrides) priceOverrides = parsed.priceOverrides;
            if (parsed.remarkOverrides) remarkOverrides = parsed.remarkOverrides;
          }
        } catch {
          // Ignore malformed local catalog
        }
        await syncMenuCatalogToSupabase(customItems, priceOverrides, remarkOverrides);
      } else {
        menuUpdated = applyMenuRowsToLocalCache(menuRows);
      }
    }

    let laporanResult = {
      submissions: [] as SubmissionRecord[],
      manpowerUpdated: false,
      overtimeUpdated: false,
      lostFoundUpdated: false,
      menuStrategiUpdated: false,
      qualityAssuranceUpdated: false,
      listAssetUpdated: false,
      competencyTestUpdated: false,
    };

    if (laporanRows) {
      laporanResult = applyLaporanRowsToLocalCache(laporanRows, outlet);
      // Keep dashboard_stats fresh from Supabase data (only recompute when full list fetched or has rows)
      if (!outlet || outlet === 'ALL') {
        void recomputeAndSaveDashboardStatsToSupabase(laporanRows);
      } else {
        void recomputeAndSaveDashboardStatsToSupabase();
      }
    }

    const updatedAny = Boolean(menuRows || laporanRows);
    if (updatedAny) {
      dispatchSafe(SUPABASE_SYNC_UPDATED_EVENT);
      if (laporanResult.manpowerUpdated) dispatchSafe('manpower-updated');
      if (laporanResult.overtimeUpdated) dispatchSafe('overtime-updated');
      if (laporanResult.lostFoundUpdated) dispatchSafe('lostfound-updated');
      if (laporanResult.qualityAssuranceUpdated) {
        dispatchSafe('qualityassurance-updated');
      }
      if (laporanResult.listAssetUpdated) {
        dispatchSafe('listasset-updated');
      }
      if (laporanResult.competencyTestUpdated) {
        dispatchSafe('competencytest-updated');
      }
      if (menuUpdated || laporanResult.menuStrategiUpdated) {
        dispatchSafe('menustrategi-updated');
      }
    }

    return updatedAny;
  })().finally(() => {
    refreshInFlight = null;
  });

  return refreshInFlight;
}
