import { useCallback, useEffect, useRef, useState } from "react";
import { HISTORY_PAGE_SIZE, listMyProducts, listMyPurchases, listMySkills, type MySkillItem, type PurchaseHistoryItem } from "../../api/account";
import { apiErrorMessage, isAbortError, type ApiContext } from "../../api/client";
import type { Product } from "../../api/marketplace";
import { SKILL_PRICE_KIND, SKILL_STATUS_LABELS, skillPrice, yen } from "../marketplace/display";
import SkillPhoto from "../skills/SkillPhoto";

// ---- ページ分割の読み込み（limit・offset。返った件数が limit 未満なら末尾） ----
type Paged<T> = { items: T[]; loading: boolean; error: string | null; done: boolean };

function usePaged<T>(fetchPage: (offset: number, signal: AbortSignal) => Promise<T[]>, context: ApiContext, reloadKey: number) {
  const [state, setState] = useState<Paged<T>>({ items: [], loading: true, error: null, done: false });
  const controller = useRef<AbortController | null>(null);

  const load = useCallback((offset: number) => {
    controller.current?.abort();
    const c = new AbortController();
    controller.current = c;
    setState((s) => ({ ...s, items: offset === 0 ? [] : s.items, loading: true, error: null }));
    fetchPage(offset, c.signal)
      .then((page) => setState((s) => ({ items: offset === 0 ? page : [...s.items, ...page], loading: false, error: null, done: page.length < HISTORY_PAGE_SIZE })))
      .catch((e) => { if (!isAbortError(e)) setState((s) => ({ ...s, loading: false, error: apiErrorMessage(e, context) })); });
  }, [fetchPage, context]);

  // 先頭ページから読み直す（出品・編集・購入のあとも先頭から）
  useEffect(() => {
    load(0);
    return () => controller.current?.abort();
  }, [load, reloadKey]);

  return { ...state, loadMore: () => load(state.items.length), retry: () => load(state.items.length) };
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString("ja-JP", { year: "numeric", month: "2-digit", day: "2-digit" });
}

function Thumb({ url }: { url: string | null }) {
  const [broken, setBroken] = useState(false);
  return (
    <span className="history-thumb">
      {url && !broken ? <img src={url} alt="" loading="lazy" onError={() => setBroken(true)} /> : <span className="photo-empty">写真なし</span>}
    </span>
  );
}

function ListFooter({ loading, error, done, empty, count, onMore, onRetry, what }: {
  loading: boolean; error: string | null; done: boolean; empty: boolean; count: number; onMore: () => void; onRetry: () => void; what: string;
}) {
  if (error) return <div className="list-status error" role="alert"><strong>{what}を読み込めませんでした</strong><span>{error}</span><button className="header-link" onClick={onRetry}>再読み込み</button></div>;
  if (loading) return <div className="list-status" role="status">{what}を読み込んでいます…</div>;
  if (empty) return null;
  if (!done) return <button className="history-more" onClick={onMore}>もっと見る</button>;
  return <p className="catalog-note">{count}件をすべて表示しました。</p>;
}

// ---- 出品した商品（モノ・スキルの切り替え） ----
export type MineTab = "goods" | "skills";

