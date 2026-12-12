// 未ログイン時の案内と、初回の大学選択画面。
// 大学選択は表示する出品を絞り込むためのもので、学生資格や在籍の確認ではない。
import { useState } from "react";
import { apiErrorMessage } from "../../api/client";
import { selectUniversity, type University, type UniversityProfile } from "../../api/universities";

export function WelcomePanel({ onLogin, onSignup, disabled }: { onLogin: () => void; onSignup: () => void; disabled?: boolean }) {
  return (
    <section className="campus-page" aria-label="ログイン・新規登録">
      <div className="campus-actions">
        <button className="market-signup" onClick={onLogin} disabled={disabled}>ログイン</button>
        <button className="market-login" onClick={onSignup} disabled={disabled}>新規登録</button>
      </div>
    </section>
  );
}

export function UniversitySelectPage({ universities, onSelected }: { universities: University[]; onSelected: (p: UniversityProfile) => void }) {
  const [choice, setChoice] = useState<number | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const chosen = universities.find((u) => u.id === choice) ?? null;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!chosen) { setError("大学を1つ選んでください。"); return; }
    if (!window.confirm(`「${chosen.name}」を選びます。選択後は変更できません。よろしいですか？`)) return;
    setSending(true);
    setError(null);
    try {
      // サーバーが返した選択結果だけで画面を切り替える
      onSelected(await selectUniversity(chosen.id));
    } catch (err) {
      setError(apiErrorMessage(err, "university"));
    } finally {
      setSending(false);
    }
  }

  return (
    <section className="campus-page" aria-label="大学の選択">
      <form onSubmit={submit} noValidate>
        <fieldset className="campus-choices" disabled={sending} aria-describedby="select-help select-error">
          <legend className="form-label">大学 <span className="required-mark">必須</span></legend>
          {universities.map((u) => (
            <label key={u.id} className="method-option">
              <input type="radio" name="university" checked={choice === u.id} onChange={() => { setChoice(u.id); setError(null); }} />
              <span><strong>{u.name}</strong></span>
            </label>
          ))}
          {universities.length === 0 && <p className="form-error">選べる大学がありません。時間をおいて再度お試しください。</p>}
        </fieldset>
        <p id="select-help" className="campus-warning">選択後は変更できません。</p>
        <p id="select-error" className="form-error" role="alert">{error}</p>
        <button type="submit" className="market-submit" disabled={sending || universities.length === 0}>{sending ? "保存しています…" : "始める"}</button>
      </form>
    </section>
  );
}
