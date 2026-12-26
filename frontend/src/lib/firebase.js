import { initializeApp, getApps, getApp } from "firebase/app";
import {
  getAuth,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  sendPasswordResetEmail,
  sendEmailVerification,
  applyActionCode,
  onAuthStateChanged,
  GoogleAuthProvider,
  signInWithPopup,
} from "firebase/auth";

const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY?.trim();
const authDomain =
  process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN?.trim() ||
  "url-shorten-22703.firebaseapp.com";
const projectId =
  process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim() || "url-shorten-22703";

if (!apiKey || !authDomain || !projectId) {
  throw new Error(
    "Firebase web config is missing NEXT_PUBLIC_FIREBASE_API_KEY. Add the web API key from Firebase Console → Project settings → General, then restart the Next.js dev server."
  );
}

const firebaseConfig = {
  apiKey,
  authDomain,
  projectId,
};

const app = !getApps().length ? initializeApp(firebaseConfig) : getApp();
const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();

export {
  auth,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  sendPasswordResetEmail,
  sendEmailVerification,
  applyActionCode,
  onAuthStateChanged,
  googleProvider,
  signInWithPopup,
};
