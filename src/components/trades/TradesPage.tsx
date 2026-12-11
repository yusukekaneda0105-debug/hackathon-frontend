// 取引中：モノの購入依頼とスキル依頼を、自分の立場ごとに4つの欄で表示する。
// 各欄は API（active_only=true）を個別にページ分割して読み込む。状態はサーバーが返した値だけを表示する。
import { useCallback, useState } from "react";
import { apiErrorMessage } from "../../api/client";
import { updateSkillRequest, type SkillRequest, type SkillRequestAction } from "../../api/skills";
import {
  advanceMockShipping, listActiveSkillRequests, listActiveTrades, TRADE_PAGE_SIZE, updateTrade,
  type DeliveryMethod, type Trade, type TradeAction, type TradeRole,
} from "../../api/trades";
import { ListFooter, Thumb } from "../account/AccountPages";
import { formatDate, usePaged } from "../account/paging";
import { DELIVERY_METHOD_LABELS, REQUEST_STATUS_LABELS, SHIPPING_STATUS_LABELS, skillPrice, TRADE_STATUS_LABELS, yen } from "../marketplace/display";
import TradeDetail, { SIMULATION_NOTE } from "./TradeDetail";

type Props = {
  reloadKey: number;
  onOpenProduct: (id: number) => void;
  onOpenSkill: (id: number) => void;
  /** 承認などで商品の状態が変わったとき（一覧の SOLD 表示を更新する） */
  onProductChanged: () => void;
};

export default function TradesPage({ reloadKey, onOpenProduct, onOpenSkill, onProductChanged }: Props) {
  return (
    <section className="trades-page" aria-labelledby="trades-title">
      <div className="catalog-heading"><h1 id="trades-title">取引中</h1></div>
      <p className="sim-banner">{SIMULATION_NOTE}</p>
      <nav className="trades-jump" aria-label="欄へ移動">
        <a href="#trades" onClick={(e) => jump(e, "trade-buyer")}>依頼したモノ</a>
        <a href="#trades" onClick={(e) => jump(e, "trade-seller")}>依頼されたモノ</a>
        <a href="#trades" onClick={(e) => jump(e, "skill-seller")}>依頼されたスキル</a>
        <a href="#trades" onClick={(e) => jump(e, "skill-buyer")}>依頼したスキル</a>
      </nav>
      <TradeSection id="trade-buyer" title="依頼したモノ" role="buyer" reloadKey={reloadKey} onOpenProduct={onOpenProduct} onProductChanged={onProductChanged} />
      <TradeSection id="trade-seller" title="依頼されたモノ" role="seller" reloadKey={reloadKey} onOpenProduct={onOpenProduct} onProductChanged={onProductChanged} />
      <SkillSection id="skill-seller" title="依頼されたスキル" role="seller" reloadKey={reloadKey} onOpenSkill={onOpenSkill} />
      <SkillSection id="skill-buyer" title="依頼したスキル" role="buyer" reloadKey={reloadKey} onOpenSkill={onOpenSkill} />
    </section>
  );
}

/** ハッシュを変えずに欄へスクロールする（# は画面の切り替えに使っているため） */
function jump(e: React.MouseEvent, id: string) {
  e.preventDefault();
  document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
}

// ---- モノ ----

function TradeSection({ id, title, role, reloadKey, onOpenProduct, onProductChanged }: {
  id: string; title: string; role: TradeRole; reloadKey: number; onOpenProduct: (id: number) => void; onProductChanged: () => void;
}) {
  const fetchPage = useCallback((offset: number, signal: AbortSignal) => listActiveTrades(role, offset, signal), [role]);
  const page = usePaged<Trade>(fetchPage, "trades", reloadKey, TRADE_PAGE_SIZE);
  // 状態が変わった取引は一覧の読み直しで「取引中」から外れることがあるため、結果を残して伝える
  const [doneMessage, setDoneMessage] = useState<string | null>(null);
  const empty = !page.loading && !page.error && page.items.length === 0;

  function handleUpdated(prev: Trade, next: Trade) {
    page.update((items) => items.map((x) => x.id === next.id ? next : x));
    if (next.status === prev.status) return;
    const name = `「${next.product.title}」`;
    if (next.status === "cancelled") setDoneMessage(`${name}の購入依頼を取り消しました。`);
    else if (next.status === "rejected") setDoneMessage(`${name}の購入依頼を拒否しました。商品は販売中のままです。`);
    else if (next.status === "purchased") setDoneMessage(`${name}の購入依頼を${next.selected_method ? DELIVERY_METHOD_LABELS[next.selected_method] + "で" : ""}承認し、模擬購入が確定しました。` + (next.selected_method === "shipping" ? "" : "取引中の一覧からは外れます。"));
    onProductChanged();
  }

  return (
    <section className="trade-section" id={id} aria-labelledby={id + "-title"}>
      <h2 id={id + "-title"}>{title}</h2>
      {doneMessage && <p className="trade-done" role="status">{doneMessage}</p>}
      {empty && <div className="empty-state">{role === "buyer" ? "取引中の購入依頼はありません。" : "取引中の、あなたの商品への購入依頼はありません。"}</div>}
      {page.items.length > 0 && <ul className="history-list trade-list">
        {page.items.map((t) => <TradeRow key={t.id} trade={t} role={role} onOpenProduct={onOpenProduct}
          onUpdated={(next) => handleUpdated(t, next)} />)}
      </ul>}
      <ListFooter loading={page.loading} error={page.error} done={page.done} empty={empty} count={page.items.length} onMore={page.loadMore} onRetry={page.retry} what={title} />
    </section>
  );
}