export function MyListingsPage({ tab, onTab, reloadKey, signedIn, onOpen, onEdit, onWithdraw, onSell, onOpenSkill, onEditSkill, onSellSkill, onWithdrawSkill }: {
  tab: MineTab; onTab: (tab: MineTab) => void; reloadKey: number; signedIn: boolean;
  onOpen: (product: Product) => void; onEdit: (product: Product) => void; onWithdraw: (product: Product) => void; onSell: () => void;
  onOpenSkill: (id: number) => void; onEditSkill: (id: number) => void; onSellSkill: () => void; onWithdrawSkill: (id: number, title: string) => void;
}) {
  return (
    <section aria-labelledby="my-products-title">
      <div className="catalog-heading"><h1 id="my-products-title">出品した商品</h1></div>
      <div className="section-tabs history-tabs" role="tablist" aria-label="モノとスキル">
        <button role="tab" id="mine-tab-goods" aria-selected={tab === "goods"} aria-controls="mine-panel" className={tab === "goods" ? "selected" : ""} onClick={() => onTab("goods")}>モノ</button>
        <button role="tab" id="mine-tab-skills" aria-selected={tab === "skills"} aria-controls="mine-panel" className={tab === "skills" ? "selected" : ""} onClick={() => onTab("skills")}>スキル</button>
      </div>
      <div id="mine-panel" role="tabpanel" aria-labelledby={tab === "goods" ? "mine-tab-goods" : "mine-tab-skills"}>
        {tab === "goods"
          ? <MyGoodsList reloadKey={reloadKey} onOpen={onOpen} onEdit={onEdit} onWithdraw={onWithdraw} onSell={onSell} />
          : <MySkillsList reloadKey={reloadKey} signedIn={signedIn} onOpen={onOpenSkill} onEdit={onEditSkill} onSell={onSellSkill} onWithdraw={onWithdrawSkill} />}
      </div>
    </section>
  );
}

function MyGoodsList({ reloadKey, onOpen, onEdit, onWithdraw, onSell }: {
  reloadKey: number; onOpen: (product: Product) => void; onEdit: (product: Product) => void; onWithdraw: (product: Product) => void; onSell: () => void;
}) {
  const page = usePaged(listMyProducts, "myProducts", reloadKey);
  return <>
    {!page.loading && !page.error && page.items.length === 0 && <div className="empty-state">出品した商品はまだありません。<button className="inline-link" onClick={onSell}>出品する</button></div>}
    {page.items.length > 0 && <ul className="history-list">
      {page.items.map((p) => (
        <li key={p.id} className="history-row">
          <button className="history-open" onClick={() => onOpen(p)}>
            <Thumb url={p.image_url} />
            <span className="history-info">
              <strong className="history-title">{p.title}</strong>
              <span className="history-price">¥{yen(p.price_yen)}</span>
              <span className="history-meta">
                <span className={"history-status" + (p.status === "sold" ? " sold" : "")}>{p.status === "sold" ? "売り切れ" : "販売中"}</span>
                <span>出品日 {formatDate(p.created_at)}</span>
              </span>
            </span>
          </button>
          {p.status === "available"
            ? <span className="history-action-group">
                <button className="history-action" onClick={() => onEdit(p)} aria-label={p.title + "を編集する"}>編集する</button>
                <button className="history-action history-action-danger" onClick={() => onWithdraw(p)} aria-label={p.title + "を取り下げる"}>取り下げる</button>
              </span>
            : <span className="history-action-note">売り切れのため編集できません</span>}
        </li>
      ))}
    </ul>}
    <ListFooter {...page} empty={page.items.length === 0} count={page.items.length} onMore={page.loadMore} onRetry={page.retry} what="出品した商品" />
  </>;
}

