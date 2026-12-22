/** Reads the web app config. Kept apart from the SDK, so asking whether Firebase is configured does not load it. */
export interface FirebaseEnv {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
  recaptchaSiteKey: string;
  /** `true` asks the SDK to print a new debug token; a string reuses a registered one. */
  appCheckDebugToken: string | boolean | null;
}

type EnvSource = Record<string, string | boolean | undefined>;

/** Returns null when the web app config is missing, so the UI can explain the setup. */
export function readFirebaseEnv(env: EnvSource = import.meta.env): FirebaseEnv | null {
  const get = (key: string) => {
    const value = env[key];
    return typeof value === 'string' ? value.trim() : '';
  };
  const config = {
    apiKey: get('VITE_FIREBASE_API_KEY'),
    authDomain: get('VITE_FIREBASE_AUTH_DOMAIN'),
    projectId: get('VITE_FIREBASE_PROJECT_ID'),
    storageBucket: get('VITE_FIREBASE_STORAGE_BUCKET'),
    messagingSenderId: get('VITE_FIREBASE_MESSAGING_SENDER_ID'),
    appId: get('VITE_FIREBASE_APP_ID'),
  };
  if (!config.apiKey || !config.projectId || !config.appId) return null;

  const isDev = env.DEV === true;
  const debugToken = get('VITE_APPCHECK_DEBUG_TOKEN');
  const appCheckDebugToken = debugToken || (isDev ? true : null);
  const recaptchaSiteKey = get('VITE_RECAPTCHA_ENTERPRISE_SITE_KEY');
  if (!recaptchaSiteKey && !appCheckDebugToken) return null;

  return { ...config, recaptchaSiteKey, appCheckDebugToken };
}