function TradeRow({ trade, role, onOpenProduct, onUpdated }: { trade: Trade; role: TradeRole; onOpenProduct: (id: number) => void; onUpdated: (t: Trade) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  // 承認時に選ぶ方法（希望が1つならそれ）
  const [choice, setChoice] = useState<DeliveryMethod | null>(trade.requested_methods.length === 1 ? trade.requested_methods[0] : null);

  async function run(fn: () => Promise<Trade>, context: "tradeUpdate" | "shippingUpdate") {
    setBusy(true);
    setError(null);
    try {
      onUpdated(await fn());
    } catch (e) {
      setError(apiErrorMessage(e, context));
    } finally {
      setBusy(false);
    }
  }
  function act(body: TradeAction) {
    if (body.action === "reject" && !window.confirm("この購入依頼を拒否しますか？")) return;
    if (body.action === "cancel" && !window.confirm("この購入依頼を取り消しますか？")) return;
    run(() => updateTrade(trade.id, body), "tradeUpdate");
  }

  const pending = trade.status === "pending";
  const nextShipping = role === "seller" && trade.status === "purchased"
    ? trade.shipping_status === "mock_label_created" ? "mock_in_transit" as const
      : trade.shipping_status === "mock_in_transit" ? "mock_delivered" as const : null
    : null;
  const amount = trade.settlement ? trade.settlement.buyer_total_yen : null;
  const detailId = "trade-detail-" + role + "-" + trade.id;

  return (
    <li className="trade-row">
      <div className="history-row">
        <button className="history-open" onClick={() => onOpenProduct(trade.product_id)}>
          <Thumb url={trade.product.image_url} />
          <span className="history-info">
            <strong className="history-title">{trade.product.title}</strong>
            <span className="history-meta">
              ¥{yen(trade.price_yen)}{amount !== null && amount !== trade.price_yen ? `（模擬支払額 ¥${yen(amount)}）` : ""}
              ・依頼日 {formatDate(trade.created_at)}
            </span>
            <span className="history-meta">
              {trade.selected_method ? `受け取り：${DELIVERY_METHOD_LABELS[trade.selected_method]}` : `希望：${trade.requested_methods.map((m) => DELIVERY_METHOD_LABELS[m]).join("・")}`}
            </span>
          </span>
        </button>
        <span className="trade-badges">
          <span className={"request-status trade-" + trade.status}>{TRADE_STATUS_LABELS[trade.status] ?? trade.status}</span>
          {trade.shipping_status && <span className="request-status ship">{SHIPPING_STATUS_LABELS[trade.shipping_status] ?? trade.shipping_status}</span>}
        </span>
      </div>

      {role === "seller" && pending && (
        <div className="trade-approve">
          {trade.requested_methods.length > 1 && (
            <fieldset className="approve-methods" disabled={busy}>
              <legend>承認する受け取り方法を1つ選択</legend>
              {trade.requested_methods.map((m) => (
                <label key={m}><input type="radio" name={"choice-" + trade.id} checked={choice === m} onChange={() => setChoice(m)} /> {DELIVERY_METHOD_LABELS[m]}</label>
              ))}
            </fieldset>
          )}
          <div className="request-actions">
            <button className="market-signup" disabled={busy || !choice} onClick={() => choice && act({ action: "approve", selected_method: choice })}>
              {busy ? "処理中…" : choice ? `${DELIVERY_METHOD_LABELS[choice]}で承認する` : "方法を選んで承認"}
            </button>
            <button className="market-login" disabled={busy} onClick={() => act({ action: "reject" })}>拒否する</button>
          </div>
          <small className="trade-muted">承認すると模擬購入が確定し、商品は売り切れになります。{trade.requested_methods.includes("shipping") ? "通常配送で承認すると、模擬配送の手配（追跡番号の発行・送料の確定）を行います。" : ""}</small>
        </div>
      )}
      {role === "buyer" && pending && (
        <div className="request-actions">
          <button className="market-login" disabled={busy} onClick={() => act({ action: "cancel" })}>{busy ? "処理中…" : "依頼を取り消す"}</button>
        </div>
      )}
      {nextShipping && (
        <div className="request-actions">
          <button className="market-signup" disabled={busy} onClick={() => run(() => advanceMockShipping(trade.id, nextShipping), "shippingUpdate")}>
            {busy ? "処理中…" : nextShipping === "mock_in_transit" ? "模擬配送中にする" : "模擬配達完了にする"}
          </button>
        </div>
      )}
      {error && <p className="form-error" role="alert">{error}</p>}

      <button className="inline-link trade-toggle" aria-expanded={open} aria-controls={detailId} onClick={() => setOpen((o) => !o)}>
        {open ? "取引詳細を閉じる" : "取引詳細を見る"}
      </button>
      {open && <div id={detailId}><TradeDetail trade={trade} role={role} /></div>}
    </li>
  );
}

// ---- スキル ----

const SKILL_ACTION_LABELS: Record<SkillRequestAction, string> = {
  accepted: "承諾する",
  declined: "辞退する",
  completed: "完了にする",
  cancelled: "取り消す",
};

/** 画面に出す操作ボタン。実際に操作できるかはバックエンドが判定する。 */
function skillActionsFor(role: TradeRole, request: SkillRequest): SkillRequestAction[] {
  if (role === "seller") {
    if (request.status === "requested") return ["accepted", "declined"];
    if (request.status === "accepted") return ["completed"];
    return [];
  }
  if (request.status === "requested" || request.status === "accepted") return ["cancelled"];
  return [];
}

function SkillSection({ id, title, role, reloadKey, onOpenSkill }: { id: string; title: string; role: TradeRole; reloadKey: number; onOpenSkill: (id: number) => void }) {
  const fetchPage = useCallback((offset: number, signal: AbortSignal) => listActiveSkillRequests(role, offset, signal), [role]);
  const page = usePaged<SkillRequest>(fetchPage, "requests", reloadKey, TRADE_PAGE_SIZE);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [rowError, setRowError] = useState<{ id: number; message: string } | null>(null);
  const empty = !page.loading && !page.error && page.items.length === 0;

  async function act(request: SkillRequest, action: SkillRequestAction) {
    if ((action === "declined" || action === "cancelled") && !window.confirm(action === "declined" ? "この依頼を辞退しますか？" : "この依頼を取り消しますか？")) return;
    setBusyId(request.id);
    setRowError(null);
    try {
      const updated = await updateSkillRequest(request.id, action);
      // サーバーが返した状態だけを反映する
      page.update((items) => items.map((r) => r.id === request.id ? { ...r, ...updated } : r));
    } catch (err) {
      setRowError({ id: request.id, message: apiErrorMessage(err, "requestUpdate") });
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section className="trade-section" id={id} aria-labelledby={id + "-title"}>
      <h2 id={id + "-title"}>{title}</h2>
      {empty && <div className="empty-state">{role === "buyer" ? "取引中のスキル依頼はありません。" : "取引中の、あなたのスキルへの依頼はありません。"}</div>}
      {page.items.length > 0 && <ul className="request-list">
        {page.items.map((r) => (
          <li key={r.id} className="request-row">
            <div className="request-row-head">
              <button className="inline-link" onClick={() => onOpenSkill(r.skill?.id ?? r.skill_id)}>{r.skill?.title ?? `スキル #${r.skill_id}`}</button>
              <span className={"request-status " + r.status}>{REQUEST_STATUS_LABELS[r.status] ?? r.status}</span>
            </div>
            {r.skill && <small className="request-meta">{skillPrice(r.skill)}</small>}
            <p className="request-message">{r.message}</p>
            <small className="request-meta">送信日 {formatDate(r.created_at)}</small>
            {rowError?.id === r.id && <p className="form-error" role="alert">{rowError.message}</p>}
            {skillActionsFor(role, r).length > 0 && <div className="request-actions">
              {skillActionsFor(role, r).map((a) => (
                <button key={a} className={a === "accepted" || a === "completed" ? "market-signup" : "market-login"} onClick={() => act(r, a)} disabled={busyId === r.id}>
                  {busyId === r.id ? "処理中…" : SKILL_ACTION_LABELS[a]}
                </button>
              ))}
            </div>}
          </li>
        ))}
      </ul>}
      <ListFooter loading={page.loading} error={page.error} done={page.done} empty={empty} count={page.items.length} onMore={page.loadMore} onRetry={page.retry} what={title} />
    </section>
  );
}
