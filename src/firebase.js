import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import {
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
} from 'firebase/firestore';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || 'AIzaSyAdXsuq_97LFBc12eyl-teHguVXcut0vF8',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || 'stopwatch-2a87a.firebaseapp.com',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || 'stopwatch-2a87a',
  storageBucket:
    import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || 'stopwatch-2a87a.firebasestorage.app',
  messagingSenderId:
    import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '243857762773',
  appId:
    import.meta.env.VITE_FIREBASE_APP_ID ||
    '1:243857762773:web:cde6a51324edbb19f7b55c',
};

const app = initializeApp(firebaseConfig);

if (import.meta.env.PROD && import.meta.env.VITE_FIREBASE_APP_CHECK_SITE_KEY) {
  import('firebase/app-check')
    .then(({ initializeAppCheck, ReCaptchaV3Provider }) =>
      initializeAppCheck(app, {
        provider: new ReCaptchaV3Provider(import.meta.env.VITE_FIREBASE_APP_CHECK_SITE_KEY),
        isTokenAutoRefreshEnabled: true,
      })
    )
    .catch((error) => console.error('Firebase App Check initialization failed:', error));
}

export const auth = getAuth(app);
export const db = initializeFirestore(app, {
  localCache: persistentLocalCache({
    tabManager: persistentMultipleTabManager(),
  }),
});
export default app;
