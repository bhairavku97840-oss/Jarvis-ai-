import {getApp, getApps, initializeApp, type FirebaseApp} from 'firebase/app';
import {
  browserLocalPersistence,
  getAuth,
  GoogleAuthProvider,
  setPersistence,
  type Auth,
} from 'firebase/auth';
import {
  doc,
  enableNetwork,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  type Firestore,
} from 'firebase/firestore';
import rawFirebaseConfig from '../firebase-applet-config.json';

export interface FirebaseConfigShape {
  apiKey?: string;
  authDomain?: string;
  projectId?: string;
  storageBucket?: string;
  messagingSenderId?: string;
  appId?: string;
  firestoreDatabaseId?: string;
  measurementId?: string;
  oAuthClientId?: string;
}

export interface FirebaseConfigValidation {
  isValid: boolean;
  missingFields: string[];
  invalidFields: string[];
  projectId: string;
  authDomain: string;
  storageBucket: string;
  firestoreDatabaseId: string;
}

const PLACEHOLDER_PATTERNS = [
  /^$/,
  /^remixed-project-id$/i,
  /^your[_-]/i,
  /^change[_-]?me/i,
  /^my[_-]/i,
  /^todo/i,
];

function isValidConfigValue(val: unknown): val is string {
  if (typeof val !== 'string') return false;
  const trimmed = val.trim();
  if (!trimmed) return false;
  return !PLACEHOLDER_PATTERNS.some((rx) => rx.test(trimmed));
}

export function validateFirebaseConfig(cfg: FirebaseConfigShape): FirebaseConfigValidation {
  const requiredKeys: (keyof FirebaseConfigShape)[] = [
    'apiKey',
    'authDomain',
    'projectId',
    'storageBucket',
    'messagingSenderId',
    'appId',
  ];

  const missingFields: string[] = [];
  const invalidFields: string[] = [];

  for (const key of requiredKeys) {
    const val = cfg[key];
    if (typeof val !== 'string' || !val.trim()) {
      missingFields.push(key);
    } else if (!isValidConfigValue(val)) {
      invalidFields.push(key);
    }
  }

  return {
    isValid: missingFields.length === 0 && invalidFields.length === 0,
    missingFields,
    invalidFields,
    projectId: typeof cfg.projectId === 'string' ? cfg.projectId.trim() : '',
    authDomain: typeof cfg.authDomain === 'string' ? cfg.authDomain.trim() : '',
    storageBucket: typeof cfg.storageBucket === 'string' ? cfg.storageBucket.trim() : '',
    firestoreDatabaseId:
      typeof cfg.firestoreDatabaseId === 'string' && cfg.firestoreDatabaseId.trim()
        ? cfg.firestoreDatabaseId.trim()
        : '(default)',
  };
}

const firebaseConfig = (rawFirebaseConfig ?? {}) as FirebaseConfigShape;
export const firebaseConfigValidation = validateFirebaseConfig(firebaseConfig);

let app: FirebaseApp | null = null;
let auth: Auth | null = null;
let db: Firestore | null = null;
let googleProvider: GoogleAuthProvider | null = null;
let initError: string | null = null;

if (firebaseConfigValidation.isValid) {
  try {
    app =
      getApps().length > 0
        ? getApp()
        : initializeApp({
            apiKey: firebaseConfig.apiKey,
            authDomain: firebaseConfig.authDomain,
            projectId: firebaseConfig.projectId,
            storageBucket: firebaseConfig.storageBucket,
            messagingSenderId: firebaseConfig.messagingSenderId,
            appId: firebaseConfig.appId,
          });

    const databaseId = firebaseConfig.firestoreDatabaseId?.trim();
    try {
      // Enable multi-tab IndexedDB persistence for seamless offline mode & reconnection
      db = databaseId
        ? initializeFirestore(
            app,
            {
              localCache: persistentLocalCache({
                tabManager: persistentMultipleTabManager(),
              }),
            },
            databaseId,
          )
        : initializeFirestore(app, {
            localCache: persistentLocalCache({
              tabManager: persistentMultipleTabManager(),
            }),
          });
    } catch {
      // Fallback if Firestore was already initialized or IndexedDB is blocked in private mode
      db = databaseId ? getFirestore(app, databaseId) : getFirestore(app);
    }

    auth = getAuth(app);
    void setPersistence(auth, browserLocalPersistence).catch(() => {
      // Keep default memory/session persistence if browser blocks local storage
    });

    googleProvider = new GoogleAuthProvider();
    googleProvider.addScope('email');
    googleProvider.addScope('profile');
    googleProvider.setCustomParameters({prompt: 'select_account'});
  } catch (err) {
    initError = err instanceof Error ? err.message : 'Firebase initialization failed.';
    console.error('Firebase initialization error:', err);
  }
}

