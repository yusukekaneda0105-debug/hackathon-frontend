import { initializeApp } from "firebase/app";
import { getAuth, GoogleAuthProvider, type Auth } from "firebase/auth";

// Firebase の設定値はソースコードに書かず、環境変数から読み込む。
// ローカル: プロジェクト直下の .env.local（Git 管理外）/ Vercel: Environment Variables。
// 変数名の一覧は .env.example を参照。
const env = import.meta.env;

const REQUIRED_ENV_KEYS = [
  "VITE_FIREBASE_API_KEY",
  "VITE_FIREBASE_AUTH_DOMAIN",
  "VITE_FIREBASE_PROJECT_ID",
  "VITE_FIREBASE_APP_ID",
] as const;

/** 未設定の必須環境変数名（値は含まない） */
export const missingFirebaseEnv: string[] = REQUIRED_ENV_KEYS.filter((key) => !env[key]?.trim());
export const isFirebaseConfigured = missingFirebaseEnv.length === 0;

function createAuth(): Auth | null {
  if (!isFirebaseConfigured) return null;
  const app = initializeApp({
    apiKey: env.VITE_FIREBASE_API_KEY,
    authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
    projectId: env.VITE_FIREBASE_PROJECT_ID,
    appId: env.VITE_FIREBASE_APP_ID,
    storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET || undefined,
    messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID || undefined,
    measurementId: env.VITE_FIREBASE_MEASUREMENT_ID || undefined,
  });
  return getAuth(app);
}

/** 設定が揃っていない場合は null。フリマ画面はこちらを使う。 */
export const firebaseAuth: Auth | null = createAuth();

/**
 * 旧 feed/profile コード（現在の画面には未マウント）との互換用。
 * 新しいコードでは firebaseAuth を使い、null を確認すること。
 */
export const authApp = firebaseAuth as Auth;
export const googleProvider = new GoogleAuthProvider();
