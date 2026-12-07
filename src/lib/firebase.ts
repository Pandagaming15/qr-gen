import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut as firebaseSignOut,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDocFromServer,
  Timestamp,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);

export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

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

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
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

let connectionTested = false;
export async function testFirestoreConnection(): Promise<{ ok: boolean; offline: boolean }> {
  if (connectionTested) return { ok: true, offline: false };
  connectionTested = true;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return { ok: true, offline: false };
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
      return { ok: false, offline: true };
    }
    return { ok: true, offline: false };
  }
}

export async function signInWithGoogle() {
  return signInWithPopup(auth, googleProvider);
}

export async function signOutUser() {
  return firebaseSignOut(auth);
}

export function formatFirebaseAuthError(error: unknown): {
  code: string;
  title: string;
  message: string;
  actionLabel?: string;
  actionUrl?: string;
} {
  const errObj = error as { code?: string; message?: string } | null;
  const code = errObj?.code || '';
  const rawMessage = errObj?.message || (error instanceof Error ? error.message : String(error));
  const currentHost = typeof window !== 'undefined' ? window.location.hostname : '';
  const projectId = firebaseConfig.projectId;

  if (code === 'auth/unauthorized-domain' || rawMessage.includes('unauthorized-domain')) {
    return {
      code: 'auth/unauthorized-domain',
      title: 'Domain not authorized for Google Sign-In',
      message: `Add "${currentHost}" to Authorized Domains in Firebase Console -> Authentication -> Settings -> Authorized domains.`,
      actionLabel: 'Open Firebase Auth Settings',
      actionUrl: `https://console.firebase.google.com/project/${projectId}/authentication/settings`,
    };
  }

  if (code === 'auth/operation-not-allowed' || rawMessage.includes('operation-not-allowed')) {
    return {
      code: 'auth/operation-not-allowed',
      title: 'Google Sign-In provider is disabled',
      message: 'Enable the Google sign-in provider in Firebase Console -> Authentication -> Sign-in method.',
      actionLabel: 'Open Sign-In Providers',
      actionUrl: `https://console.firebase.google.com/project/${projectId}/authentication/providers`,
    };
  }

  if (code === 'auth/popup-blocked' || rawMessage.includes('popup-blocked')) {
    return {
      code: 'auth/popup-blocked',
      title: 'Sign-in popup was blocked',
      message: 'Allow popups for this site in your browser, or open the app in a standalone browser tab to sign in.',
      actionLabel: 'Open App in New Tab',
      actionUrl: typeof window !== 'undefined' ? window.location.href : '/',
    };
  }

  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return {
      code: code || 'auth/popup-closed-by-user',
      title: 'Sign-in window was closed',
      message: 'The Google sign-in popup was closed before completing authentication. Click Sign in with Google to try again.',
    };
  }

  if (code === 'auth/network-request-failed') {
    return {
      code,
      title: 'Network error during sign-in',
      message: 'Check your internet connection or disable strict privacy/ad-blocker extensions blocking firebaseapp.com / googleapis.com.',
    };
  }

  return {
    code: code || 'auth/error',
    title: 'Firebase Authentication error',
    message: rawMessage || 'Unable to complete Google Sign-In. Please check your Firebase Auth configuration.',
    actionLabel: 'Open Firebase Auth Console',
    actionUrl: `https://console.firebase.google.com/project/${projectId}/authentication/settings`,
  };
}

export function toDateSafe(value: unknown): Date | null {
  if (!value) return null;
  if (value instanceof Timestamp) return value.toDate();
  if (value instanceof Date) return value;
  if (typeof value === 'object' && value !== null && 'toDate' in value && typeof (value as { toDate: () => Date }).toDate === 'function') {
    return (value as { toDate: () => Date }).toDate();
  }
  return null;
}