export {app, auth, db, googleProvider, initError as firebaseInitError};

// ---------------------------------------------------------------------------
// Structured Firestore Error Handler (OperationType + FirestoreErrorInfo)
// ---------------------------------------------------------------------------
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
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function buildFirestoreErrorInfo(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): FirestoreErrorInfo {
  const currentUser = auth?.currentUser;
  return {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: currentUser?.uid,
      email: currentUser?.email,
      emailVerified: currentUser?.emailVerified,
      isAnonymous: currentUser?.isAnonymous,
      tenantId: currentUser?.tenantId,
      providerInfo:
        currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo = buildFirestoreErrorInfo(error, operationType, path);
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function isQuotaExceededError(error: unknown): boolean {
  const msg = error instanceof Error ? error.message : String(error);
  return /quota exceeded|resource-exhausted/i.test(msg);
}

export function isOfflineFirestoreError(error: unknown): boolean {
  const msg = error instanceof Error ? error.message : String(error);
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as {code: unknown}).code)
      : '';
  return (
    code === 'unavailable' ||
    code === 'failed-precondition' ||
    /the client is offline|network|could not reach cloud firestore/i.test(msg)
  );
}

// ---------------------------------------------------------------------------
// Startup Firestore Connection Probe (getDocFromServer)
// ---------------------------------------------------------------------------
export type FirestoreConnectionState =
  | 'checking'
  | 'connected'
  | 'offline'
  | 'unconfigured'
  | 'error';

export async function testFirestoreConnection(): Promise<{
  state: FirestoreConnectionState;
  detail?: string;
}> {
  if (!firebaseConfigValidation.isValid || !db) {
    return {
      state: 'unconfigured',
      detail:
        initError ||
        `Missing Firebase config fields: ${[
          ...firebaseConfigValidation.missingFields,
          ...firebaseConfigValidation.invalidFields,
        ].join(', ')}`,
    };
  }

  try {
    await enableNetwork(db);
  } catch {
    // Continue to probe
  }

  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return {state: 'connected'};
  } catch (error) {
    const code =
      typeof error === 'object' && error !== null && 'code' in error
        ? String((error as {code: unknown}).code)
        : '';
    const message = error instanceof Error ? error.message : String(error);

    // Default-deny rule rejects /test/connection directly from the live Firestore server,
    // which proves the client reached Firestore and security rules are actively enforced.
    if (code === 'permission-denied' || /missing or insufficient permissions/i.test(message)) {
      return {state: 'connected'};
    }

    if (message.includes('the client is offline') || code === 'unavailable') {
      console.error('Please check your Firebase configuration.');
      return {state: 'offline', detail: message};
    }

    if (isQuotaExceededError(error)) {
      return {
        state: 'error',
        detail: 'Firestore daily free-tier quota exceeded. Resets at midnight Pacific time.',
      };
    }

    return {state: 'error', detail: message};
  }
}

