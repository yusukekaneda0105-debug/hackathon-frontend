// 取引を開いた画面（モノ・スキル）。最新の状態を API から取得し、内容を表示できたらその取引の通知を既読にする。
// 次にできる操作は API_CONTRACT.md にあるものだけを出す。実際にできるかの最終判断はバックエンド。
import { useEffect, useRef, useState } from "react";
import { apiErrorMessage, isAbortError } from "../../api/client";
import type { NotificationKind } from "../../api/notifications";
import { updateSkillRequest, type SkillRequest, type SkillRequestAction } from "../../api/skills";
import {
  advanceMockShipping, completeTrade, getSkillRequest, getTrade, updateTrade,
  type DeliveryMethod, type Trade, type TradeAction, type TradeRole,
} from "../../api/trades";
import type { Notifications } from "../../hooks/useNotifications";
import { Thumb } from "../account/AccountPages";
import { formatDate } from "../account/paging";
import { DELIVERY_LABELS, DELIVERY_METHOD_LABELS, REQUEST_STATUS_LABELS, skillPrice, tradeBadge, yen } from "../marketplace/display";
import TradeDetail, { SIMULATION_NOTE } from "./TradeDetail";

type Load<T> = { state: "loading" } | { state: "ready"; data: T } | { state: "error"; message: string };

/** 内容を表示できたら、その取引の未読通知を既読にする（同じ通知は1回だけ試す） */
function useMarkRead(notes: Notifications, kind: NotificationKind, id: number, shown: boolean) {
  const tried = useRef(new Set<number>());
  const { unread, markReadFor } = notes;
  useEffect(() => {
    if (!shown) return;
    const fresh = unread.filter((n) => n.kind === kind && n.request_id === id && !tried.current.has(n.id));
    if (fresh.length === 0) return;
    fresh.forEach((n) => tried.current.add(n.id));
    markReadFor(kind, id);
  }, [shown, unread, markReadFor, kind, id]);
}

function Shell({ title, onBack, children }: { title: string; onBack: () => void; children: React.ReactNode }) {
  return (
    <section className="trade-page" aria-labelledby="trade-page-title">
      <button className="listing-back" type="button" onClick={onBack}>← 取引中へ戻る</button>
      <div className="listing-page-heading"><h1 id="trade-page-title">{title}</h1></div>
      <p className="sim-banner">{SIMULATION_NOTE}</p>
      {children}
    </section>
  );
}

/** 結果と、次に購入者・出品者が行うこと */
function NextStep({ tone, title, buyer, seller, role, buyerLabel = "購入者" }: { tone: "wait" | "ok" | "done" | "stop"; title: string; buyer: string; seller: string; role: TradeRole; buyerLabel?: string }) {
  return (
    <div className={"next-step " + tone} role="status">
      <strong>{title}</strong>
      <dl>
        <div className={role === "buyer" ? "me" : ""}><dt>{buyerLabel}{role === "buyer" ? "（あなた）" : ""}</dt><dd>{buyer}</dd></div>
        <div className={role === "seller" ? "me" : ""}><dt>出品者{role === "seller" ? "（あなた）" : ""}</dt><dd>{seller}</dd></div>
      </dl>
    </div>
  );
}

// ---- モノ ----

