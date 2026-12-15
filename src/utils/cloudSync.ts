import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  setDoc,
  where,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import type { SubmissionRecord } from '../types/report';

export const CLOUD_DATA_UPDATED_EVENT = 'v2:cloud-updated';

declare global {
  interface Window {
    _cloudData?: Record<string, Record<string, unknown>>;
    loadOutletData?: (outletId?: string) => Promise<Record<string, Record<string, unknown>>>;
    saveToCloud?: (
      key: string,
      obj: Record<string, unknown>,
      outletId?: string,
    ) => Promise<void>;
    loginOutlet?: (
      email: string,
      password: string,
      outletId: string,
    ) => Promise<boolean>;
    logoutOutlet?: (outletId?: string) => Promise<void>;
  }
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

function mergeArrayStoreByOutlet<T extends { outlet?: string }>(
  storageKey: string,
  outlet: string,
  cloudItems: T[],
): void {
  try {
    const raw = localStorage.getItem(storageKey);
    const localArr: T[] = raw ? JSON.parse(raw) : [];
    const safeLocal = Array.isArray(localArr) ? localArr : [];
    const otherOutlets = safeLocal.filter(
      (item) => (item?.outlet ?? '').trim() !== '' && item.outlet?.trim() !== outlet,
    );
    const merged = [...otherOutlets, ...cloudItems];
    localStorage.setItem(storageKey, JSON.stringify(merged));
  } catch {
    // Ignore storage write error
  }
}

function mergeSubmissionsByOutlet(
  outlet: string,
  cloudItems: SubmissionRecord[],
): void {
  try {
    const raw = localStorage.getItem('v2_data');
    const localArr: SubmissionRecord[] = raw ? JSON.parse(raw) : [];
    const safeLocal = Array.isArray(localArr) ? localArr : [];
    const otherOutlets = safeLocal.filter((r) => (r.outlet ?? '').trim() !== outlet);
    const merged = [...otherOutlets, ...cloudItems].sort(
      (a, b) => (b.ts || 0) - (a.ts || 0),
    );
    localStorage.setItem('v2_data', JSON.stringify(merged));
  } catch {
    // Ignore storage write error
  }
}

export async function loadOutletData(
  outletId?: string,
): Promise<Record<string, Record<string, unknown>>> {
  const outlet = resolveOutletId(outletId);
  if (!auth.currentUser || !outlet || outlet === 'default') {
    return {};
  }

  const colPath = `outlets/${outlet}/data`;
  try {
    const snap = await getDocs(collection(db, 'outlets', outlet, 'data'));
    const all: Record<string, Record<string, unknown>> = {};
    snap.forEach((d) => {
      all[d.id] = d.data() as Record<string, unknown>;
    });

    if (typeof window !== 'undefined') {
      window._cloudData = all;
    }

    // Sync fetched documents cleanly into localStorage caches
    if (all.v2_data && Array.isArray(all.v2_data.items)) {
      mergeSubmissionsByOutlet(
        outlet,
        all.v2_data.items as SubmissionRecord[],
      );
    }

    const arrayKeys = [
      'data_googleReview',
      'data_gsi',
      'data_pettyCash',
      'data_investor',
    ] as const;

    for (const k of arrayKeys) {
      if (all[k] && Array.isArray(all[k].items)) {
        mergeArrayStoreByOutlet(
          k,
          outlet,
          all[k].items as Array<{ outlet?: string }>,
        );
      }
    }

    let manpowerUpdated = false;
    let overtimeUpdated = false;
    for (const [docId, docVal] of Object.entries(all)) {
      if (
        (docId.startsWith('manpower_') ||
          docId.startsWith('overtime_') ||
          docId.startsWith('mtd_budget_')) &&
        typeof docVal.storageKey === 'string' &&
        docVal.data !== undefined
      ) {
        try {
          localStorage.setItem(docVal.storageKey, JSON.stringify(docVal.data));
          if (docId.startsWith('manpower_')) manpowerUpdated = true;
          if (docId.startsWith('overtime_')) overtimeUpdated = true;
        } catch {
          // Ignore storage write error
        }
      }
    }

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event(CLOUD_DATA_UPDATED_EVENT));
      if (manpowerUpdated) window.dispatchEvent(new Event('manpower-updated'));
      if (overtimeUpdated) window.dispatchEvent(new Event('overtime-updated'));
    }

    return all;
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.LIST, colPath);
    } catch {
      // Do not crash offline / pending-rules sessions
    }
    return {};
  }
}

