// 取引中：「依頼した／依頼された」→「モノ／スキル」→「取引中／完了」の順に切り替えて一覧を表示する。
// 一覧は API（active_only / completed_only）を個別にページ分割して読み込み、状態はサーバーの値だけを表示する。
// 承認・拒否などの操作は、取引を開いた詳細画面で行う（開いたときに通知を既読にする）。
import { useCallback, useState } from "react";
import type { SkillRequest } from "../../api/skills";
import { listSkillRequests, listTrades, TRADE_PAGE_SIZE, type Trade, type TradeFilter, type TradeRole } from "../../api/trades";
import type { Notifications } from "../../hooks/useNotifications";
import { ListFooter, Thumb } from "../account/AccountPages";
import { formatDate, usePaged } from "../account/paging";
import { CountBadge } from "../marketplace/MenuButton";
import { DELIVERY_METHOD_LABELS, needsMyAction, notificationText, REQUEST_STATUS_LABELS, skillPrice, tradeStatusLabel, yen } from "../marketplace/display";
import { SIMULATION_NOTE } from "./TradeDetail";

export type TradeSide = "sent" | "received";
export type TradeKind = "goods" | "skills";

type Props = {
  side: TradeSide;
  kind: TradeKind;
  onNavigate: (side: TradeSide, kind: TradeKind) => void;
  reloadKey: number;
  notes: Notifications;
  onOpenTrade: (kind: TradeKind, id: number) => void;
};

const SIDE_LABELS: Record<TradeSide, string> = { sent: "依頼した", received: "依頼された" };
const KIND_LABELS: Record<TradeKind, string> = { goods: "モノ", skills: "スキル" };

export default function TradesPage({ side, kind, onNavigate, reloadKey, notes, onOpenTrade }: Props) {
  const [filter, setFilter] = useState<TradeFilter>("active");
  const role: TradeRole = side === "sent" ? "buyer" : "seller";
  const title = `${SIDE_LABELS[side]}${KIND_LABELS[kind]}`;
  // 操作のあと・新しい通知が届いたときに一覧を読み直す
  const listKey = `${reloadKey}-${notes.arrivals}`;

  return (
    <section className="trades-page" aria-labelledby="trades-title">
      <div className="catalog-heading"><h1 id="trades-title">取引中</h1></div>
      <p className="sim-banner">{SIMULATION_NOTE}</p>

      {notes.error && <p className="trade-muted" role="status">お知らせを取得できませんでした。時間をおいて自動で再取得します。</p>}
      {notes.unread.length > 0 && (
        <section className="notice-panel" aria-labelledby="notice-title">
          <h2 id="notice-title">新しいお知らせ <CountBadge count={notes.count} /></h2>
          <ul>
            {notes.unread.slice(0, 8).map((n) => (
              <li key={n.id}>
                <button onClick={() => onOpenTrade(n.kind === "product" ? "goods" : "skills", n.request_id)}>
                  <span className="notice-dot" aria-hidden="true" />
                  <span className="notice-text"><strong>{notificationText(n.kind, n.event)}</strong>
                    <small>{n.listing_title ?? `${n.kind === "product" ? "モノ" : "スキル"}の取引 #${n.request_id}`}・{formatDate(n.created_at)}</small></span>
                  <span className="notice-open">開く ›</span>
                </button>
              </li>
            ))}
          </ul>
          {notes.unread.length > 8 && <small className="trade-muted">ほか {notes.unread.length - 8}件。各取引を開くと既読になります。</small>}
        </section>
      )}

      <div className="trade-tabs" role="tablist" aria-label="依頼の向き">
        {(["sent", "received"] as TradeSide[]).map((s) => (
          <button key={s} role="tab" aria-selected={side === s} className={side === s ? "selected" : ""} onClick={() => onNavigate(s, kind)}>{SIDE_LABELS[s]}</button>
        ))}
      </div>
      <div className="trade-subbar">
        <div className="section-tabs" role="tablist" aria-label="モノとスキル">
          {(["goods", "skills"] as TradeKind[]).map((k) => (
            <button key={k} role="tab" aria-selected={kind === k} className={kind === k ? "selected" : ""} onClick={() => onNavigate(side, k)}>{KIND_LABELS[k]}</button>
          ))}
        </div>
        <div className="filter-toggle" role="group" aria-label="表示する取引">
          <button aria-pressed={filter === "active"} onClick={() => setFilter("active")}>取引中</button>
          <button aria-pressed={filter === "completed"} onClick={() => setFilter("completed")}>完了した取引</button>
        </div>
      </div>

      <section className="trade-panel" aria-labelledby="trade-panel-title">
        <h2 id="trade-panel-title">{title}<small>{filter === "active" ? "取引中" : "完了した取引"}</small></h2>
        {kind === "goods"
          ? <GoodsList key={`${role}-${filter}`} role={role} filter={filter} reloadKey={listKey} notes={notes} onOpen={(id) => onOpenTrade("goods", id)} />
          : <SkillsList key={`${role}-${filter}`} role={role} filter={filter} reloadKey={listKey} notes={notes} onOpen={(id) => onOpenTrade("skills", id)} />}
      </section>
    </section>
  );
}