function goodsStep(t: Trade, role: TradeRole) {
  const method = t.selected_method ? DELIVERY_METHOD_LABELS[t.selected_method] : "";
  if (t.status === "pending") return <NextStep role={role} tone="wait" title="出品者の承認待ちです。まだ購入は確定していません。"
    buyer="出品者の返答を待ちます。必要なら依頼を取り消せます。" seller="希望された受け取り方法から1つを選んで承認するか、拒否してください。" />;
  if (t.status === "rejected") return <NextStep role={role} tone="stop" title="この購入依頼は拒否されました。購入は成立していません。"
    buyer="この依頼での購入はできません。商品が販売中なら、改めて依頼できます。" seller="対応は不要です。商品は販売中のままです。" />;
  if (t.status === "cancelled") return <NextStep role={role} tone="stop" title="この購入依頼は取り消されました。購入は成立していません。"
    buyer="対応は不要です。" seller="対応は不要です。商品は販売中のままです。" />;
  // 以降は purchased（模擬購入確定）
  if (t.fulfillment_status === "completed") return <NextStep role={role} tone="done"
    title={`取引が完了しました${t.completed_at ? `（${formatDate(t.completed_at)}）` : ""}。受け取り方法：${method}`}
    buyer="対応は不要です。内訳はこの画面と「完了した取引」で確認できます。" seller="対応は不要です。模擬精算額はこの画面で確認できます（実際の送金はありません）。" />;
  if (t.fulfillment_status === "awaiting_campus_meetup") return <NextStep role={role} tone="ok" title={`模擬購入が確定しました。受け取り方法：${method}`}
    buyer="出品者と学内で待ち合わせて商品を受け取り、受け取ったら下のボタンで取引を完了してください。" seller="購入者と学内で待ち合わせて商品を渡してください。購入者が受け取りを確認すると取引が完了します。" />;
  if (t.fulfillment_status === "awaiting_campus_box") return <NextStep role={role} tone="ok" title={`模擬購入が確定しました。受け取り方法：${method}`}
    buyer="出品者が学内ボックスに商品を入れたら受け取り、受け取ったら下のボタンで取引を完了してください。" seller="学内ボックスに商品を入れてください（模擬。実際のボックス予約はありません）。購入者が受け取りを確認すると取引が完了します。" />;
  if (t.fulfillment_status === "awaiting_shipping") return <NextStep role={role} tone="ok" title={`模擬購入が確定しました。受け取り方法：${method}`}
    buyer="出品者が模擬配送を進めます。模擬追跡番号と配送状態を確認してください。模擬配送が「配達完了」になると取引が完了します。" seller="模擬配送の状態を「配送中」「配達完了」の順に進めてください。「配達完了」にすると取引が完了します。" />;
  return <NextStep role={role} tone="ok" title="模擬購入が確定しました。" buyer="—" seller="—" />;
}