export async function saveToCloud(
  key: string,
  obj: Record<string, unknown>,
  outletId?: string,
): Promise<void> {
  const outlet = resolveOutletId(outletId);
  if (!auth.currentUser || !outlet || outlet === 'default') {
    return;
  }

  const docPath = `outlets/${outlet}/data/${key}`;
  try {
    await setDoc(
      doc(db, 'outlets', outlet, 'data', key),
      {
        ...obj,
        updatedAt: Date.now(),
        updatedBy: auth.currentUser.email || '',
      },
      { merge: true },
    );
    await loadOutletData(outlet);
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.WRITE, docPath);
    } catch {
      // Local data already persisted
    }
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
  if (!auth.currentUser || !outlet || outlet === 'default') return;

  try {
    const raw = localStorage.getItem(storeKey);
    const arr: Array<{ outlet?: string }> = raw ? JSON.parse(raw) : [];
    const safeArr = Array.isArray(arr) ? arr : [];
    const scopedItems =
      storeKey === 'v2_data'
        ? safeArr.filter((r) => (r.outlet ?? '').trim() === outlet)
        : safeArr.filter(
            (r) => !(r.outlet ?? '').trim() || r.outlet?.trim() === outlet,
          );
    await saveToCloud(storeKey, { outlet, items: scopedItems }, outlet);
  } catch {
    // Ignore sync errors
  }
}

export async function syncLocalObjectStoreToCloud(
  docPrefix: 'manpower' | 'overtime' | 'mtd_budget',
  storageKey: string,
  outletId?: string,
): Promise<void> {
  const outlet = resolveOutletId(outletId);
  if (!auth.currentUser || !outlet || outlet === 'default') return;

  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return;
    const data = JSON.parse(raw) as unknown;
    const safeDocId = `${docPrefix}_${outlet.replace(/[^a-zA-Z0-9_-]/g, '_')}`;
    await saveToCloud(safeDocId, { outlet, storageKey, data }, outlet);
  } catch {
    // Ignore sync errors
  }
}

function mapFirebaseAuthError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('auth/invalid-credential') || msg.includes('auth/wrong-password') || msg.includes('auth/user-not-found')) {
    return 'Email atau password salah. Jika belum punya akun, pilih tab Daftar Akun Baru.';
  }
  if (msg.includes('auth/email-already-in-use')) {
    return 'Email sudah terdaftar. Silakan pindah ke tab Masuk (Login).';
  }
  if (msg.includes('auth/weak-password')) {
    return 'Password minimal 6 karakter.';
  }
  if (msg.includes('auth/invalid-email')) {
    return 'Format email tidak valid.';
  }
  if (msg.includes('auth/operation-not-allowed')) {
    return 'Aktifkan Email/Password Sign-in di Firebase Console > Authentication > Sign-in method.';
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
  error?: string;
}

export async function loginOutletWithAuth(params: {
  email: string;
  password: string;
  outlet: string;
  mode?: 'login' | 'register';
}): Promise<LoginOutletResult> {
  const emailNorm = params.email.trim().toLowerCase();
  const outlet = params.outlet.trim();
  const password = params.password;

  if (!emailNorm || !password || !outlet) {
    return { ok: false, error: 'Email, password, dan outlet wajib diisi.' };
  }

  try {
    const cred =
      params.mode === 'register'
        ? await createUserWithEmailAndPassword(auth, emailNorm, password)
        : await signInWithEmailAndPassword(auth, emailNorm, password);

    const uid = cred.user.uid;

    // 1. Cek apakah email yang sama sudah aktif login di outlet yang sama
    const activeQ = query(
      collection(db, 'activeSessions'),
      where('email', '==', emailNorm),
      where('outletId', '==', outlet),
    );
    const activeSnap = await getDocs(activeQ);
    if (!activeSnap.empty) {
      await signOut(auth);
      return {
        ok: false,
        error: `DITOLAK: Email ${emailNorm} sudah login di outlet ${outlet}. 1 email hanya boleh login di 1 outlet yang sama.`,
      };
    }

    // 2. Cek apakah email yang sama sudah terdaftar dengan akun lain di outlet tersebut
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
        error: `DITOLAK: Email ${emailNorm} sudah terdaftar / login di outlet ${outlet}. Gunakan email lain atau logout dulu dari outlet tersebut.`,
      };
    }

    // 3. Daftarkan membership outlet jika belum ada (aturan rules: allow create only)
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

    // 4. Catat active session
    await setDoc(doc(db, 'activeSessions', `${uid}_${outlet}`), {
      uid,
      email: emailNorm,
      outletId: outlet,
      loginAt: Date.now(),
    });

    // 5. Pastikan dokumen outlet ada
    const outletRef = doc(db, 'outlets', outlet);
    const outletExisting = await getDoc(outletRef);
    if (!outletExisting.exists()) {
      await setDoc(outletRef, {
        outletId: outlet,
        createdAt: Date.now(),
      });
    }

    localStorage.setItem('inputOutlet', outlet);
    await loadOutletData(outlet);

    return { ok: true, uid, email: emailNorm };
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
    // Ignore session cleanup error if already deleted or offline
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
  window.loginOutlet = async (email: string, password: string, outletId: string) => {
    const res = await loginOutletWithAuth({ email, password, outlet: outletId });
    return res.ok;
  };
  window.logoutOutlet = logoutOutlet;
}
