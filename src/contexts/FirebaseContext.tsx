import React, {createContext, useCallback, useContext, useEffect, useMemo, useState} from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  reload,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User as FirebaseUser,
} from 'firebase/auth';
import {
  auth,
  firebaseConfigValidation,
  googleProvider,
  testFirestoreConnection,
  type FirebaseConfigValidation,
  type FirestoreConnectionState,
} from '../firebase';
import {useOnlineStatus} from '../hooks/useOnlineStatus';

export type CloudSyncState =
  | 'idle'
  | 'syncing'
  | 'synced'
  | 'offline'
  | 'unverified'
  | 'error';

interface FirebaseContextValue {
  configValidation: FirebaseConfigValidation;
  authReady: boolean;
  user: FirebaseUser | null;
  isAuthenticated: boolean;
  isEmailVerified: boolean;
  canSyncFirestore: boolean;
  firestoreStatus: FirestoreConnectionState;
  firestoreDetail: string | null;
  syncStatus: CloudSyncState;
  setSyncStatus: (state: CloudSyncState) => void;
  signInWithGoogle: () => Promise<FirebaseUser>;
  signInWithEmail: (email: string, password: string) => Promise<FirebaseUser>;
  registerWithEmail: (
    displayName: string,
    email: string,
    password: string,
  ) => Promise<{user: FirebaseUser; verificationSent: boolean}>;
  sendPasswordReset: (email: string) => Promise<void>;
  resendVerificationEmail: () => Promise<void>;
  refreshAuthUser: () => Promise<boolean>;
  updateAuthDisplayName: (displayName: string) => Promise<void>;
  signOutUser: () => Promise<void>;
  retestConnection: () => Promise<FirestoreConnectionState>;
}

const FirebaseContext = createContext<FirebaseContextValue | null>(null);

