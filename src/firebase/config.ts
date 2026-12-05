import { initializeApp, type FirebaseApp } from "firebase/app";
import { getAuth, GoogleAuthProvider, type Auth } from "firebase/auth";
const env=import.meta.env;
const REQUIRED_ENV_KEYS=["VITE_FIREBASE_API_KEY","VITE_FIREBASE_AUTH_DOMAIN","VITE_FIREBASE_PROJECT_ID","VITE_FIREBASE_APP_ID"] as const;
export const missingFirebaseEnv:string[]=REQUIRED_ENV_KEYS.filter(key=>!env[key]?.trim());
export const isFirebaseConfigured=missingFirebaseEnv.length===0;
function createApp():FirebaseApp|null{if(!isFirebaseConfigured)return null;return initializeApp({apiKey:env.VITE_FIREBASE_API_KEY,authDomain:env.VITE_FIREBASE_AUTH_DOMAIN,projectId:env.VITE_FIREBASE_PROJECT_ID,appId:env.VITE_FIREBASE_APP_ID,storageBucket:env.VITE_FIREBASE_STORAGE_BUCKET||undefined,messagingSenderId:env.VITE_FIREBASE_MESSAGING_SENDER_ID||undefined,measurementId:env.VITE_FIREBASE_MEASUREMENT_ID||undefined});}
export const firebaseApp=createApp();
export const firebaseAuth:Auth|null=firebaseApp?getAuth(firebaseApp):null;
/** 旧 feed/profile コードとの互換用。 */
export const authApp=firebaseAuth as Auth;
export const googleProvider=new GoogleAuthProvider();