function MySkillsList({ reloadKey, signedIn, onOpen, onEdit, onSell, onWithdraw }: {
  reloadKey: number; signedIn: boolean; onOpen: (id: number) => void; onEdit: (id: number) => void; onSell: () => void; onWithdraw: (id: number, title: string) => void;
}) {
  const page = usePaged(listMySkills, "mySkills", reloadKey);
  return <>
    {!page.loading && !page.error && page.items.length === 0 && <div className="empty-state">出品したスキルはまだありません。<button className="inline-link" onClick={onSell}>スキルを出品する</button></div>}
    {page.items.length > 0 && <ul className="history-list">
      {page.items.map((s: MySkillItem) => {
        const kind = SKILL_PRICE_KIND[s.price_type];
        const reasonId = "skill-edit-reason-" + s.id;
        return (
          <li key={s.id} className="history-row">
            <button className="history-open" onClick={() => onOpen(s.id)}>
              <SkillPhoto imagePath={s.image_path} signedIn={signedIn} className="history-thumb" />
              <span className="history-info">
                <strong className="history-title">{s.title}</strong>
                <span className="history-price">{skillPrice(s)}{kind && <span className="price-kind">{kind}</span>}</span>
                <span className="history-meta">
                  {/* 状態は API の status の値だけを表示する */}
                  <span className="history-status">{SKILL_STATUS_LABELS[s.status] ?? s.status}</span>
                  {s.has_active_requests && <span className="history-status pending">進行中の依頼あり</span>}
                  <span>出品日 {formatDate(s.created_at)}</span>
                </span>
              </span>
            </button>
            <span className="history-action-group">
              {s.has_active_requests
                ? <>
                    <button className="history-action" disabled aria-describedby={reasonId}>編集する</button>
                    <button className="history-action history-action-danger" disabled aria-describedby={reasonId}>取り下げる</button>
                    <span className="history-action-note" id={reasonId}>進行中の依頼があるため編集・取り下げできません</span>
                  </>
                : <>
                    <button className="history-action" onClick={() => onEdit(s.id)} aria-label={s.title + "を編集する"}>編集する</button>
                    <button className="history-action history-action-danger" onClick={() => onWithdraw(s.id, s.title)} aria-label={s.title + "を取り下げる"}>取り下げる</button>
                  </>}
            </span>
          </li>
        );
      })}
    </ul>}
    <ListFooter {...page} empty={page.items.length === 0} count={page.items.length} onMore={page.loadMore} onRetry={page.retry} what="出品したスキル" />
  </>;
}

// ---- 購入した商品 ----
export function MyPurchasesPage({ reloadKey, onOpenProduct }: { reloadKey: number; onOpenProduct: (productId: number) => void }) {
  const page = usePaged(listMyPurchases, "purchases", reloadKey);
  return (
    <section aria-labelledby="my-purchases-title">
      <div className="catalog-heading"><h1 id="my-purchases-title">購入した商品</h1></div>
      {!page.loading && !page.error && page.items.length === 0 && <div className="empty-state">購入した商品はまだありません。</div>}
      {page.items.length > 0 && <ul className="history-list">
        {page.items.map((item: PurchaseHistoryItem) => (
          <li key={item.id} className="history-row">
            <button className="history-open" onClick={() => onOpenProduct(item.product_id)}>
              <Thumb url={item.product.image_url} />
              <span className="history-info">
                <strong className="history-title">{item.product.title}</strong>
                {/* 価格・日時は購入記録の値（購入時点） */}
                <span className="history-price">¥{yen(item.price_yen)}</span>
                <span className="history-meta">
                  {item.status === "purchased" && <span className="history-status">購入済み</span>}
                  <span>購入日 {formatDate(item.purchased_at)}</span>
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>}
      <ListFooter {...page} empty={page.items.length === 0} count={page.items.length} onMore={page.loadMore} onRetry={page.retry} what="購入した商品" />
      {page.items.length > 0 && <p className="catalog-note">購入は模擬購入です。決済・配送は発生しません。</p>}
    </section>
  );
}

// ---- マイページ（仕様が確定するまで、メールアドレスと各ページへのリンクだけ） ----
export function MyPage({ email, onMine, onPurchases }: { email: string | null; onMine: () => void; onPurchases: () => void }) {
  return (
    <section className="my-page" aria-labelledby="my-page-title">
      <div className="catalog-heading"><h1 id="my-page-title">マイページ</h1></div>
      <dl className="my-page-facts"><div><dt>メールアドレス</dt><dd>{email ?? "—"}</dd></div></dl>
      <ul className="my-page-links">
        <li><button onClick={onMine}>出品した商品</button></li>
        <li><button onClick={onPurchases}>購入した商品</button></li>
      </ul>
    </section>
  );
}
