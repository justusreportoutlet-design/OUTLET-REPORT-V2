import {
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { auth } from '../firebase';
import { supabase } from '../supabase';
import type { SubmissionRecord } from '../types/report';
import {
  SUPABASE_SYNC_UPDATED_EVENT,
  deleteMenuRowFromSupabase,
  deleteSubmissionFromSupabase,
  fetchDashboardStatsFromSupabase,
  recomputeAndSaveDashboardStatsToSupabase,
  refreshAllFromSupabase,
  syncAuxiliaryStoreToSupabase,
  syncMenuCatalogToSupabase,
  syncSubmissionsForOutletToSupabase,
  type RealtimeSource,
} from './supabaseSync';

export const CLOUD_DATA_UPDATED_EVENT = SUPABASE_SYNC_UPDATED_EVENT;
const REALTIME_CHANNEL_NAME = 'outlet_realtime_sync';
const REALTIME_EVENT_NAME = 'sync';
const FALLBACK_POLL_INTERVAL_MS = 15_000;

declare global {
  interface Window {
    _cloudData?: Record<string, Record<string, unknown>>;
    loadOutletData?: (outletId?: string) => Promise<Record<string, Record<string, unknown>>>;
    saveToCloud?: (
      key: string,
      obj: Record<string, unknown>,
      outletId?: string,
    ) => Promise<void>;
    loginOutlet?: (outletId: string) => Promise<boolean>;
    logoutOutlet?: (outletId?: string) => Promise<void>;
  }
}

let realtimeChannel: RealtimeChannel | null = null;
let fallbackPollTimer: ReturnType<typeof setInterval> | null = null;
let lastSentSignalAt = 0;
let lastAppliedSignalAt = 0;
let activeSyncRefCount = 0;

function startFallbackPolling(): void {
  if (fallbackPollTimer !== null) return;
  fallbackPollTimer = setInterval(() => {
    void refreshAllFromSupabase();
  }, FALLBACK_POLL_INTERVAL_MS);
}

function stopFallbackPolling(): void {
  if (fallbackPollTimer !== null) {
    clearInterval(fallbackPollTimer);
    fallbackPollTimer = null;
  }
}

function stopSignalListener(): void {
  if (realtimeChannel) {
    const ch = realtimeChannel;
    realtimeChannel = null;
    try {
      void supabase.removeChannel(ch);
    } catch {
      // Ignore unsubscribe error
    }
  }
}

/**
 * Sends a lightweight realtime broadcast signal via Supabase Realtime.
 * Avoids unreachable Firestore connections and falls back silently to polling.
 */
export async function emitRealtimeSignal(source: RealtimeSource): Promise<void> {
  const ts = Date.now();
  lastSentSignalAt = ts;
  if (!realtimeChannel) {
    startFallbackPolling();
    return;
  }
  try {
    await realtimeChannel.send({
      type: 'broadcast',
      event: REALTIME_EVENT_NAME,
      payload: {
        updatedAt: ts,
        source,
      },
    });
  } catch {
    startFallbackPolling();
  }
}

/**
 * Subscribes to Supabase Realtime Broadcast for instant cross-device sync
 * and falls back automatically to 15-second Supabase polling if unavailable.
 */
export function initHybridRealtimeSync(): () => void {
  activeSyncRefCount += 1;

  // Always pull initial fresh data from Supabase
  void refreshAllFromSupabase();

  if (!realtimeChannel) {
    try {
      const channel = supabase.channel(REALTIME_CHANNEL_NAME, {
        config: {
          broadcast: { self: false },
        },
      });
      channel.on(
        'broadcast',
        { event: REALTIME_EVENT_NAME },
        (message: { payload?: { updatedAt?: unknown; source?: unknown } }) => {
          const ts =
            typeof message?.payload?.updatedAt === 'number' &&
            Number.isFinite(message.payload.updatedAt)
              ? message.payload.updatedAt
              : 0;
          if (ts <= 0 || ts === lastSentSignalAt || ts <= lastAppliedSignalAt) {
            return;
          }
          lastAppliedSignalAt = ts;
          void refreshAllFromSupabase();
        },
      );
      channel.subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          stopFallbackPolling();
        } else if (
          status === 'CHANNEL_ERROR' ||
          status === 'TIMED_OUT' ||
          status === 'CLOSED'
        ) {
          startFallbackPolling();
        }
      });
      realtimeChannel = channel;
    } catch {
      startFallbackPolling();
    }
  }

  return () => {
    activeSyncRefCount = Math.max(0, activeSyncRefCount - 1);
    if (activeSyncRefCount === 0) {
      stopSignalListener();
      stopFallbackPolling();
    }
  };
}

