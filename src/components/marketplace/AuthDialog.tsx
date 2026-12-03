import { FormEvent, useState } from "react";
import { authErrorMessage, signInWithEmail, signUpWithEmail } from "../../firebase/emailAuth";

export type AuthMode = "login" | "signup";

type Props = {
  initialMode: AuthMode;
  onClose: () => void;
  onSuccess: (message: string) => void;
};

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validate(mode: AuthMode, email: string, password: string, confirm: string): string | null {
  if (!email.trim()) return "メールアドレスを入力してください。";
  if (!EMAIL_PATTERN.test(email.trim())) return "メールアドレスの形式が正しくありません。";
  if (!password) return "パスワードを入力してください。";
  if (mode === "signup") {
    if (password.length < 6) return "パスワードは6文字以上にしてください。";
    if (password !== confirm) return "確認用パスワードが一致しません。";
  }
  return null;
}

export default function AuthDialog({ initialMode, onClose, onSuccess }: Props) {
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const isSignup = mode === "signup";

  function switchMode(next: AuthMode) {
    setMode(next);
    setError(null);
    setConfirm("");
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const problem = validate(mode, email, password, confirm);
    if (problem) {
      setError(problem);
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      if (isSignup) {
        await signUpWithEmail(email, password);
        onSuccess("登録が完了しました。ログインしています。");
      } else {
        await signInWithEmail(email, password);
        onSuccess("ログインしました。");
      }
    } catch (err) {
      setError(authErrorMessage(err));
      setSubmitting(false);
    }
  }

  return (
    <div className="modal-backdrop" onClick={() => !submitting && onClose()} role="presentation">
      <section className="auth-modal" role="dialog" aria-modal="true" aria-labelledby="auth-title" onClick={(event) => event.stopPropagation()}>
        <button className="modal-close" aria-label="閉じる" onClick={onClose} disabled={submitting}>×</button>
        <span className="section-kicker">{isSignup ? "CREATE ACCOUNT" : "WELCOME BACK"}</span>
        <h2 id="auth-title">{isSignup ? "新規登録" : "ログイン"}</h2>

        <div className="auth-tabs" role="tablist" aria-label="ログインと新規登録の切り替え">
          <button type="button" role="tab" aria-selected={!isSignup} className={!isSignup ? "active" : ""} onClick={() => switchMode("login")} disabled={submitting}>ログイン</button>
          <button type="button" role="tab" aria-selected={isSignup} className={isSignup ? "active" : ""} onClick={() => switchMode("signup")} disabled={submitting}>新規登録</button>
        </div>

        <form className="auth-form" onSubmit={handleSubmit} noValidate>
          <label>
            <span>メールアドレス</span>
            <input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" disabled={submitting} autoFocus />
          </label>
          <label>
            <span>パスワード{isSignup && <small>（6文字以上）</small>}</span>
            <input type="password" autoComplete={isSignup ? "new-password" : "current-password"} value={password} onChange={(e) => setPassword(e.target.value)} disabled={submitting} />
          </label>
          {isSignup && (
            <label>
              <span>パスワード（確認）</span>
              <input type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} disabled={submitting} />
            </label>
          )}

          {error && <p className="auth-error" role="alert">{error}</p>}

          <button type="submit" className="modal-primary" disabled={submitting}>
            {submitting ? (isSignup ? "登録しています…" : "ログインしています…") : (isSignup ? "登録する" : "ログインする")}
          </button>
        </form>

        <small className="modal-caption">
          {isSignup ? "既にアカウントをお持ちの方は「ログイン」へ" : "はじめての方は「新規登録」へ"}
        </small>
      </section>
    </div>
  );
}