export function GoodsTradePage({ id, uid, notes, onBack, onOpenProduct, onChanged }: {
  id: number; uid: string | null; notes: Notifications; onBack: (role: TradeRole | null) => void; onOpenProduct: (id: number) => void; onChanged: () => void;
}) {
  const [load, setLoad] = useState<Load<Trade>>({ state: "loading" });
  const [key, setKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [choice, setChoice] = useState<DeliveryMethod | null>(null);
  const arrivals = notes.arrivals;

  useEffect(() => {
    const c = new AbortController();
    setLoad((s) => (s.state === "ready" ? s : { state: "loading" }));
    getTrade(id, c.signal)
      .then((data) => { setLoad({ state: "ready", data }); setChoice((cur) => cur ?? (data.requested_methods.length === 1 ? data.requested_methods[0] : null)); })
      .catch((e) => { if (!isAbortError(e)) setLoad({ state: "error", message: apiErrorMessage(e, "trade") }); });
    return () => c.abort();
  }, [id, key, arrivals]);
  useMarkRead(notes, "product", id, load.state === "ready");

  const role: TradeRole | null = load.state === "ready" ? (load.data.buyer_uid === uid ? "buyer" : "seller") : null;
  if (load.state === "loading") return <Shell title="取引の詳細" onBack={() => onBack(null)}><div className="list-status" role="status">取引を読み込んでいます…</div></Shell>;
  if (load.state === "error") return <Shell title="取引の詳細" onBack={() => onBack(null)}><div className="list-status error" role="alert"><strong>取引を表示できませんでした</strong><span>{load.message}</span><button className="header-link" onClick={() => setKey((k) => k + 1)}>再読み込み</button></div></Shell>;
  const t = load.data;
  const r = role!;

  async function run(fn: () => Promise<Trade>, context: "tradeUpdate" | "shippingUpdate", confirmText?: string) {
    if (confirmText && !window.confirm(confirmText)) return;
    setBusy(true);
    setError(null);
    try {
      // サーバーが返した最新の取引だけを表示する
      setLoad({ state: "ready", data: await fn() });
      onChanged();
      notes.refresh();
    } catch (e) {
      setError(apiErrorMessage(e, context));
    } finally {
      setBusy(false);
    }
  }
  const act = (body: TradeAction, confirmText?: string) => run(() => updateTrade(t.id, body), "tradeUpdate", confirmText);
  const nextShipping = t.status === "purchased" && t.shipping_status === "mock_label_created" ? "mock_in_transit" as const
    : t.status === "purchased" && t.shipping_status === "mock_in_transit" ? "mock_delivered" as const : null;
  const canComplete = r === "buyer" && t.status === "purchased" && (t.fulfillment_status === "awaiting_campus_meetup" || t.fulfillment_status === "awaiting_campus_box");

  return (
    <Shell title="取引の詳細" onBack={() => onBack(r)}>
      <div className="trade-page-head checkout-card">
        <button className="history-open" onClick={() => onOpenProduct(t.product_id)}>
          <Thumb url={t.product.image_url} />
          <span className="history-info">
            <strong className="history-title">{t.product.title}</strong>
            <span className="history-meta">¥{yen(t.price_yen)}・依頼日 {formatDate(t.created_at)}・取引 #{t.id}</span>
            <span className="history-meta">{r === "buyer" ? "あなたが依頼したモノ" : "あなたが依頼されたモノ"}</span>
          </span>
        </button>
        <span className="request-status trade-badge-lg">{tradeBadge(t)}</span>
      </div>

      {goodsStep(t, r)}

      <div className="trade-actions">
        {r === "seller" && t.status === "pending" && <>
          {t.requested_methods.length > 1 && (
            <fieldset className="approve-methods" disabled={busy}>
              <legend>承認する受け取り方法を1つ選択</legend>
              {t.requested_methods.map((m) => (
                <label key={m}><input type="radio" name={"choice-" + t.id} checked={choice === m} onChange={() => setChoice(m)} /> {DELIVERY_METHOD_LABELS[m]}</label>
              ))}
            </fieldset>
          )}
          <div className="request-actions">
            <button className="market-signup" disabled={busy || !choice} onClick={() => choice && act({ action: "approve", selected_method: choice })}>
              {busy ? "処理中…" : choice ? `${DELIVERY_METHOD_LABELS[choice]}で承認する` : "方法を選んで承認"}
            </button>
            <button className="market-login" disabled={busy} onClick={() => act({ action: "reject" }, "この購入依頼を拒否しますか？")}>拒否する</button>
          </div>
          <small className="trade-muted">承認すると模擬購入が確定し、商品は売り切れになります。{t.requested_methods.includes("shipping") ? "通常配送で承認すると、模擬配送の手配（追跡番号の発行・送料の確定）を行います。" : ""}</small>
        </>}
        {r === "buyer" && t.status === "pending" && (
          <div className="request-actions"><button className="market-login" disabled={busy} onClick={() => act({ action: "cancel" }, "この購入依頼を取り消しますか？")}>{busy ? "処理中…" : "依頼を取り消す"}</button></div>
        )}
        {r === "seller" && nextShipping && (
          <div className="request-actions"><button className="market-signup" disabled={busy} onClick={() => run(() => advanceMockShipping(t.id, nextShipping), "shippingUpdate")}>
            {busy ? "処理中…" : nextShipping === "mock_in_transit" ? "模擬配送中にする" : "模擬配達完了にする（取引完了）"}
          </button></div>
        )}
        {canComplete && (
          <div className="request-actions"><button className="market-signup" disabled={busy}
            onClick={() => run(() => completeTrade(t.id), "tradeUpdate", "商品を受け取りましたか？取引を完了すると元に戻せません。")}>
            {busy ? "処理中…" : "受け取りました（取引を完了する）"}
          </button></div>
        )}
        {error && <p className="form-error" role="alert">{error}</p>}
      </div>

      <div className="checkout-card"><TradeDetail trade={t} role={r} /></div>
    </Shell>
  );
}

// ---- スキル ----

const SKILL_ACTION_LABELS: Record<SkillRequestAction, string> = { accepted: "承諾する", declined: "辞退する", completed: "完了にする", cancelled: "取り消す" };

function skillActions(role: TradeRole, s: SkillRequest["status"]): SkillRequestAction[] {
  if (role === "seller") return s === "requested" ? ["accepted", "declined"] : s === "accepted" ? ["completed"] : [];
  return s === "requested" || s === "accepted" ? ["cancelled"] : [];
}

function skillStep(r: SkillRequest, role: TradeRole) {
  switch (r.status) {
    case "requested": return <NextStep buyerLabel="依頼者" role={role} tone="wait" title="出品者の返答待ちです。" buyer="出品者の返答を待ちます。必要なら依頼を取り消せます。" seller="依頼内容を確認して、承諾または辞退してください。" />;
    case "accepted": return <NextStep buyerLabel="依頼者" role={role} tone="ok" title="出品者が依頼を承諾しました。" buyer="依頼内容に沿ってスキルの提供を受けてください。提供が終わると出品者が完了にします。" seller="依頼内容に沿ってスキルを提供し、終わったら「完了にする」を押してください。" />;
    case "completed": return <NextStep buyerLabel="依頼者" role={role} tone="done" title="取引が完了しました。" buyer="対応は不要です。" seller="対応は不要です。" />;
    case "declined": return <NextStep buyerLabel="依頼者" role={role} tone="stop" title="この依頼は辞退されました。" buyer="この依頼での取引はありません。" seller="対応は不要です。" />;
    case "cancelled": return <NextStep buyerLabel="依頼者" role={role} tone="stop" title="この依頼は取り消されました。" buyer="対応は不要です。" seller="対応は不要です。" />;
  }
}

export function SkillTradePage({ id, uid, notes, onBack, onOpenSkill }: {
  id: number; uid: string | null; notes: Notifications; onBack: (role: TradeRole | null) => void; onOpenSkill: (id: number) => void;
}) {
  const [load, setLoad] = useState<Load<SkillRequest>>({ state: "loading" });
  const [key, setKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const arrivals = notes.arrivals;

  useEffect(() => {
    const c = new AbortController();
    setLoad((s) => (s.state === "ready" ? s : { state: "loading" }));
    getSkillRequest(id, c.signal)
      .then((data) => setLoad({ state: "ready", data }))
      .catch((e) => { if (!isAbortError(e)) setLoad({ state: "error", message: apiErrorMessage(e, "trade") }); });
    return () => c.abort();
  }, [id, key, arrivals]);
  useMarkRead(notes, "skill", id, load.state === "ready");

  if (load.state === "loading") return <Shell title="スキル依頼の詳細" onBack={() => onBack(null)}><div className="list-status" role="status">依頼を読み込んでいます…</div></Shell>;
  if (load.state === "error") return <Shell title="スキル依頼の詳細" onBack={() => onBack(null)}><div className="list-status error" role="alert"><strong>依頼を表示できませんでした</strong><span>{load.message}</span><button className="header-link" onClick={() => setKey((k) => k + 1)}>再読み込み</button></div></Shell>;
  const r = load.data;
  const role: TradeRole = r.requester_uid === uid ? "buyer" : "seller";

  async function act(action: SkillRequestAction) {
    if ((action === "declined" || action === "cancelled") && !window.confirm(action === "declined" ? "この依頼を辞退しますか？" : "この依頼を取り消しますか？")) return;
    setBusy(true);
    setError(null);
    try {
      const updated = await updateSkillRequest(r.id, action);
      setLoad({ state: "ready", data: { ...r, ...updated } });
      notes.refresh();
    } catch (e) {
      setError(apiErrorMessage(e, "requestUpdate"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Shell title="スキル依頼の詳細" onBack={() => onBack(role)}>
      <div className="trade-page-head checkout-card">
        <span className="history-info">
          <button className="inline-link" onClick={() => onOpenSkill(r.skill?.id ?? r.skill_id)}>{r.skill?.title ?? `スキル #${r.skill_id}`}</button>
          <span className="history-meta">{r.skill ? skillPrice(r.skill) : ""}・依頼日 {formatDate(r.created_at)}・依頼 #{r.id}</span>
          <span className="history-meta">{role === "buyer" ? "あなたが依頼したスキル" : "あなたが依頼されたスキル"}</span>
        </span>
        <span className={"request-status trade-badge-lg " + r.status}>{REQUEST_STATUS_LABELS[r.status] ?? r.status}</span>
      </div>
      {skillStep(r, role)}
      <div className="trade-actions">
        {skillActions(role, r.status).length > 0 && <div className="request-actions">
          {skillActions(role, r.status).map((a) => (
            <button key={a} className={a === "accepted" || a === "completed" ? "market-signup" : "market-login"} onClick={() => act(a)} disabled={busy}>{busy ? "処理中…" : SKILL_ACTION_LABELS[a]}</button>
          ))}
        </div>}
        {error && <p className="form-error" role="alert">{error}</p>}
      </div>
      <div className="checkout-card trade-detail">
        <h3 className="trade-sub">依頼内容</h3>
        <p className="request-message">{r.message}</p>
        {r.terms && <dl className="trade-facts">
          <div><dt>依頼時の料金</dt><dd>{skillPrice(r.terms)}</dd></div>
          {r.terms.delivery_mode && <div><dt>提供方法</dt><dd>{DELIVERY_LABELS[r.terms.delivery_mode] ?? r.terms.delivery_mode}</dd></div>}
          {r.terms.duration_minutes != null && <div><dt>目安の時間</dt><dd>{r.terms.duration_minutes}分</dd></div>}
        </dl>}
      </div>
    </Shell>
  );
}
