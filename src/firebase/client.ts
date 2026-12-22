import { getAI, GoogleAIBackend, type AI } from 'firebase/ai';
import { initializeApp, type FirebaseApp } from 'firebase/app';
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from 'firebase/app-check';
import { getAuth, signInAnonymously, type Auth } from 'firebase/auth';
import { initializeFirestore, persistentLocalCache, type Firestore } from 'firebase/firestore';
import { fetchAndActivate, getRemoteConfig, getValue } from 'firebase/remote-config';
import type { FirebaseEnv } from './env';
import { remoteConfigDefaults, settingsFromRemote, DEFAULT_SETTINGS, type AppSettings } from '../config/settings';

export { readFirebaseEnv, type FirebaseEnv } from './env';

export interface FirebaseServices {
  app: FirebaseApp;
  ai: AI;
  /** Created on first use, so Private mode never starts an Auth session. */
  auth(): Auth;
  /** Created on first use, so Private mode never opens a Firestore channel. */
  db(): Firestore;
  settings: AppSettings;
}

export async function connectFirebase(env: FirebaseEnv): Promise<FirebaseServices> {
  const app = initializeApp({
    apiKey: env.apiKey,
    authDomain: env.authDomain,
    projectId: env.projectId,
    storageBucket: env.storageBucket,
    messagingSenderId: env.messagingSenderId,
    appId: env.appId,
  });

  // App Check is enforced for Firebase AI Logic. Local development uses the
  // debug provider; the deployed site uses reCAPTCHA Enterprise.
  if (env.appCheckDebugToken) {
    (self as unknown as { FIREBASE_APPCHECK_DEBUG_TOKEN: string | boolean }).FIREBASE_APPCHECK_DEBUG_TOKEN =
      env.appCheckDebugToken;
  }
  initializeAppCheck(app, {
    provider: new ReCaptchaEnterpriseProvider(env.recaptchaSiteKey || 'debug-only'),
    isTokenAutoRefreshEnabled: true,
  });

  const ai = getAI(app, { backend: new GoogleAIBackend() });
  // Auth and Firestore exist only for the cloud library. Creating them lazily
  // keeps Private mode from signing in or opening a channel to Firestore.
  let auth: Auth | null = null;
  let db: Firestore | null = null;

  let settings: AppSettings = DEFAULT_SETTINGS;
  try {
    const remoteConfig = getRemoteConfig(app);
    remoteConfig.settings.minimumFetchIntervalMillis = import.meta.env.DEV ? 60_000 : 3_600_000;
    remoteConfig.settings.fetchTimeoutMillis = 5_000;
    remoteConfig.defaultConfig = remoteConfigDefaults();
    await fetchAndActivate(remoteConfig).catch(() => false);
    settings = settingsFromRemote((key) => getValue(remoteConfig, key).asString());
  } catch {
    settings = DEFAULT_SETTINGS;
  }

  return {
    app,
    ai,
    settings,
    auth: () => (auth ??= getAuth(app)),
    db: () => (db ??= initializeFirestore(app, { localCache: persistentLocalCache() })),
  };
}

/** Anonymous sign-in gives each browser its own private library in Firestore. */
export async function ensureSignedIn(auth: Auth): Promise<string> {
  await auth.authStateReady();
  if (auth.currentUser) return auth.currentUser.uid;
  const credential = await signInAnonymously(auth);
  return credential.user.uid;
}
