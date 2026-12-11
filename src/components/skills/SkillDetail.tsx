import { FormEvent, useEffect, useState } from "react";
import { apiErrorMessage, isAbortError } from "../../api/client";
import { getSkill, requestSkill, type Skill } from "../../api/skills";
import type { AuthStatus } from "../../hooks/useAuthUser";
import { DELIVERY_LABELS, PRICE_TYPE_LABELS, skillPrice } from "../marketplace/display";
import SkillPhoto from "./SkillPhoto";
import type { FavoriteControl } from "../marketplace/ProductCard";

type Props = {
  id: number;
  authStatus: AuthStatus;
  currentUid: string | null;
  onBack: () => void;
  onRequireLogin: () => void;
  onOpenRequests: () => void;
  /** 自分の出品のときに編集フォームを開く */
  onEdit: (skill: Skill) => void;
  /** 自分以外の出品で、お気に入り API が使えるときだけ返す */
  favoriteFor: (skill: Skill) => FavoriteControl | undefined;
  /** 自分の出品を取り下げる */
  onWithdraw: (skill: Skill) => void;
};
type Load = { state: "loading" } | { state: "ready"; skill: Skill } | { state: "error"; message: string };
type Send = { step: "idle" } | { step: "sending" } | { step: "done" } | { step: "error"; message: string };

export default function SkillDetail({ id, authStatus, currentUid, onBack, onRequireLogin, onOpenRequests, onEdit, favoriteFor, onWithdraw }: Props) {
  const [load, setLoad] = useState<Load>({ state: "loading" });
  const [message, setMessage] = useState("");
  const [send, setSend] = useState<Send>({ step: "idle" });

  useEffect(() => {
    const controller = new AbortController();
    setLoad({ state: "loading" });
    setSend({ step: "idle" });
    getSkill(id, controller.signal)
      .then((skill) => setLoad({ state: "ready", skill }))
      .catch((e) => { if (!isAbortError(e)) setLoad({ state: "error", message: apiErrorMessage(e, "skill") }); });
    return () => controller.abort();
  }, [id]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!message.trim()) { setSend({ step: "error", message: "依頼内容を入力してください。" }); return; }
    if (message.trim().length > 2000) { setSend({ step: "error", message: "依頼内容は2000文字以内にしてください。" }); return; }
    setSend({ step: "sending" });
    try {
      await requestSkill(id, message.trim());
      // 201 などの成功応答が返ったときだけ「送信しました」と表示する
      setSend({ step: "done" });
      setMessage("");
    } catch (err) {
      setSend({ step: "error", message: apiErrorMessage(err, "request") });
    }
  }

  function requestArea(skill: Skill) {
    if (send.step === "done") {
      return <div className="purchase-done" role="status">
        <strong>依頼を送信しました</strong>
        <span>出品者が承諾すると、取引が始まります。状況は右上のメニューの「取引中」で確認できます。</span>
        <button className="modal-primary" onClick={onOpenRequests}>取引中の依頼を見る</button>
      </div>;
    }
    if (skill.status !== "active") return <button className="modal-primary" disabled>現在は依頼を受け付けていません</button>;
    if (authStatus === "unconfigured") return <button className="modal-primary" disabled>ログイン設定が未完了です</button>;
    if (authStatus !== "signedIn") {
      return <>
        <button className="modal-primary" onClick={onRequireLogin} disabled={authStatus === "loading"}>ログインして依頼する</button>
        <small className="modal-caption">依頼にはログインが必要です。</small>
      </>;
    }
    if (currentUid === skill.seller_uid) {
      return <>
        <button className="modal-primary" disabled>あなたの出品です</button>
        <button className="header-link" onClick={() => onEdit(skill)}>このスキルを編集する</button>
        <button type="button" className="modal-secondary modal-danger own-withdraw" onClick={() => onWithdraw(skill)}>取り下げる</button>
      </>;
    }
    const busy = send.step === "sending";
    return (
      <form className="request-form" onSubmit={submit} noValidate>
        <label className="listing-field"><span className="form-label">依頼内容</span>
          <textarea value={message} onChange={(e) => setMessage(e.target.value)} rows={5} maxLength={2000}
            placeholder="例：統計学の期末試験に向けて、回帰分析の考え方を1時間ほど教えてほしいです。来週の平日夕方が希望です。" disabled={busy} />
        </label>
        {send.step === "error" && <p className="form-error" role="alert">{send.message}</p>}
        <button type="submit" className="market-submit" disabled={busy}>{busy ? "送信しています…" : "依頼を送る"}</button>
        <small className="modal-caption">送信後、出品者が承諾するまで取引は始まりません。決済は発生しません。</small>
      </form>
    );
  }

  return (
    <section className="skill-detail" aria-labelledby="skill-title">
      <button className="listing-back" type="button" onClick={onBack}>← スキル一覧へ戻る</button>
      {load.state === "loading" && <div className="list-status" role="status">読み込んでいます…</div>}
      {load.state === "error" && <div className="list-status error" role="alert"><strong>スキルを表示できませんでした</strong><span>{load.message}</span></div>}
      {load.state === "ready" && <div className="skill-detail-body">
        <div className="skill-detail-main">
          <SkillPhoto imagePath={load.skill.image_path ?? null} signedIn={authStatus === "signedIn"} className="skill-detail-photo" />
          <span className="skill-category">{load.skill.category}</span>
          <h1 id="skill-title">{load.skill.title}</h1>
          <dl className="skill-facts">
            <div><dt>料金</dt><dd>{skillPrice(load.skill)}{load.skill.price_type === "fixed" && <small>（{PRICE_TYPE_LABELS.fixed}）</small>}</dd></div>
            <div><dt>提供方法</dt><dd>{DELIVERY_LABELS[load.skill.delivery_mode] ?? load.skill.delivery_mode}</dd></div>
            {load.skill.duration_minutes != null && <div><dt>目安の時間</dt><dd>{load.skill.duration_minutes}分</dd></div>}
            <div><dt>出品日</dt><dd>{new Date(load.skill.created_at).toLocaleDateString("ja-JP")}</dd></div>
          </dl>
          <h2>内容</h2>
          <p className="skill-description">{load.skill.description}</p>
        </div>
        <aside className="skill-detail-side">
          <strong className="skill-side-price">{skillPrice(load.skill)}</strong>
          {(() => {
            const fav = favoriteFor(load.skill);
            return fav && <button className={"favorite-inline" + (fav.on ? " on" : "")} onClick={fav.toggle} disabled={fav.busy} aria-pressed={fav.on}>
              <span aria-hidden="true">{fav.on ? "♥" : "♡"}</span> {fav.on ? "お気に入り済み" : "お気に入り"}
            </button>;
          })()}
          {requestArea(load.skill)}
        </aside>
      </div>}
    </section>
  );
}
