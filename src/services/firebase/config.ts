import { initializeApp, getApps, getApp, type FirebaseApp } from "firebase/app";
import { getAuth, type Auth } from "firebase/auth";
import {
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  type Firestore,
} from "firebase/firestore";
import { getStorage, type FirebaseStorage } from "firebase/storage";

const firebaseConfig = {
  apiKey:
    process.env.NEXT_PUBLIC_FIREBASE_API_KEY ||
    "AIzaSyAdXsuq_97LFBc12eyl-teHguVXcut0vF8",
  authDomain:
    process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN ||
    "stopwatch-2a87a.firebaseapp.com",
  projectId:
    process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ||
    "stopwatch-2a87a",
  storageBucket:
    process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET ||
    "stopwatch-2a87a.firebasestorage.app",
  messagingSenderId:
    process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID ||
    "243857762773",
  appId:
    process.env.NEXT_PUBLIC_FIREBASE_APP_ID ||
    "1:243857762773:web:cde6a51324edbb19f7b55c",
};

const existingApp = getApps().length > 0;
export const firebaseApp: FirebaseApp = existingApp ? getApp() : initializeApp(firebaseConfig);

let appCheckInitialized = false;
if (
  typeof window !== "undefined" &&
  process.env.NODE_ENV === "production" &&
  process.env.NEXT_PUBLIC_FIREBASE_APP_CHECK_SITE_KEY &&
  !appCheckInitialized
) {
  appCheckInitialized = true;
  import("firebase/app-check")
    .then(({ initializeAppCheck, ReCaptchaV3Provider }) =>
      initializeAppCheck(firebaseApp, {
        provider: new ReCaptchaV3Provider(process.env.NEXT_PUBLIC_FIREBASE_APP_CHECK_SITE_KEY!),
        isTokenAutoRefreshEnabled: true,
      })
    )
    .catch((error) => console.error("Firebase App Check initialization failed:", error));
}

export const auth: Auth = getAuth(firebaseApp);

function createFirestore(): Firestore {
  if (typeof window === "undefined") {
    return getFirestore(firebaseApp);
  }
  try {
    return initializeFirestore(firebaseApp, {
      localCache: persistentLocalCache({
        tabManager: persistentMultipleTabManager(),
      }),
    });
  } catch {
    return getFirestore(firebaseApp);
  }
}

export const db: Firestore = createFirestore();
export const isCloudStorageEnabled =
  process.env.NEXT_PUBLIC_FIREBASE_STORAGE_ENABLED === "true";
export const storage: FirebaseStorage | null = isCloudStorageEnabled
  ? getStorage(firebaseApp)
  : null;
export default firebaseApp;
