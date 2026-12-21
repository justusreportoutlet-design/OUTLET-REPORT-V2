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
  query,
  setDoc,
  where,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import type { SubmissionRecord } from '../types/report';

export const CLOUD_DATA_UPDATED_EVENT = 'v2:cloud-updated';
const SHARED_MENU_CATALOG_STORAGE_KEY = 'menu_strategi_shared_catalog_v1';

function applyIncomingSharedMenuCatalog(rawData: unknown): boolean {
  if (!rawData || typeof rawData !== 'object') return false;
  const incoming = rawData as {
    customItems?: unknown;
    priceOverrides?: unknown;
    remarkOverrides?: unknown;
    updatedAt?: unknown;
  };
  const incomingTs =
    typeof incoming.updatedAt === 'number' && Number.isFinite(incoming.updatedAt)
      ? incoming.updatedAt
      : 0;
  try {
    const existingRaw = localStorage.getItem(SHARED_MENU_CATALOG_STORAGE_KEY);
    if (existingRaw) {
      const existing = JSON.parse(existingRaw) as { updatedAt?: number };
      const existingTs =
        typeof existing?.updatedAt === 'number' && Number.isFinite(existing.updatedAt)
          ? existing.updatedAt
          : 0;
      if (existingTs >= incomingTs && incomingTs > 0) {
        return false;
      }
      if (incomingTs === 0 && existingTs > 0) {
        return false;
      }
    }
    const remarkOverrides: Record<string, '' | 'NPD' | 'ENHANCMENT'> = {};
    if (incoming.remarkOverrides && typeof incoming.remarkOverrides === 'object') {
      for (const [k, v] of Object.entries(
        incoming.remarkOverrides as Record<string, unknown>,
      )) {
        if (k && (v === '' || v === 'NPD' || v === 'ENHANCMENT')) {
          remarkOverrides[k] = v;
        }
      }
    }
    const normalizedPayload = {
      customItems: Array.isArray(incoming.customItems) ? incoming.customItems : [],
      priceOverrides:
        incoming.priceOverrides && typeof incoming.priceOverrides === 'object'
          ? incoming.priceOverrides
          : {},
      remarkOverrides,
      updatedAt: incomingTs || Date.now(),
    };
    localStorage.setItem(
      SHARED_MENU_CATALOG_STORAGE_KEY,
      JSON.stringify(normalizedPayload),
    );
    return true;
  } catch {
    return false;
  }
}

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
    let lostFoundUpdated = false;
    let menuStrategiUpdated = false;
    const expectedManpowerKey = `manpower_${outlet}`;
    const expectedOvertimeKey = `overtime_${outlet}`;
    const expectedLostFoundKey = `lostFound_${outlet}`;
    const expectedMenuStrategiKey = `menuStrategi_${outlet}`;
    const expectedMtdBudgetKey = `mtd_budget_${outlet}`;
    for (const [docId, docVal] of Object.entries(all)) {
      if (docVal.data === undefined) continue;
      if (docId.startsWith('manpower_')) {
        if (docVal.storageKey === expectedManpowerKey) {
          try {
            localStorage.setItem(expectedManpowerKey, JSON.stringify(docVal.data));
            manpowerUpdated = true;
          } catch {
            // Ignore storage write error
          }
        }
        continue;
      }
      if (docId.startsWith('overtime_')) {
        const key =
          typeof docVal.storageKey === 'string' && docVal.storageKey === expectedOvertimeKey
            ? expectedOvertimeKey
            : '';
        if (key) {
          try {
            localStorage.setItem(key, JSON.stringify(docVal.data));
            overtimeUpdated = true;
          } catch {
            // Ignore storage write error
          }
        }
        continue;
      }
      if (docId.startsWith('lostFound_')) {
        if (docVal.storageKey === expectedLostFoundKey) {
          try {
            localStorage.setItem(expectedLostFoundKey, JSON.stringify(docVal.data));
            lostFoundUpdated = true;
          } catch {
            // Ignore storage write error
          }
        }
        continue;
      }
      if (docId === 'menuStrategiCatalog') {
        if (applyIncomingSharedMenuCatalog(docVal.data)) {
          menuStrategiUpdated = true;
        }
        continue;
      }
      if (docId.startsWith('menuStrategi_')) {
        if (docVal.storageKey === expectedMenuStrategiKey) {
          try {
            localStorage.setItem(expectedMenuStrategiKey, JSON.stringify(docVal.data));
            menuStrategiUpdated = true;
          } catch {
            // Ignore storage write error
          }
        }
        continue;
      }
      if (docId.startsWith('mtd_budget_') && typeof docVal.storageKey === 'string') {
        const key = docVal.storageKey === expectedMtdBudgetKey ? expectedMtdBudgetKey : docVal.storageKey;
        if (key && key.endsWith(`_${outlet}`)) {
          try {
            localStorage.setItem(key, JSON.stringify(docVal.data));
          } catch {
            // Ignore storage write error
          }
        }
      }
    }

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event(CLOUD_DATA_UPDATED_EVENT));
      if (manpowerUpdated) window.dispatchEvent(new Event('manpower-updated'));
      if (overtimeUpdated) window.dispatchEvent(new Event('overtime-updated'));
      if (lostFoundUpdated) window.dispatchEvent(new Event('lostfound-updated'));
      if (menuStrategiUpdated) window.dispatchEvent(new Event('menustrategi-updated'));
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