export const FirebaseProvider: React.FC<{children: React.ReactNode}> = ({children}) => {
  const isOnline = useOnlineStatus();
  const [authReady, setAuthReady] = useState<boolean>(!auth);
  const [user, setUser] = useState<FirebaseUser | null>(null);
  const [, setUserRevision] = useState(0);
  const [firestoreStatus, setFirestoreStatus] = useState<FirestoreConnectionState>(
    firebaseConfigValidation.isValid ? 'checking' : 'unconfigured',
  );
  const [firestoreDetail, setFirestoreDetail] = useState<string | null>(null);
  const [syncStatus, setSyncStatus] = useState<CloudSyncState>('idle');

  const retestConnection = useCallback(async (): Promise<FirestoreConnectionState> => {
    if (!firebaseConfigValidation.isValid) {
      setFirestoreStatus('unconfigured');
      return 'unconfigured';
    }
    const result = await testFirestoreConnection();
    setFirestoreStatus(result.state);
    setFirestoreDetail(result.detail ?? null);
    return result.state;
  }, []);

  // Run startup Firestore connection probe and re-probe automatically on reconnect
  useEffect(() => {
    if (!firebaseConfigValidation.isValid) {
      setFirestoreStatus('unconfigured');
      return;
    }
    if (!isOnline) {
      setFirestoreStatus('offline');
      setSyncStatus((prev) => (prev === 'idle' ? 'idle' : 'offline'));
      return;
    }
    let cancelled = false;
    void testFirestoreConnection().then((res) => {
      if (!cancelled) {
        setFirestoreStatus(res.state);
        setFirestoreDetail(res.detail ?? null);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [isOnline]);

  // Listen to real Firebase Authentication state across page reloads
  useEffect(() => {
    if (!auth) {
      setAuthReady(true);
      setUser(null);
      return;
    }
    const unsub = onAuthStateChanged(
      auth,
      (nextUser) => {
        setUser(nextUser);
        setAuthReady(true);
        if (!nextUser) {
          setSyncStatus('idle');
        } else if (!nextUser.emailVerified) {
          setSyncStatus('unverified');
        }
      },
      (err) => {
        console.error('Firebase auth state error:', err);
        setAuthReady(true);
      },
    );
    return unsub;
  }, []);

  const signInWithGoogle = useCallback(async (): Promise<FirebaseUser> => {
    if (!auth || !googleProvider) {
      throw Object.assign(new Error('Firebase Auth is not configured.'), {
        code: 'auth/configuration-not-found',
      });
    }
    const cred = await signInWithPopup(auth, googleProvider);
    setUser(cred.user);
    return cred.user;
  }, []);

  const signInWithEmail = useCallback(
    async (email: string, password: string): Promise<FirebaseUser> => {
      if (!auth) {
        throw Object.assign(new Error('Firebase Auth is not configured.'), {
          code: 'auth/configuration-not-found',
        });
      }
      const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
      setUser(cred.user);
      return cred.user;
    },
    [],
  );

  const registerWithEmail = useCallback(
    async (
      displayName: string,
      email: string,
      password: string,
    ): Promise<{user: FirebaseUser; verificationSent: boolean}> => {
      if (!auth) {
        throw Object.assign(new Error('Firebase Auth is not configured.'), {
          code: 'auth/configuration-not-found',
        });
      }
      const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
      const cleanedName = displayName.trim().slice(0, 60);
      if (cleanedName) {
        await updateProfile(cred.user, {displayName: cleanedName});
      }
      let verificationSent = false;
      try {
        await sendEmailVerification(cred.user);
        verificationSent = true;
      } catch {
        verificationSent = false;
      }
      setUser(cred.user);
      setUserRevision((r) => r + 1);
      return {user: cred.user, verificationSent};
    },
    [],
  );

  const sendPasswordReset = useCallback(async (email: string): Promise<void> => {
    if (!auth) {
      throw Object.assign(new Error('Firebase Auth is not configured.'), {
        code: 'auth/configuration-not-found',
      });
    }
    await sendPasswordResetEmail(auth, email.trim());
  }, []);

  const resendVerificationEmail = useCallback(async (): Promise<void> => {
    if (!auth?.currentUser) return;
    await sendEmailVerification(auth.currentUser);
  }, []);

  const refreshAuthUser = useCallback(async (): Promise<boolean> => {
    if (!auth?.currentUser) return false;
    await reload(auth.currentUser);
    // Force refresh ID token so Firestore rules see the updated email_verified claim immediately
    await auth.currentUser.getIdToken(true);
    setUser(auth.currentUser);
    setUserRevision((r) => r + 1);
    return Boolean(auth.currentUser.emailVerified);
  }, []);

  const updateAuthDisplayName = useCallback(async (displayName: string): Promise<void> => {
    if (!auth?.currentUser) return;
    const cleaned = displayName.trim().slice(0, 60);
    if (!cleaned) return;
    await updateProfile(auth.currentUser, {displayName: cleaned});
    setUserRevision((r) => r + 1);
  }, []);

  const signOutUser = useCallback(async (): Promise<void> => {
    if (!auth) return;
    await signOut(auth);
    setUser(null);
    setSyncStatus('idle');
  }, []);

  const isEmailVerified = Boolean(user?.emailVerified);
  const canSyncFirestore = Boolean(
    user && isEmailVerified && firebaseConfigValidation.isValid && firestoreStatus !== 'unconfigured',
  );

  const value = useMemo<FirebaseContextValue>(
    () => ({
      configValidation: firebaseConfigValidation,
      authReady,
      user,
      isAuthenticated: Boolean(user),
      isEmailVerified,
      canSyncFirestore,
      firestoreStatus,
      firestoreDetail,
      syncStatus,
      setSyncStatus,
      signInWithGoogle,
      signInWithEmail,
      registerWithEmail,
      sendPasswordReset,
      resendVerificationEmail,
      refreshAuthUser,
      updateAuthDisplayName,
      signOutUser,
      retestConnection,
    }),
    [
      authReady,
      user,
      isEmailVerified,
      canSyncFirestore,
      firestoreStatus,
      firestoreDetail,
      syncStatus,
      signInWithGoogle,
      signInWithEmail,
      registerWithEmail,
      sendPasswordReset,
      resendVerificationEmail,
      refreshAuthUser,
      updateAuthDisplayName,
      signOutUser,
      retestConnection,
    ],
  );

  return <FirebaseContext.Provider value={value}>{children}</FirebaseContext.Provider>;
};

export function useFirebase(): FirebaseContextValue {
  const ctx = useContext(FirebaseContext);
  if (!ctx) {
    throw new Error('useFirebase must be used inside FirebaseProvider');
  }
  return ctx;
}
