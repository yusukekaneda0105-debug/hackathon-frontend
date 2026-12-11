// 取引を開いた画面（モノ・スキル）。最新の状態を API から取得し、取得できたらその取引の通知を既読にする。
// 表示するのは「いまの状態」と「閲覧中のあなたが次にすること」だけ。先の段階のボタンや相手側の手順は出さない。
// 操作は API_CONTRACT.md の fulfillment_status ごとの表にあるものだけ。実際にできるかの最終判断はバックエンド。
import { useEffect, useState } from "react";
import { apiErrorMessage, isAbortError } from "../../api/client";
import type { NotificationKind } from "../../api/notifications";
import { updateSkillRequest, type SkillRequest, type SkillRequestAction } from "../../api/skills";
import {
  advanceMockShipping, completeTrade, getSkillRequest, getTrade, payTrade, recordBoxDeposit, updateTrade,
  type DeliveryMethod, type MockShippingStatus, type Trade, type TradeAction, type TradeRole,
} from "../../api/trades";
import type { Notifications } from "../../hooks/useNotifications";
import { Thumb } from "../account/AccountPages";
import { formatDate } from "../account/paging";
import {
  currentStepKey, DELIVERY_LABELS, DELIVERY_METHOD_LABELS, REQUEST_STATUS_LABELS, SHIPPING_STATUS_LABELS,
  skillPrice, tradeStatusLabel, tradeSteps, yen, type TradeStep,
} from "../marketplace/display";
import MeetupPicker from "./MeetupPicker";
import { choiceText, jst, useMeetupPoints } from "./meetup";
import TradeDetail, { SIMULATION_NOTE } from "./TradeDetail";
import TradeMessages from "./TradeMessages";

type Load<T> = { state: "loading" } | { state: "ready"; data: T } | { state: "error"; message: string };

/**
 * 取引の詳細を取得できるたびに、その取引の自分宛て未読通知をまとめて既読にする
 * （API_CONTRACT: 詳細の取得に成功した後に PATCH /me/notifications/trades/{kind}/{id}/read）
 */