export function resolveOutletId(outletId?: string): string {
  const fromArg = outletId?.trim();
  if (fromArg) return fromArg;
  try {
    const fromLs = localStorage.getItem('inputOutlet')?.trim();
    if (fromLs) return fromLs;
  } catch {
    // Ignore storage read error
  }
  return 'default';
}

export async function loadOutletData(
  _outletId?: string,
): Promise<Record<string, Record<string, unknown>>> {
  await refreshAllFromSupabase();
  return {};
}

export async function loadDashboardOutletData(
  targetOutletId: string,
  _activeLoggedInOutlet?: string,
): Promise<void> {
  const outlet = targetOutletId.trim();
  if (!outlet || outlet === 'default' || outlet === 'ALL') {
    await refreshAllFromSupabase();
    return;
  }
  await Promise.allSettled([
    refreshAllFromSupabase(outlet),
    fetchDashboardStatsFromSupabase(outlet),
  ]);
}

export async function loadAllOutletsDashboardData(
  _outlets: readonly string[],
  _activeLoggedInOutlet?: string,
): Promise<void> {
  await Promise.allSettled([
    refreshAllFromSupabase(),
    fetchDashboardStatsFromSupabase(),
  ]);
}

/**
 * Primary write entry kept compatible with legacy callers:
 * routes data strictly to Supabase (menu / laporan / dashboard_stats),
 * then fires the lightweight Firestore realtime signal.
 */
export async function saveToCloud(
  key: string,
  obj: Record<string, unknown>,
  outletId?: string,
): Promise<void> {
  const outlet = resolveOutletId(outletId);

  if (key === 'menuStrategiCatalog') {
    const payload = (obj.data ?? obj) as {
      customItems?: Array<{
        id: string;
        name: string;
        category: string;
        price: number;
        remark?: '' | 'NPD' | 'ENHANCMENT';
      }>;
      priceOverrides?: Record<string, number>;
      remarkOverrides?: Record<string, '' | 'NPD' | 'ENHANCMENT'>;
    };
    await syncMenuCatalogToSupabase(
      Array.isArray(payload.customItems) ? payload.customItems : [],
      payload.priceOverrides ?? {},
      payload.remarkOverrides ?? {},
    );
    await emitRealtimeSignal('menu');
    return;
  }

  if (outlet && outlet !== 'default') {
    await syncAuxiliaryStoreToSupabase(key, outlet, obj);
    void recomputeAndSaveDashboardStatsToSupabase();
    await emitRealtimeSignal('laporan');
  }
}

export async function syncLocalArrayStoreToCloud(
  storeKey:
    | 'v2_data'
    | 'data_googleReview'
    | 'data_gsi'
    | 'data_pettyCash'
    | 'data_investor',
  outletId?: string,
): Promise<void> {
  const outlet = resolveOutletId(outletId);
  if (!outlet || outlet === 'default') return;

  try {
    const raw = localStorage.getItem(storeKey);
    const arr: unknown = raw ? JSON.parse(raw) : [];
    const safeArr = Array.isArray(arr) ? arr : [];

    if (storeKey === 'v2_data') {
      const scoped = (safeArr as SubmissionRecord[]).filter(
        (r) => (r.outlet ?? '').trim() === outlet,
      );
      await syncSubmissionsForOutletToSupabase(outlet, scoped);
    } else {
      const scopedItems = (safeArr as Array<{ outlet?: string }>).filter(
        (r) => !(r.outlet ?? '').trim() || r.outlet?.trim() === outlet,
      );
      await syncAuxiliaryStoreToSupabase(storeKey, outlet, {
        outlet,
        items: scopedItems,
      });
    }

    void recomputeAndSaveDashboardStatsToSupabase();
    await emitRealtimeSignal('laporan');
  } catch {
    // Keep local storage intact on transient error
  }
}

