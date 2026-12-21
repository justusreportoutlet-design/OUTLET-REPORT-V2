import {
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  setDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { auth, db } from '../firebase';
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
const REALTIME_SIGNAL_COLLECTION = 'system';
const REALTIME_SIGNAL_DOC_ID = 'realtime_sync';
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

let signalUnsub: Unsubscribe | null = null;
let fallbackPollTimer: ReturnType<typeof setInterval> | null = null;
let lastSentSignalAt = 0;
let lastAppliedSignalAt = 0;
let firebaseSignalFailed = false;
let warnedSignalError = false;
let activeSyncRefCount = 0;

function isFirebaseQuotaOrUnavailable(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const code = String((err as { code?: unknown }).code ?? '').toLowerCase();
  const msg = String((err as { message?: unknown }).message ?? '').toLowerCase();
  return (
    code.includes('resource-exhausted') ||
    code.includes('quota') ||
    code.includes('permission-denied') ||
    code.includes('unavailable') ||
    msg.includes('resource-exhausted') ||
    msg.includes('quota') ||
    msg.includes('permission') ||
    msg.includes('offline')
  );
}

function warnSignalOnce(message: string): void {
  if (warnedSignalError) return;
  warnedSignalError = true;
  console.warn(message);
}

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
  if (signalUnsub) {
    try {
      signalUnsub();
    } catch {
      // Ignore unsubscribe error
    }
    signalUnsub = null;
  }
}

/**
 * Sends a single lightweight realtime signal to Firestore (system/realtime_sync).
 * Never stores full data in Firestore. Gracefully falls back to 15s polling if quota fails.
 */
export async function emitRealtimeSignal(source: RealtimeSource): Promise<void> {
  const ts = Date.now();
  lastSentSignalAt = ts;
  if (firebaseSignalFailed) {
    startFallbackPolling();
    return;
  }
  try {
    await setDoc(
      doc(db, REALTIME_SIGNAL_COLLECTION, REALTIME_SIGNAL_DOC_ID),
      {
        updatedAt: ts,
        source,
      },
      { merge: true },
    );
  } catch (err) {
    if (isFirebaseQuotaOrUnavailable(err)) {
      firebaseSignalFailed = true;
    }
    warnSignalOnce(
      'Sinyal realtime Firebase tidak tersedia / kuota habis. Aplikasi tetap menyimpan ke Supabase dan beralih ke polling otomatis setiap 15 detik.',
    );
    startFallbackPolling();
  }
}

/**
 * Subscribes ONLY to Firestore system/realtime_sync and pulls latest data from Supabase.
 * Automatically switches to 15-second Supabase polling if Firestore errors or quota runs out.
 */
export function initHybridRealtimeSync(): () => void {
  activeSyncRefCount += 1;

  // Always pull initial fresh data from Supabase regardless of Firebase status
  void refreshAllFromSupabase();

  if (!signalUnsub) {
    if (firebaseSignalFailed) {
      startFallbackPolling();
    } else {
      try {
        signalUnsub = onSnapshot(
          doc(db, REALTIME_SIGNAL_COLLECTION, REALTIME_SIGNAL_DOC_ID),
          (snap) => {
            if (!snap.exists()) return;
            const data = snap.data() as { updatedAt?: unknown; source?: unknown } | undefined;
            const ts =
              typeof data?.updatedAt === 'number' && Number.isFinite(data.updatedAt)
                ? data.updatedAt
                : 0;
            // Ignore self-emitted signal or stale snapshots
            if (ts <= 0 || ts === lastSentSignalAt || ts <= lastAppliedSignalAt) {
              return;
            }
            lastAppliedSignalAt = ts;
            firebaseSignalFailed = false;
            stopFallbackPolling();
            void refreshAllFromSupabase();
          },
          (err) => {
            if (isFirebaseQuotaOrUnavailable(err)) {
              firebaseSignalFailed = true;
            }
            stopSignalListener();
            warnSignalOnce(
              'Listener realtime Firebase gagal / kuota habis. Beralih otomatis ke polling Supabase setiap 15 detik.',
            );
            startFallbackPolling();
          },
        );
      } catch (err) {
        if (isFirebaseQuotaOrUnavailable(err)) {
          firebaseSignalFailed = true;
        }
        warnSignalOnce(
          'Gagal memasang listener sinyal Firebase. Beralih otomatis ke polling Supabase setiap 15 detik.',
        );
        startFallbackPolling();
      }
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
    | 'overtime'
    | 'mtd_budget'
    | 'lostFound'
    | 'menuStrategi'
    | 'qualityAssurance'
    | 'listAsset'
    | 'competencyTest',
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

    // Wrap Firestore membership/session checks so exhausted Firebase quota doesn't block login
    try {
      const activeQ = query(
        collection(db, 'activeSessions'),
        where('email', '==', emailNorm),
        where('outletId', '==', outlet),
      );
      const activeSnap = await getDocs(activeQ);
      const activeByOtherUid = activeSnap.docs.some((d) => {
        const data = d.data() as { uid?: string };
        return data.uid !== uid;
      });
      if (activeByOtherUid) {
        await signOut(auth);
        return {
          ok: false,
          error: `DITOLAK: Email ${emailNorm} sudah login oleh akun lain di outlet ${outlet}.`,
        };
      }

      const membersSnap = await getDocs(collection(db, 'outlets', outlet, 'members'));
      let usedByOther = false;
      membersSnap.forEach((d) => {
        const data = d.data() as { email?: string };
        if (data.email?.toLowerCase() === emailNorm && d.id !== uid) {
          usedByOther = true;
        }
      });
      if (usedByOther) {
        await signOut(auth);
        return {
          ok: false,
          error: `DITOLAK: Email ${emailNorm} sudah terdaftar pada akun lain di outlet ${outlet}.`,
        };
      }

      const memberRef = doc(db, 'outlets', outlet, 'members', uid);
      const memberExisting = await getDoc(memberRef);
      if (!memberExisting.exists()) {
        await setDoc(memberRef, {
          uid,
          email: emailNorm,
          outletId: outlet,
          joinedAt: Date.now(),
        });
      }

      await setDoc(
        doc(db, 'activeSessions', `${uid}_${outlet}`),
        {
          uid,
          email: emailNorm,
          outletId: outlet,
          loginAt: Date.now(),
        },
        { merge: true },
      );
    } catch (sessionErr) {
      if (isFirebaseQuotaOrUnavailable(sessionErr)) {
        firebaseSignalFailed = true;
        startFallbackPolling();
        warnSignalOnce(
          'Kuota Firestore sedang habis saat cek sesi login. Login tetap dilanjutkan dengan data Supabase.',
        );
      } else {
        throw sessionErr;
      }
    }

    localStorage.setItem('inputOutlet', outlet);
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

export async function logoutOutlet(outletId?: string): Promise<void> {
  const outlet = resolveOutletId(outletId);
  try {
    if (auth.currentUser && outlet && outlet !== 'default') {
      await deleteDoc(
        doc(db, 'activeSessions', `${auth.currentUser.uid}_${outlet}`),
      );
    }
  } catch {
    // Ignore session cleanup error if already deleted or quota exceeded
  }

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
