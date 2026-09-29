import { initializeApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";
import { getAuth } from "firebase/auth";
import { getAnalytics, isSupported } from "firebase/analytics";

// Your web app's Firebase configuration
// For Firebase JS SDK v7.20.0 and later, measurementId is optional
const firebaseConfig = {
  apiKey: "AIzaSyDqO5fntFMrQm9Us6wHut34f4orTOODNl0",
  authDomain: "app-laricas.firebaseapp.com",
  projectId: "app-laricas",
  storageBucket: "app-laricas.firebasestorage.app",
  messagingSenderId: "84132713701",
  appId: "1:84132713701:web:2945fb1a0f1072a4bab00c",
  measurementId: "G-27RXNEKLFV"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
export const auth = getAuth(app);

export let analytics: any = null;
if (typeof window !== "undefined") {
  isSupported().then((supported) => {
    if (supported) {
      try {
        analytics = getAnalytics(app);
      } catch (e) {
        console.warn("Analytics not initialized:", e);
      }
    }
  }).catch(() => {});
}