export async function syncLocalObjectStoreToCloud(
  docPrefix:
    | 'manpower'
    | 'manpowerSchedule'
    | 'overtime'
    | 'mtd_budget'
    | 'lostFound'
    | 'menuStrategi'
    | 'menuProjection'
    | 'managerTableVisit'
    | 'guestComplaintReport'
    | 'operationalIssue'
    | 'qualityAssurance'
    | 'listAsset'
    | 'competencyTest'
    | 'tableCapacity',
  storageKey: string,
  outletId?: string,
): Promise<void> {
  const outlet = resolveOutletId(outletId);
  if (!outlet || outlet === 'default') return;

  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return;
    const data = JSON.parse(raw) as unknown;
    await syncAuxiliaryStoreToSupabase(docPrefix, outlet, {
      outlet,
      storageKey,
      data,
    });
    void recomputeAndSaveDashboardStatsToSupabase();
    await emitRealtimeSignal(docPrefix === 'menuStrategi' ? 'menu' : 'laporan');
  } catch {
    // Keep local storage intact on transient error
  }
}

export { deleteMenuRowFromSupabase, deleteSubmissionFromSupabase };

function mapFirebaseAuthError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('auth/popup-closed-by-user')) {
    return 'Login Google dibatalkan. Silakan klik tombol Masuk dengan Google lagi.';
  }
  if (msg.includes('auth/popup-blocked')) {
    return 'Popup Google Sign-In diblokir browser. Izinkan popup lalu coba lagi.';
  }
  if (msg.includes('auth/cancelled-popup-request')) {
    return 'Permintaan login sebelumnya dibatalkan. Silakan coba lagi.';
  }
  if (msg.includes('auth/unauthorized-domain')) {
    return 'Domain ini belum terdaftar di Firebase Console > Authentication > Settings > Authorized domains.';
  }
  if (msg.includes('auth/operation-not-allowed')) {
    return 'Aktifkan Google Sign-In di Firebase Console > Authentication > Sign-in method.';
  }
  if (msg.includes('permission-denied') || msg.includes('Missing or insufficient permissions')) {
    return 'Akses Firestore ditolak. Pastikan Firestore Rules sudah dipublish di Firebase Console.';
  }
  return msg;
}

export interface LoginOutletResult {
  ok: boolean;
  uid?: string;
  email?: string;
  displayName?: string;
  error?: string;
}

export async function loginOutletWithGoogle(params: {
  outlet: string;
}): Promise<LoginOutletResult> {
  const outlet = params.outlet.trim();
  if (!outlet) {
    return { ok: false, error: 'Pilih nama outlet terlebih dahulu.' };
  }

  try {
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    const cred = await signInWithPopup(auth, provider);

    const uid = cred.user.uid;
    const emailNorm = (cred.user.email || '').trim().toLowerCase();
    if (!emailNorm) {
      await signOut(auth);
      return {
        ok: false,
        error: 'Akun Google tidak memiliki alamat email yang valid.',
      };
    }

    if (outlet === 'ALL') {
      localStorage.removeItem('inputOutlet');
    } else {
      localStorage.setItem('inputOutlet', outlet);
    }
    await refreshAllFromSupabase();

    return {
      ok: true,
      uid,
      email: emailNorm,
      displayName: cred.user.displayName || '',
    };
  } catch (err) {
    return {
      ok: false,
      error: mapFirebaseAuthError(err),
    };
  }
}

export async function logoutOutlet(_outletId?: string): Promise<void> {
  try {
    await signOut(auth);
  } catch {
    // Ignore signOut error
  }
}

if (typeof window !== 'undefined') {
  window.loadOutletData = loadOutletData;
  window.saveToCloud = saveToCloud;
  window.loginOutlet = async (outletId: string) => {
    const res = await loginOutletWithGoogle({ outlet: outletId });
    return res.ok;
  };
  window.logoutOutlet = logoutOutlet;
}