function useMarkRead(notes: Notifications, kind: NotificationKind, id: number, fetched: number) {
  const { markReadFor } = notes;
  useEffect(() => {
    if (fetched > 0) markReadFor(kind, id);
    // 取得に成功した回数が増えたときだけ呼ぶ
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fetched, kind, id]);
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

/** 進行状況（デジタル庁デザインシステムのステップナビゲーションに沿った、現在の段階が分かる番号付きリスト） */
function StepNav({ steps, current }: { steps: TradeStep[]; current: string }) {
  const index = current === "finished" ? steps.length : steps.findIndex((s) => s.key === current);
  return (
    <ol className="step-nav" aria-label="取引の進行状況">
      {steps.map((s, i) => {
        const state = i < index ? "done" : i === index ? "current" : "todo";
        return (
          <li key={s.key} className={state} aria-current={state === "current" ? "step" : undefined}>
            <span className="step-mark" aria-hidden="true">{state === "done" ? "✓" : i + 1}</span>
            <span className="step-label">{s.label}<span className="visually-hidden">{state === "done" ? "（完了）" : state === "current" ? "（現在の段階）" : ""}</span></span>
          </li>
        );
      })}
    </ol>
  );
}

/** いまの状況と、あなたが次にすること（1つのまとまりで表示する） */
function NowPanel({ tone, title, children }: { tone: "action" | "wait" | "done" | "stop"; title: string; children?: React.ReactNode }) {
  return (
    <section className={"now-panel " + tone} aria-labelledby="now-title">
      <p className="now-kicker">{tone === "action" ? "あなたが次にすること" : tone === "wait" ? "相手の操作を待っています" : tone === "done" ? "完了" : "終了"}</p>
      <h2 id="now-title">{title}</h2>
      {children}
    </section>
  );
}

const NEXT_SHIPPING: Partial<Record<MockShippingStatus | "none", { to: MockShippingStatus; label: string; help: string }>> = {
  none: { to: "mock_label_created", label: "配送手続きをする（模擬）", help: "模擬配送の手続きをすると、追跡番号と送料が記録されます。" },
  mock_label_created: { to: "mock_in_transit", label: "発送しました（配送中にする）", help: "商品を発送したら、配送中にしてください。" },
  mock_in_transit: { to: "mock_delivered", label: "配達完了にする", help: "配達が終わったら、配達完了にしてください。購入者が受け取りを確認すると取引が完了します。" },
};

// ---- モノ ----

export function GoodsTradePage({ id, notes, onBack, onOpenProduct, onChanged }: {
  id: number; notes: Notifications; onBack: (role: TradeRole | null) => void; onOpenProduct: (id: number) => void; onChanged: () => void;
}) {
  const [load, setLoad] = useState<Load<Trade>>({ state: "loading" });
  const [key, setKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [choice, setChoice] = useState<DeliveryMethod | null>(null);
  const [fetched, setFetched] = useState(0);
  const arrivals = notes.arrivals;

  useEffect(() => {
    const c = new AbortController();
    setLoad((s) => (s.state === "ready" ? s : { state: "loading" }));
    getTrade(id, c.signal)
      .then((data) => { setLoad({ state: "ready", data }); setFetched((n) => n + 1); setChoice((cur) => cur ?? (data.requested_methods.length === 1 ? data.requested_methods[0] : null)); })
      .catch((e) => { if (!isAbortError(e)) setLoad({ state: "error", message: apiErrorMessage(e, "trade") }); });
    return () => c.abort();
  }, [id, key, arrivals]);
  useMarkRead(notes, "product", id, fetched);

  if (load.state === "loading") return <Shell title="取引の詳細" onBack={() => onBack(null)}><div className="list-status" role="status">取引を読み込んでいます…</div></Shell>;
  if (load.state === "error") return <Shell title="取引の詳細" onBack={() => onBack(null)}><div className="list-status error" role="alert"><strong>取引を表示できませんでした</strong><span>{load.message}</span><button className="header-link" onClick={() => setKey((k) => k + 1)}>再読み込み</button></div></Shell>;
  const t = load.data;
  const r = t.viewer_role;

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
  const saved = (next: Trade) => { setLoad({ state: "ready", data: next }); onChanged(); notes.refresh(); };

  const steps = tradeSteps(t.selected_method);
  const ended = t.status === "rejected" || t.status === "cancelled";
  const meetupAdjusting = t.fulfillment_status === "awaiting_meetup_agreement";

  return (
    <Shell title="取引の詳細" onBack={() => onBack(r)}>
      <div className="trade-page-head checkout-card">
        <button className="history-open" onClick={() => onOpenProduct(t.product_id)}>
          <Thumb url={t.product.image_url} />
          <span className="history-info">
            <strong className="history-title">{t.product.title}</strong>
            <span className="history-meta">¥{yen(t.price_yen)}・依頼日 {formatDate(t.created_at)}・取引 #{t.id}</span>
            <span className="history-meta">{r === "buyer" ? "あなたが購入を依頼した商品" : "あなたの出品への購入依頼"}</span>
          </span>
        </button>
        <span className="request-status trade-badge-lg">{tradeStatusLabel(t, r)}</span>
      </div>

      {!ended && <StepNav steps={steps} current={currentStepKey(t)} />}

      <GoodsNow trade={t} busy={busy} choice={choice} setChoice={setChoice} act={act} run={run} onSaved={saved} />
      {error && <p className="form-error" role="alert">{error}</p>}

      {/* DM は取引詳細からいつでも開ける。日時調整中は静的に強調して最初から開く */}
      <TradeMessages kind="product" id={t.id} emphasize={meetupAdjusting} refreshKey={arrivals}
        note={t.selected_method === "campus_meetup" && !t.paid_at ? "DMで相談しても、それだけでは合意になりません。合意は上の「待ち合わせの地点と日時」で同じものを選んだときに成立します。" : undefined} />

      <details className="checkout-card trade-more" open={t.fulfillment_status === "completed" || ended}>
        <summary>取引の内容と金額</summary>
        <TradeDetail trade={t} />
      </details>
    </Shell>
  );
}

type NowProps = {
  trade: Trade; busy: boolean;
  choice: DeliveryMethod | null; setChoice: (m: DeliveryMethod) => void;
  act: (body: TradeAction, confirmText?: string) => void;
  run: (fn: () => Promise<Trade>, context: "tradeUpdate" | "shippingUpdate", confirmText?: string) => void;
  onSaved: (t: Trade) => void;
};

function GoodsNow({ trade: t, busy, choice, setChoice, act, run, onSaved }: NowProps) {
  const r = t.viewer_role;
  const method = t.selected_method ? DELIVERY_METHOD_LABELS[t.selected_method] : "";
  const cancelButton = r === "buyer" && t.status === "pending" && !t.paid_at && (
    <button className="text-danger" disabled={busy} onClick={() => act({ action: "cancel" }, "この取引を取り消しますか？")}>この取引を取り消す</button>
  );

  if (t.status === "rejected") return <NowPanel tone="stop" title={r === "buyer" ? "出品者がこの購入依頼を拒否しました" : "この購入依頼を拒否しました"}>
    <p>{r === "buyer" ? "購入は成立していません。" : "対応は不要です。"}</p></NowPanel>;
  if (t.status === "cancelled") return <NowPanel tone="stop" title={r === "buyer" ? "この取引を取り消しました" : "購入者がこの取引を取り消しました"}>
    <p>対応は不要です。</p></NowPanel>;

  switch (t.fulfillment_status) {
    case "completed":
      return <NowPanel tone="done" title="取引完了">
        <p>{t.completed_at ? `${formatDate(t.completed_at)}に` : ""}購入者が受け取りを確認しました。内容と金額は下の「取引の内容と金額」で確認できます。</p>
      </NowPanel>;

    case "awaiting_meetup_agreement":
      return <NowPanel tone={t.meetup?.[r] && t.meetup.status === "one_selected" ? "wait" : "action"} title="待ち合わせの地点と日時を選んでください">
        {t.listing_university_id !== null && <p>あなたと相手が同じ地点・同じ日時を選ぶと合意済みになります。</p>}
        <MeetupPicker trade={t} onSaved={onSaved} />
        {cancelButton}
      </NowPanel>;

    case "awaiting_payment": {
      const fee = r === "buyer" ? (t.settlement ?? t.estimates.find((f) => f.method === t.selected_method) ?? null) : null;
      return r === "buyer"
        ? <NowPanel tone="action" title="模擬決済をしてください">
          {t.selected_method === "campus_meetup" && <AgreedMeetup trade={t} />}
          <p>{method}で承認されました。模擬決済をすると取引が進みます（実際の支払いはありません）。</p>
          {fee && "buyer_total_yen" in fee && <p className="now-amount">お支払い（模擬）<strong>¥{yen(fee.buyer_total_yen)}</strong></p>}
          <div className="request-actions">
            <button className="market-signup" disabled={busy} onClick={() => run(() => payTrade(t.id), "tradeUpdate", "模擬決済をします。実際の支払いは発生しません。よろしいですか？")}>{busy ? "処理中…" : "模擬決済する"}</button>
          </div>
          {cancelButton}
        </NowPanel>
        : <NowPanel tone="wait" title="購入者の模擬決済を待っています">
          {t.selected_method === "campus_meetup" && <AgreedMeetup trade={t} />}
          <p>{method}で承認しました。</p>
        </NowPanel>;
    }

    case "awaiting_campus_meetup": {
      const when = t.meetup?.buyer?.starts_at_jst ?? null;
      return r === "buyer"
        ? <NowPanel tone="action" title="待ち合わせ場所で商品を受け取ってください">
          <AgreedMeetup trade={t} />
          <p>商品を受け取ったら、受取確認をしてください。確認すると取引が完了します。</p>
          <ReceiveButton trade={t} busy={busy} run={run} notBefore={when} />
        </NowPanel>
        : <NowPanel tone="action" title="待ち合わせ場所で商品を渡してください">
          <AgreedMeetup trade={t} />
          <p>購入者が受け取りを確認すると取引が完了します。</p>
        </NowPanel>;
    }

    case "awaiting_box_deposit":
      return r === "seller"
        ? <NowPanel tone="action" title="学内ボックスに商品を入れてください">
          <p>購入者の模擬決済が済みました。ボックスに入れたら、下のボタンで記録してください（模擬。実際のボックス予約はありません）。</p>
          <div className="request-actions">
            <button className="market-signup" disabled={busy} onClick={() => run(() => recordBoxDeposit(t.id), "tradeUpdate", "商品をボックスに入れたことを記録します。よろしいですか？")}>{busy ? "処理中…" : "ボックスに入れました"}</button>
          </div>
        </NowPanel>
        : <NowPanel tone="wait" title="まだボックスに入っていません">
          <p>出品者がボックスに入れるのを待っています。入れられたらお知らせします。</p>
        </NowPanel>;

    case "awaiting_campus_box":
      return r === "buyer"
        ? <NowPanel tone="action" title="学内ボックスから商品を回収してください">
          <p>出品者が{t.box_deposited_at ? formatDate(t.box_deposited_at) + "に" : ""}ボックスに入れました。回収して受け取ったら、受取確認をしてください。</p>
          <ReceiveButton trade={t} busy={busy} run={run} />
        </NowPanel>
        : <NowPanel tone="wait" title="購入者の回収を待っています">
          <p>購入者が回収して受取確認をすると取引が完了します。</p>
        </NowPanel>;

    case "awaiting_shipping": {
      const next = NEXT_SHIPPING[t.shipping_status ?? "none"];
      if (r === "seller") return <NowPanel tone="action" title={t.shipping_status ? `配送状況：${SHIPPING_STATUS_LABELS[t.shipping_status]}` : "配送手続きをしてください"}>
        {next && <>
          <p>{next.help}</p>
          <div className="request-actions">
            <button className="market-signup" disabled={busy} onClick={() => run(() => advanceMockShipping(t.id, next.to), "shippingUpdate")}>{busy ? "処理中…" : next.label}</button>
          </div>
        </>}
        <ShippingInfo trade={t} />
      </NowPanel>;
      return <NowPanel tone="wait" title={t.shipping_status === "mock_in_transit" ? "配送中です" : t.shipping_status ? "出品者が発送の準備をしています" : "出品者の配送手続きを待っています"}>
        <ShippingInfo trade={t} />
      </NowPanel>;
    }

    case "awaiting_shipping_receipt":
      return r === "buyer"
        ? <NowPanel tone="action" title="配達完了：商品を受け取ったら受取確認をしてください">
          <ShippingInfo trade={t} />
          <p>配達完了だけでは取引は完了しません。実際に受け取ったことを確認してから押してください。</p>
          <ReceiveButton trade={t} busy={busy} run={run} />
        </NowPanel>
        : <NowPanel tone="wait" title="配達完了・購入者の受取確認待ちです">
          <ShippingInfo trade={t} />
          <p>購入者が受け取りを確認すると取引が完了します。</p>
        </NowPanel>;
  }

  // 承認前（status=pending、fulfillment_status=null）
  const meetupBlocked = choice === "campus_meetup" && t.listing_university_id === null;
  if (r === "seller") return <NowPanel tone="action" title="購入依頼が届いています：承認するか拒否してください">
    {t.requested_methods.length > 1
      ? <fieldset className="approve-methods" disabled={busy}>
        <legend>受け渡し方法を1つ選んで承認します</legend>
        {t.requested_methods.map((m) => (
          <label key={m}><input type="radio" name={"choice-" + t.id} checked={choice === m} onChange={() => setChoice(m)} /> {DELIVERY_METHOD_LABELS[m]}</label>
        ))}
      </fieldset>
      : <p>受け渡し方法：{DELIVERY_METHOD_LABELS[t.requested_methods[0]]}</p>}
    {meetupBlocked && <p className="form-error" role="alert">この出品には大学が設定されていないため、手渡しでは承認できません。{t.requested_methods.length > 1 ? "ほかの受け渡し方法を選んで承認するか、" : ""}拒否してください。</p>}
    <div className="request-actions">
      <button className="market-signup" disabled={busy || !choice || meetupBlocked} onClick={() => choice && act({ action: "approve", selected_method: choice })}>
        {busy ? "処理中…" : choice ? `${DELIVERY_METHOD_LABELS[choice]}で承認する` : "方法を選んで承認"}
      </button>
      <button className="market-login" disabled={busy} onClick={() => act({ action: "reject" }, "この購入依頼を拒否しますか？")}>拒否する</button>
    </div>
  </NowPanel>;
  return <NowPanel tone="wait" title="出品者の承認を待っています">
    <p>まだ購入は確定していません。</p>
    {cancelButton}
  </NowPanel>;
}

/** 受取確認ボタン。notBefore（待ち合わせの開始時刻）があれば、その時刻になると自動で押せるようになる */
function ReceiveButton({ trade, busy, run, notBefore = null }: { trade: Trade; busy: boolean; run: NowProps["run"]; notBefore?: string | null }) {
  const start = notBefore ? Date.parse(notBefore) : 0;
  const [started, setStarted] = useState(() => Date.now() >= start);
  useEffect(() => {
    const wait = start - Date.now();
    if (wait <= 0) { setStarted(true); return; }
    setStarted(false);
    const timer = setTimeout(() => setStarted(true), Math.min(wait + 500, 2 ** 31 - 1));
    return () => clearTimeout(timer);
  }, [start]);
  const t = notBefore ? jst(notBefore) : null;
  return (
    <>
    <div className="request-actions">
      <button className="market-signup" disabled={busy || !started}
        onClick={() => run(() => completeTrade(trade.id), "tradeUpdate", "商品を受け取りましたか？受取を確認すると取引が完了し、元に戻せません。")}>
        {busy ? "処理中…" : "受取を確認して取引完了"}
      </button>
    </div>
    {!started && t && <p className="field-help">待ち合わせの時刻（{t.dateLabel} {t.time}）以降に押せます。</p>}
    </>
  );
}

function AgreedMeetup({ trade }: { trade: Trade }) {
  const points = useMeetupPoints(trade);
  const agreed = trade.meetup?.buyer ?? null;
  if (!agreed) return null;
  return (
    <dl className="meetup-agreed">
      <div><dt>待ち合わせ（合意済み）</dt><dd>{choiceText(points.state === "ready" ? points.data : null, agreed)}</dd></div>
    </dl>
  );
}

function ShippingInfo({ trade }: { trade: Trade }) {
  if (!trade.mock_tracking_number && !trade.shipping_status) return null;
  return (
    <dl className="meetup-agreed">
      {trade.shipping_status && <div><dt>配送状況</dt><dd>{SHIPPING_STATUS_LABELS[trade.shipping_status]}</dd></div>}
      {trade.mock_tracking_number && <div><dt>模擬追跡番号</dt><dd className="mono">{trade.mock_tracking_number}</dd></div>}
    </dl>
  );
}

// ---- スキル ----

const SKILL_ACTION_LABELS: Record<SkillRequestAction, string> = { accepted: "承諾する", declined: "辞退する", completed: "完了にする", cancelled: "依頼を取り消す" };

function skillActions(role: TradeRole, s: SkillRequest["status"]): SkillRequestAction[] {
  if (role === "seller") return s === "requested" ? ["accepted", "declined"] : s === "accepted" ? ["completed"] : [];
  return s === "requested" || s === "accepted" ? ["cancelled"] : [];
}

function skillNow(r: SkillRequest, role: TradeRole): { tone: "action" | "wait" | "done" | "stop"; title: string; text: string } {
  const buyer = role === "buyer";
  switch (r.status) {
    case "requested": return buyer
      ? { tone: "wait", title: "出品者の返答を待っています", text: "必要なら依頼を取り消せます。" }
      : { tone: "action", title: "スキル依頼が届いています：承諾するか辞退してください", text: "依頼内容を確認してください。" };
    case "accepted": return buyer
      ? { tone: "wait", title: "出品者が依頼を承諾しました", text: "DMで日程などを相談し、スキルの提供を受けてください。提供が終わると出品者が完了にします。" }
      : { tone: "action", title: "スキルを提供してください", text: "DMで日程などを相談し、提供が終わったら「完了にする」を押してください。" };
    case "completed": return { tone: "done", title: "取引完了", text: "対応は不要です。" };
    case "declined": return { tone: "stop", title: buyer ? "出品者がこの依頼を辞退しました" : "この依頼を辞退しました", text: "対応は不要です。" };
    case "cancelled": return { tone: "stop", title: buyer ? "この依頼を取り消しました" : "依頼者がこの依頼を取り消しました", text: "対応は不要です。" };
  }
}

export function SkillTradePage({ id, uid, notes, onBack, onOpenSkill }: {
  id: number; uid: string | null; notes: Notifications; onBack: (role: TradeRole | null) => void; onOpenSkill: (id: number) => void;
}) {
  const [load, setLoad] = useState<Load<SkillRequest>>({ state: "loading" });
  const [key, setKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fetched, setFetched] = useState(0);
  const arrivals = notes.arrivals;

  useEffect(() => {
    const c = new AbortController();
    setLoad((s) => (s.state === "ready" ? s : { state: "loading" }));
    getSkillRequest(id, c.signal)
      .then((data) => { setLoad({ state: "ready", data }); setFetched((n) => n + 1); })
      .catch((e) => { if (!isAbortError(e)) setLoad({ state: "error", message: apiErrorMessage(e, "trade") }); });
    return () => c.abort();
  }, [id, key, arrivals]);
  useMarkRead(notes, "skill", id, fetched);

  if (load.state === "loading") return <Shell title="スキル依頼の詳細" onBack={() => onBack(null)}><div className="list-status" role="status">依頼を読み込んでいます…</div></Shell>;
  if (load.state === "error") return <Shell title="スキル依頼の詳細" onBack={() => onBack(null)}><div className="list-status error" role="alert"><strong>依頼を表示できませんでした</strong><span>{load.message}</span><button className="header-link" onClick={() => setKey((k) => k + 1)}>再読み込み</button></div></Shell>;
  const r = load.data;
  // スキル依頼の応答には viewer_role がないため、依頼者 UID と比べる
  const role: TradeRole = r.requester_uid === uid ? "buyer" : "seller";
  const now = skillNow(r, role);
  const actions = skillActions(role, r.status);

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
          <span className="history-meta">{role === "buyer" ? "あなたが依頼したスキル" : "あなたへのスキル依頼"}</span>
        </span>
        <span className={"request-status trade-badge-lg " + r.status}>{REQUEST_STATUS_LABELS[r.status] ?? r.status}</span>
      </div>
      <NowPanel tone={now.tone} title={now.title}>
        <p>{now.text}</p>
        {actions.length > 0 && <div className="request-actions">
          {actions.map((a) => (
            <button key={a} className={a === "accepted" || a === "completed" ? "market-signup" : a === "cancelled" ? "text-danger" : "market-login"} onClick={() => act(a)} disabled={busy}>{busy ? "処理中…" : SKILL_ACTION_LABELS[a]}</button>
          ))}
        </div>}
      </NowPanel>
      {error && <p className="form-error" role="alert">{error}</p>}
      <TradeMessages kind="skill" id={r.id} emphasize={r.status === "accepted"} refreshKey={arrivals} />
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
