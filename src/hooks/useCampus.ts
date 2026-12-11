// ログイン中の人の大学選択と開発者権限。どちらも API（GET /me/university）の値だけを使う。
// FE はメールアドレスで開発者や大学を判定しない。
import { useCallback, useEffect, useState } from "react";
import { apiErrorMessage, isAbortError } from "../api/client";
import { getMyUniversity, listUniversities, type University, type UniversityProfile } from "../api/universities";

export type Campus =
  | { state: "off" }
  | { state: "loading" }
  | { state: "error"; message: string }
  | { state: "ready"; profile: UniversityProfile; universities: University[] };

export function useCampus(signedIn: boolean, uid: string | null) {
  const [campus, setCampus] = useState<Campus>({ state: "off" });
  const [key, setKey] = useState(0);

  useEffect(() => {
    if (!signedIn) { setCampus({ state: "off" }); return; }
    const c = new AbortController();
    setCampus({ state: "loading" });
    Promise.all([getMyUniversity(c.signal), listUniversities(c.signal)])
      .then(([profile, universities]) => setCampus({ state: "ready", profile, universities }))
      .catch((e) => { if (!isAbortError(e)) setCampus({ state: "error", message: apiErrorMessage(e, "university") }); });
    return () => c.abort();
  }, [signedIn, uid, key]);

  const retry = useCallback(() => setKey((k) => k + 1), []);
  /** 大学選択に成功したときにサーバーが返した値で更新する */
  const update = useCallback((profile: UniversityProfile) => {
    setCampus((s) => (s.state === "ready" ? { ...s, profile } : s));
  }, []);
  return { campus, retry, update };
}

/** 一覧・出品・取引を使える状態か（大学選択済み、または開発者） */
export function campusReady(c: Campus): c is Extract<Campus, { state: "ready" }> {
  return c.state === "ready" && !c.profile.selection_required;
}

export function universityName(c: Campus, id: number | null | undefined) {
  if (c.state !== "ready" || id == null) return null;
  return c.universities.find((u) => u.id === id)?.name ?? null;
}

/** ヘッダーなどに出す、今どの範囲の出品を表示しているかの説明 */
export function scopeText(c: Campus) {
  if (c.state !== "ready") return null;
  if (c.profile.is_developer) return "開発者アカウント：全大学の出品を表示中";
  const name = universityName(c, c.profile.university_id);
  return name ? `${name}の出品を表示中` : null;
}

/** 新しく出品したときに表示される範囲の説明 */
export function audienceText(c: Campus) {
  if (c.state !== "ready") return null;
  if (c.profile.is_developer) return "開発者アカウントの出品は、全大学の利用者に表示されます。";
  const name = universityName(c, c.profile.university_id);
  return name ? `この出品は${name}の利用者に表示されます。` : null;
}