export async function loadDashboardOutletData(
  targetOutletId: string,
  activeLoggedInOutlet?: string,
): Promise<void> {
  const outlet = targetOutletId.trim();
  if (!auth.currentUser || !outlet || outlet === 'default' || outlet === 'ALL') {
    return;
  }
  const active = activeLoggedInOutlet?.trim() || '';
  if (active && outlet === active) {
    await loadOutletData(outlet);
    return;
  }

  try {
    const snap = await getDocs(collection(db, 'outlets', outlet, 'data'));
    if (snap.empty) return;
    const all: Record<string, Record<string, unknown>> = {};
    snap.forEach((d) => {
      all[d.id] = d.data() as Record<string, unknown>;
    });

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

    const expectedOvertimeKey = `overtime_${outlet}`;
    const expectedLostFoundKey = `lostFound_${outlet}`;
    const expectedMenuStrategiKey = `menuStrategi_${outlet}`;
    const expectedMtdBudgetKey = `mtd_budget_${outlet}`;
    let overtimeUpdated = false;
    let lostFoundUpdated = false;
    let menuStrategiUpdated = false;
    for (const [docId, docVal] of Object.entries(all)) {
      // Strictly never load manpower_* from other outlets into local cache
      if (docId.startsWith('manpower_') || docVal.data === undefined) continue;
      if (docId.startsWith('overtime_') && docVal.storageKey === expectedOvertimeKey) {
        try {
          localStorage.setItem(expectedOvertimeKey, JSON.stringify(docVal.data));
          overtimeUpdated = true;
        } catch {
          // Ignore storage write error
        }
        continue;
      }
      if (docId.startsWith('lostFound_') && docVal.storageKey === expectedLostFoundKey) {
        try {
          localStorage.setItem(expectedLostFoundKey, JSON.stringify(docVal.data));
          lostFoundUpdated = true;
        } catch {
          // Ignore storage write error
        }
        continue;
      }
      if (docId === 'menuStrategiCatalog') {
        if (applyIncomingSharedMenuCatalog(docVal.data)) {
          menuStrategiUpdated = true;
        }
        continue;
      }
      if (docId.startsWith('menuStrategi_') && docVal.storageKey === expectedMenuStrategiKey) {
        try {
          localStorage.setItem(expectedMenuStrategiKey, JSON.stringify(docVal.data));
          menuStrategiUpdated = true;
        } catch {
          // Ignore storage write error
        }
        continue;
      }
      if (docId.startsWith('mtd_budget_') && typeof docVal.storageKey === 'string') {
        const key = docVal.storageKey === expectedMtdBudgetKey ? expectedMtdBudgetKey : docVal.storageKey;
        if (key && key.endsWith(`_${outlet}`)) {
          try {
            localStorage.setItem(key, JSON.stringify(docVal.data));
          } catch {
            // Ignore storage write error
          }
        }
      }
    }

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event(CLOUD_DATA_UPDATED_EVENT));
      if (overtimeUpdated) window.dispatchEvent(new Event('overtime-updated'));
      if (lostFoundUpdated) window.dispatchEvent(new Event('lostfound-updated'));
      if (menuStrategiUpdated) window.dispatchEvent(new Event('menustrategi-updated'));
    }
  } catch {
    // Offline or Firestore rules not yet updated for cross-outlet read; keep local cache intact
  }
}

export async function loadAllOutletsDashboardData(
  outlets: readonly string[],
  activeLoggedInOutlet?: string,
): Promise<void> {
  if (!auth.currentUser) return;
  const active = activeLoggedInOutlet?.trim() || '';
  const targets = outlets
    .map((o) => o.trim())
    .filter((o) => Boolean(o) && o !== active);
  await Promise.allSettled(
    targets.map((outlet) => loadDashboardOutletData(outlet, active)),
  );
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
  docPrefix: 'manpower' | 'overtime' | 'mtd_budget' | 'lostFound' | 'menuStrategi',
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

    // 1. Cek apakah email yang sama sedang aktif login oleh akun berbeda di outlet ini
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

    // 2. Cek apakah email yang sama sudah terdaftar dengan UID lain di outlet tersebut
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

    // 4. Catat / perbarui active session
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
  window.loginOutlet = async (outletId: string) => {
    const res = await loginOutletWithGoogle({ outlet: outletId });
    return res.ok;
  };
  window.logoutOutlet = logoutOutlet;
}