// ---------------------------------------------------------------------------
// Bilingual User-Friendly Firebase Auth Error Mapper
// ---------------------------------------------------------------------------
export function mapFirebaseAuthError(error: unknown, isHi: boolean): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as {code: unknown}).code)
      : '';

  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return isHi
        ? 'ईमेल या पासवर्ड गलत है। कृपया विवरण जांचें और पुनः प्रयास करें।'
        : 'Invalid email or password. Please check your details and try again.';
    case 'auth/email-already-in-use':
      return isHi
        ? 'यह ईमेल पहले से पंजीकृत है। कृपया लॉगिन करें या पासवर्ड रीसेट करें।'
        : 'This email is already registered. Please log in or reset your password.';
    case 'auth/invalid-email':
      return isHi
        ? 'कृपया एक मान्य ईमेल पता दर्ज करें।'
        : 'Please enter a valid email address.';
    case 'auth/weak-password':
      return isHi
        ? 'पासवर्ड बहुत कमज़ोर है। कम से कम 8 अक्षर, लेटर और अंक चुनें।'
        : 'Password is too weak. Choose at least 8 characters with letters and numbers.';
    case 'auth/operation-not-allowed':
      return isHi
        ? 'Firebase Console में Email/Password साइन-इन अभी चालू नहीं है। कृपया अभी "Google से जारी रखें" उपयोग करें, या Firebase Console → Authentication → Sign-in method में Email/Password सक्षम करें।'
        : 'Email/Password sign-in is not yet enabled in Firebase Console. Use "Continue with Google" now, or enable Email/Password under Firebase Console → Authentication → Sign-in method.';
    case 'auth/popup-closed-by-user':
      return isHi
        ? 'Google साइन-इन पॉपअप बंद हो गया। लॉगिन पूरा करने के लिए पुनः प्रयास करें।'
        : 'Google sign-in popup was closed before completing. Please try again.';
    case 'auth/popup-blocked':
      return isHi
        ? 'ब्राउज़र ने साइन-इन पॉपअप ब्लॉक कर दिया। कृपया इस साइट के लिए पॉपअप की अनुमति दें।'
        : 'Sign-in popup was blocked by your browser. Please allow popups for this site and retry.';
    case 'auth/cancelled-popup-request':
      return isHi
        ? 'पिछला साइन-इन अनुरोध रद्द हुआ। कृपया एक बार पुनः क्लिक करें।'
        : 'Previous sign-in popup was cancelled. Please click again to continue.';
    case 'auth/unauthorized-domain':
      return isHi
        ? 'यह डोमेन Firebase Authentication के Authorized domains में नहीं जुड़ा है।'
        : 'This domain is not authorized in Firebase Authentication settings.';
    case 'auth/network-request-failed':
      return isHi
        ? 'नेटवर्क त्रुटि: इंटरनेट कनेक्शन जांचें या लोकल गेस्ट मोड में जारी रखें।'
        : 'Network error: check your internet connection or continue in Local Guest Mode.';
    case 'auth/too-many-requests':
      return isHi
        ? 'बहुत अधिक प्रयास किए गए। कृपया कुछ मिनट बाद पुनः प्रयास करें।'
        : 'Too many attempts. Please wait a few minutes and try again.';
    case 'auth/user-disabled':
      return isHi
        ? 'यह अकाउंट निष्क्रिय कर दिया गया है।'
        : 'This user account has been disabled.';
    case 'auth/account-exists-with-different-credential':
      return isHi
        ? 'इस ईमेल से एक अलग साइन-इन विधि (जैसे Google या पासवर्ड) पहले से जुड़ी है। कृपया उसी विधि से लॉगिन करें।'
        : 'An account already exists with this email using a different sign-in method (such as Google). Please sign in using that method.';
    case 'auth/configuration-not-found':
      return isHi
        ? 'Firebase Authentication कॉन्फ़िगरेशन नहीं मिला। कृपया Firebase Console में Authentication सक्षम करें।'
        : 'Firebase Authentication configuration not found. Enable Authentication in the Firebase Console.';
    case 'auth/internal-error':
      return isHi
        ? 'Firebase सर्वर से अस्थायी त्रुटि आई। कृपया थोड़ी देर बाद पुनः प्रयास करें।'
        : 'Temporary Firebase authentication error. Please try again in a moment.';
    default:
      return isHi
        ? 'प्रमाणीकरण में त्रुटि आई। कृपया पुनः प्रयास करें या लोकल गेस्ट मोड उपयोग करें।'
        : 'Authentication failed. Please try again or continue in Local Guest Mode.';
  }
}

export function getFirebaseConsoleUrl(section: 'auth' | 'firestore' = 'auth'): string {
  const pid = firebaseConfigValidation.projectId;
  if (!pid) return 'https://console.firebase.google.com/';
  if (section === 'firestore') {
    const dbId = encodeURIComponent(firebaseConfigValidation.firestoreDatabaseId);
    return `https://console.firebase.google.com/project/${pid}/firestore/databases/${dbId}/data`;
  }
  return `https://console.firebase.google.com/project/${pid}/authentication/providers`;
}
