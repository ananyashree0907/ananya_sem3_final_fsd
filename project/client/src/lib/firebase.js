import { initializeApp } from "firebase/app";
import { GoogleAuthProvider, getAuth, signInWithPopup } from "firebase/auth";

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

export function googleSignInAvailable() {
  return Boolean(firebaseConfig.apiKey && firebaseConfig.authDomain && firebaseConfig.projectId);
}

let authInstance = null;

function getFirebaseAuth() {
  if (!googleSignInAvailable()) return null;
  if (!authInstance) {
    const app = initializeApp(firebaseConfig);
    authInstance = getAuth(app);
  }
  return authInstance;
}

/** Opens the Google popup and returns a Firebase ID token for the backend. */
export async function getGoogleIdToken() {
  const auth = getFirebaseAuth();
  if (!auth) {
    const error = new Error("Google sign-in is not configured. Add the VITE_FIREBASE_* variables to client/.env to enable it.");
    error.code = "not-configured";
    throw error;
  }
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });
  const credential = await signInWithPopup(auth, provider);
  return credential.user.getIdToken();
}
