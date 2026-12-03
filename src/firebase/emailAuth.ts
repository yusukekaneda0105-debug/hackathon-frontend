// メールアドレス + パスワード認証の小さなラッパー。
// Firebase の初期化は既存の ./config.ts を再利用する（設定値はここでは扱わない）。
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  type User,
} from "firebase/auth";
import { FirebaseError } from "firebase/app";
import { firebaseAuth, isFirebaseConfigured, missingFirebaseEnv } from "./config";

export { isFirebaseConfigured, missingFirebaseEnv };

class FirebaseNotConfiguredError extends Error {}

function requireAuth() {
  if (!firebaseAuth) throw new FirebaseNotConfiguredError();
  return firebaseAuth;
}

export async function signUpWithEmail(email: string, password: string) {
  return createUserWithEmailAndPassword(requireAuth(), email.trim(), password);
}

export async function signInWithEmail(email: string, password: string) {
  return signInWithEmailAndPassword(requireAuth(), email.trim(), password);
}

export async function signOutCurrentUser() {
  return signOut(requireAuth());
}

/** ログイン中ユーザーの Firebase ID トークン（未ログインなら null）。値はログに出さないこと。 */
export async function getCurrentIdToken(forceRefresh = false): Promise<string | null> {
  const user = firebaseAuth?.currentUser;
  return user ? user.getIdToken(forceRefresh) : null;
}

// 設定が無い場合は監視しない（呼び出し側は isFirebaseConfigured で判定する）
export function watchAuthState(onChange: (user: User | null) => void, onError: () => void) {
  if (!firebaseAuth) return () => {};
  return onAuthStateChanged(firebaseAuth, onChange, onError);
}

// Firebase のエラーコードを、画面に出せる日本語メッセージに変換する。
export function authErrorMessage(error: unknown): string {
  if (error instanceof FirebaseNotConfiguredError) {
    return "ログイン機能の設定（Firebase の環境変数）が未完了です。管理者に確認してください。";
  }
  const code = error instanceof FirebaseError ? error.code : "";
  switch (code) {
    case "auth/invalid-email":
      return "メールアドレスの形式が正しくありません。";
    case "auth/missing-password":
      return "パスワードを入力してください。";
    case "auth/weak-password":
      return "パスワードは6文字以上にしてください。";
    case "auth/email-already-in-use":
      return "このメールアドレスは既に登録されています。ログインしてください。";
    case "auth/invalid-credential":
    case "auth/user-not-found":
    case "auth/wrong-password":
      return "メールアドレスまたはパスワードが違います。";
    case "auth/user-disabled":
      return "このアカウントは利用できません。";
    case "auth/too-many-requests":
      return "試行回数が多すぎます。しばらく待ってから再度お試しください。";
    case "auth/network-request-failed":
      return "ネットワークに接続できません。通信環境を確認してください。";
    case "auth/operation-not-allowed":
      return "メール/パスワード認証が有効になっていません（Firebase Console の設定が必要です）。";
    case "auth/invalid-api-key":
    case "auth/api-key-not-valid.-please-pass-a-valid-api-key.":
    case "auth/configuration-not-found":
      return "Firebase の設定に問題があります。管理者に確認してください。";
    default:
      return "処理に失敗しました。時間をおいて再度お試しください。";
  }
}
