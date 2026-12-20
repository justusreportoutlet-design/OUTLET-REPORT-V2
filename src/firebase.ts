import { initializeApp, type FirebaseApp } from 'firebase/app';
import { getAuth, type Auth } from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
  type Firestore,
} from 'firebase/firestore';

export const firebaseConfig = {
  apiKey: 'AIzaSyAblkP8P0n4NbmVF5fBWOS-o_SxjARR9V0',
  authDomain: 'outlet-report-v2.firebaseapp.com',
  projectId: 'outlet-report-v2',
  storageBucket: 'outlet-report-v2.firebasestorage.app',
  messagingSenderId: '360776315101',
  appId: '1:360776315101:web:eebcc987ca69f9166d2b34',
};

export const app: FirebaseApp = initializeApp(firebaseConfig);
function createFirestoreInstance(firebaseApp: FirebaseApp): Firestore {
  try {
    return initializeFirestore(firebaseApp, {
      experimentalForceLongPolling: true,
      experimentalLongPollingOptions: {
        timeoutSeconds: 20,
      },
      ignoreUndefinedProperties: true,
    });
  } catch {
    return getFirestore(firebaseApp);
  }
}

export const db: Firestore = createFirestoreInstance(app);
export const auth: Auth = getAuth(app);

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: Array<{
      providerId?: string | null;
      email?: string | null;
    }>;
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection(): Promise<void> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return;
  }
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.includes('the client is offline')
    ) {
      // Distinguish real configuration errors (400/404) from transient network/WebChannel timeouts
      try {
        const res = await fetch(
          `https://firestore.googleapis.com/v1/projects/${firebaseConfig.projectId}/databases/(default)/documents/test/connection?key=${encodeURIComponent(firebaseConfig.apiKey)}`,
          { method: 'GET' },
        );
        if (res.status === 400 || res.status === 404) {
          console.error('Please check your Firebase configuration.');
          return;
        }
      } catch {
        // Network unreachable or blocked by client/proxy; avoid misleading config error
        return;
      }
      console.warn(
        'Koneksi Firestore sedang lambat atau terhambat jaringan. Aplikasi berjalan sementara dengan data lokal.',
      );
    }
  }
}

if (typeof window !== 'undefined') {
  void testConnection();
}
