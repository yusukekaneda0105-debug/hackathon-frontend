import { useEffect, useState } from "react";
import type { User } from "firebase/auth";
import { isFirebaseConfigured, watchAuthState } from "../firebase/emailAuth";

export type AuthStatus = "loading" | "signedIn" | "signedOut" | "error" | "unconfigured";

// Firebase のログイン状態を監視し、画面で使いやすい形で返す。
export function useAuthUser() {
  const [user, setUser] = useState<User | null>(null);
  const [status, setStatus] = useState<AuthStatus>(isFirebaseConfigured ? "loading" : "unconfigured");

  useEffect(() => {
    if (!isFirebaseConfigured) return;
    const unsubscribe = watchAuthState(
      (nextUser) => {
        setUser(nextUser);
        setStatus(nextUser ? "signedIn" : "signedOut");
      },
      () => {
        setUser(null);
        setStatus("error");
      },
    );
    return unsubscribe;
  }, []);

  return { user, status };
}
