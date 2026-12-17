
import { initializeApp, getApp, getApps } from "firebase/app";

import { initializeAuth } from "firebase/auth";

// Firebase 13.5.1 TypeScript declaration workaround
// @ts-expect-error Function exists in the React Native runtime.
import { getReactNativePersistence } from "firebase/auth";

import { getFirestore } from "firebase/firestore";
import AsyncStorage from "@react-native-async-storage/async-storage";

const firebaseConfig = {
 apiKey: "AIzaSyC8FyFrpURwP7PvbHASnKrcQdWJRSslmXY",
  authDomain: "califnco-ecommerce-7cdb7.firebaseapp.com",
  projectId: "califnco-ecommerce-7cdb7",
  storageBucket: "califnco-ecommerce-7cdb7.firebasestorage.app",
  messagingSenderId: "924067448153",
  appId: "1:924067448153:web:90e14906cfaf317995b848"
};

const app = getApps().length > 0
  ? getApp()
  : initializeApp(firebaseConfig);

export const auth = initializeAuth(app, {
  persistence: getReactNativePersistence(AsyncStorage),
});

export const db = getFirestore(app);

export default app;