function emptyText(role: TradeRole, filter: TradeFilter, what: string) {
  if (filter === "completed") return `完了した${what}の取引はまだありません。`;
  return role === "buyer" ? `取引中の、あなたが依頼した${what}はありません。` : `取引中の、あなたが依頼された${what}はありません。`;
}

type ListProps = { role: TradeRole; filter: TradeFilter; reloadKey: string; notes: Notifications; onOpen: (id: number) => void };

function GoodsList({ role, filter, reloadKey, notes, onOpen }: ListProps) {
  const fetchPage = useCallback((offset: number, signal: AbortSignal) => listTrades(role, filter, offset, signal), [role, filter]);
  const page = usePaged<Trade>(fetchPage, "trades", reloadKey, TRADE_PAGE_SIZE);
  const empty = !page.loading && !page.error && page.items.length === 0;
  return <>
    {empty && <div className="empty-state">{emptyText(role, filter, "モノ")}</div>}
    {page.items.length > 0 && <ul className="trade-cards">
      {page.items.map((t) => {
        const unread = notes.isUnread("product", t.id);
        const mine = needsMyAction(t);
        return (
          <li key={t.id}>
            <button className={"trade-card" + (unread ? " unread" : "")} onClick={() => onOpen(t.id)}>
              <Thumb url={t.product.image_url} />
              <span className="trade-card-body">
                <span className="trade-card-head">
                  <strong className="history-title">{t.product.title}</strong>
                  {unread && <span className="new-chip">新着</span>}
                </span>
                <span className="history-meta">¥{yen(t.price_yen)}・依頼日 {formatDate(t.created_at)}{t.completed_at ? `・完了日 ${formatDate(t.completed_at)}` : ""}</span>
                <span className="history-meta">{t.selected_method ? `${role === "seller" ? "受け渡し" : "受け取り"}：${DELIVERY_METHOD_LABELS[t.selected_method]}` : `希望：${t.requested_methods.map((m) => DELIVERY_METHOD_LABELS[m]).join("・")}`}</span>
              </span>
              <span className="trade-card-side">
                <span className={"request-status " + (mine ? "trade-mine" : "trade-" + (t.fulfillment_status ?? t.status))}>{tradeStatusLabel(t, t.viewer_role)}</span>
                {mine && <span className="action-chip">あなたの操作が必要</span>}
                <span className="trade-card-open">開く ›</span>
              </span>
            </button>
          </li>
        );
      })}
    </ul>}
    <ListFooter loading={page.loading} error={page.error} done={page.done} empty={empty} count={page.items.length} onMore={page.loadMore} onRetry={page.retry} what="取引" />
  </>;
}

function SkillsList({ role, filter, reloadKey, notes, onOpen }: ListProps) {
  const fetchPage = useCallback((offset: number, signal: AbortSignal) => listSkillRequests(role, filter, offset, signal), [role, filter]);
  const page = usePaged<SkillRequest>(fetchPage, "requests", reloadKey, TRADE_PAGE_SIZE);
  const empty = !page.loading && !page.error && page.items.length === 0;
  return <>
    {empty && <div className="empty-state">{emptyText(role, filter, "スキル")}</div>}
    {page.items.length > 0 && <ul className="trade-cards">
      {page.items.map((r) => {
        const unread = notes.isUnread("skill", r.id);
        return (
          <li key={r.id}>
            <button className={"trade-card" + (unread ? " unread" : "")} onClick={() => onOpen(r.id)}>
              <span className="trade-card-body">
                <span className="trade-card-head">
                  <strong className="history-title">{r.skill?.title ?? `スキル #${r.skill_id}`}</strong>
                  {unread && <span className="new-chip">新着</span>}
                </span>
                {r.skill && <span className="history-meta">{skillPrice(r.skill)}・依頼日 {formatDate(r.created_at)}</span>}
                <span className="trade-card-message">{r.message}</span>
              </span>
              <span className="trade-card-side">
                <span className={"request-status " + r.status}>{REQUEST_STATUS_LABELS[r.status] ?? r.status}</span>
                <span className="trade-card-open">開く ›</span>
              </span>
            </button>
          </li>
        );
      })}
    </ul>}
    <ListFooter loading={page.loading} error={page.error} done={page.done} empty={empty} count={page.items.length} onMore={page.loadMore} onRetry={page.retry} what="依頼" />
  </>;
}
