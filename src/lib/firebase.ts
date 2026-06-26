import { initializeApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";
import { getAuth, signInAnonymously } from "firebase/auth";
import firebaseConfig from "../../firebase-applet-config.json";

// Initialize the Firebase App
const app = initializeApp({
  apiKey: firebaseConfig.apiKey,
  authDomain: firebaseConfig.authDomain,
  projectId: firebaseConfig.projectId,
  storageBucket: firebaseConfig.storageBucket,
  messagingSenderId: firebaseConfig.messagingSenderId,
  appId: firebaseConfig.appId
});

// Initialize Firestore. If databaseId is provided (other than default), specify it
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId || "(default)");

// Initialize Firebase Authentication
export const auth = getAuth(app);

// Check if we need to fall back to local storage
let isLocalFallback = false;

export function checkIfLocalFallback(): boolean {
  return isLocalFallback;
}

export function setLocalFallback(value: boolean) {
  isLocalFallback = value;
}

function getOrCreateLocalUserId(): string {
  let localUid = localStorage.getItem("spotit_local_uid");
  if (!localUid) {
    localUid = "local_" + Math.random().toString(36).substring(2, 15);
    localStorage.setItem("spotit_local_uid", localUid);
  }
  return localUid;
}

/**
 * Signs in the user anonymously if they are not already signed in.
 * Returns the uid of the user.
 */
export async function getOrCreateAnonymousUser(): Promise<string> {
  if (isLocalFallback) {
    return getOrCreateLocalUserId();
  }

  return new Promise((resolve) => {
    // Safety timer: if Firebase auth hangs or is slow, fall back gracefully to local persistence
    const safetyTimeout = setTimeout(() => {
      console.warn("Firebase Auth connection timed out. Falling back to local persistence.");
      isLocalFallback = true;
      resolve(getOrCreateLocalUserId());
    }, 3000);

    const unsubscribe = auth.onAuthStateChanged(async (user) => {
      clearTimeout(safetyTimeout);
      unsubscribe();
      if (user) {
        resolve(user.uid);
      } else {
        try {
          const userCredential = await signInAnonymously(auth);
          resolve(userCredential.user.uid);
        } catch (error) {
          console.warn("Firebase Auth fell back to local storage (sandbox/policy limit):", error);
          isLocalFallback = true;
          resolve(getOrCreateLocalUserId());
        }
      }
    });
  });
}
