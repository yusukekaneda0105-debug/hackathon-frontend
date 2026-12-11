import { useCallback, useEffect, useState } from "react";
import { ApiError, apiErrorMessage, isAbortError } from "../../api/client";
import { getProduct, getSimilarProducts, purchaseProduct, type Product, type Purchase, type SimilarProducts } from "../../api/marketplace";
import type { AuthStatus } from "../../hooks/useAuthUser";
import { CONDITION_LABELS, yen } from "./display";
import type { FavoriteControl } from "./ProductCard";

type Props = {
  initial: Product;
  authStatus: AuthStatus;
  currentUid: string | null;
  onClose: () => void;
  onRequireLogin: () => void;
  onOpenProduct: (product: Product) => void;
  /** 購入成功・売り切れ判明など、一覧を更新すべきとき */
  onProductChanged: () => void;
  /** ログイン中でお気に入り API が使えるときだけ渡す */
  favorite?: FavoriteControl;
  /** 自分の出品を編集する画面へ */
  onEdit?: (product: Product) => void;
  /** 自分の出品を取り下げる */
  onWithdraw?: (product: Product) => void;
};

type Load<T> = { state: "loading" } | { state: "ready"; data: T } | { state: "error"; message: string };
type PurchaseStep =
  | { step: "idle" }
  | { step: "confirm" }
  | { step: "sending" }
  | { step: "done"; purchase: Purchase }
  | { step: "error"; message: string };

/** API の method ごとの説明（API_CONTRACT.md の定義に沿う） */
const METHOD_EXPLANATIONS: Record<SimilarProducts["method"], string> = {
  cluster: "教師なし学習（K-means）で、この商品と同じグループに分類された販売中の商品を、特徴が近い順に表示しています。",
  category_fallback: "同じグループに候補がなかったため、同じカテゴリの販売中の商品を価格が近い順に表示しています（グループ分けは使っていません）。",
  none: "",
};

/** API が返した商品情報だけを使って、表示中の商品との共通点・違いを並べる */
function comparison(target: Product, item: Product): string[] {
  const notes: string[] = [];
  notes.push(item.category === target.category ? "同じカテゴリ" : `カテゴリ：${item.category}`);
  const diff = Math.abs(item.price_yen - target.price_yen);
  notes.push(diff === 0 ? "同じ価格" : `価格差 ¥${yen(diff)}`);
  notes.push(item.condition === target.condition ? `状態も${CONDITION_LABELS[item.condition]}` : `状態：${CONDITION_LABELS[item.condition]}`);
  if (item.brand && target.brand && item.brand.toLowerCase() === target.brand.toLowerCase()) notes.push("同じブランド");
  return notes;
}

export default function ProductDetailModal({ initial, authStatus, currentUid, onClose, onRequireLogin, onOpenProduct, onProductChanged, favorite, onEdit, onWithdraw }: Props) {
  const [product, setProduct] = useState<Product>(initial);
  const [detail, setDetail] = useState<Load<Product>>({ state: "loading" });
  const [similar, setSimilar] = useState<Load<SimilarProducts>>({ state: "loading" });
  const [similarKey, setSimilarKey] = useState(0);
  const [purchase, setPurchase] = useState<PurchaseStep>({ step: "idle" });

  const loadDetail = useCallback((id: number, signal?: AbortSignal) => {
    setDetail({ state: "loading" });
    getProduct(id, signal)
      .then((data) => { setProduct(data); setDetail({ state: "ready", data }); })
      .catch((error) => { if (!isAbortError(error)) setDetail({ state: "error", message: apiErrorMessage(error, "detail") }); });
  }, []);

  // 商品が切り替わったら、最新の詳細を API から取り直す
  useEffect(() => {
    const controller = new AbortController();
    setProduct(initial);
    setPurchase({ step: "idle" });
    loadDetail(initial.id, controller.signal);
    return () => controller.abort();
  }, [initial, loadDetail]);

  // 類似商品（商品の切り替え時と「再試行」時）
  useEffect(() => {
    const controller = new AbortController();
    setSimilar({ state: "loading" });
    getSimilarProducts(initial.id, controller.signal)
      .then((data) => setSimilar({ state: "ready", data }))
      .catch((error) => { if (!isAbortError(error)) setSimilar({ state: "error", message: apiErrorMessage(error, "similar") }); });
    return () => controller.abort();
  }, [initial, similarKey]);

  const isSold = product.status === "sold";
  const isOwn = currentUid !== null && product.seller_uid === currentUid;
  const busy = purchase.step === "sending";

  async function confirmPurchase() {
    setPurchase({ step: "sending" });
    try {
      const result = await purchaseProduct(product.id);
      // 201 が返ったときだけ完了として扱う
      setPurchase({ step: "done", purchase: result });
      setProduct((current) => ({ ...current, status: "sold" }));
      onProductChanged();
    } catch (error) {
      setPurchase({ step: "error", message: apiErrorMessage(error, "purchase") });
      if (error instanceof ApiError && error.status === 409) {
        setProduct((current) => ({ ...current, status: "sold" }));
        onProductChanged();
      } else if (error instanceof ApiError && (error.kind === "timeout" || error.kind === "network")) {
        // 完了したか分からないので、最新の状態を取り直す（成功とは表示しない）
        loadDetail(product.id);
        onProductChanged();
      }
    }
  }

  function renderPurchaseArea() {
    if (purchase.step === "done") {
      return (
        <div className="purchase-done" role="status">
          <strong>購入が完了しました</strong>
          <span>¥{yen(purchase.purchase.price_yen)} ・ 購入番号 #{purchase.purchase.id}</span>
          <small>模擬購入です。実際の決済は行われていません。</small>
          <button className="modal-primary" onClick={onClose}>閉じる</button>
        </div>
      );
    }
    const purchaseError = purchase.step === "error" ? <p className="auth-error" role="alert">{purchase.message}</p> : null;
    if (detail.state === "error") {
      return <>{purchaseError}<button className="modal-primary" disabled>購入できません</button></>;
    }
    if (isSold) return <>{purchaseError}<button className="modal-primary" disabled>SOLD（売り切れ）</button></>;
    if (authStatus === "unconfigured") return <button className="modal-primary" disabled>ログイン設定が未完了です</button>;
    if (authStatus !== "signedIn") {
      return <>
        <button className="modal-primary" onClick={onRequireLogin} disabled={authStatus === "loading"}>ログインして購入する</button>
        <small className="modal-caption">購入にはログインが必要です。</small>
      </>;
    }
    if (isOwn) return <>
      <button className="modal-primary" disabled>あなたの出品です</button>
      {onEdit && <button className="modal-secondary own-edit" onClick={() => onEdit(product)}>この商品を編集する</button>}
      {onWithdraw && <button className="modal-secondary modal-danger own-withdraw" onClick={() => onWithdraw(product)}>取り下げる</button>}
    </>;
    if (purchase.step === "confirm" || purchase.step === "sending" || purchase.step === "error") {
      return (
        <div className="purchase-confirm">
          <p>¥{yen(product.price_yen)} で購入しますか？<small>模擬購入のため、決済は発生しません。</small></p>
          {purchaseError}
          <div className="purchase-buttons">
            <button className="modal-secondary" onClick={() => setPurchase({ step: "idle" })} disabled={busy}>やめる</button>
            <button className="modal-primary" onClick={confirmPurchase} disabled={busy || detail.state === "loading"}>{busy ? "購入処理中…" : "購入を確定する"}</button>
          </div>
        </div>
      );
    }
    return <button className="modal-primary" onClick={() => setPurchase({ step: "confirm" })} disabled={detail.state === "loading"}>
      {detail.state === "loading" ? "最新の状態を確認中…" : "購入手続きへ"}
    </button>;
  }

  return (
    <div className="modal-backdrop" onClick={() => !busy && onClose()} role="presentation">
      <section className="product-modal" role="dialog" aria-modal="true" aria-labelledby="modal-title" onClick={(event) => event.stopPropagation()}>
        <button className="modal-close" aria-label="閉じる" onClick={onClose} disabled={busy}>×</button>
        <div className="modal-art">
          {product.image_url ? <img src={product.image_url} alt="" /> : <span className="photo-empty">写真なし</span>}
          {isSold && <b className="sold-badge">SOLD</b>}
        </div>
        <div className="modal-content">
          <span className="product-category">{product.category} · {CONDITION_LABELS[product.condition]}{product.brand ? " · " + product.brand : ""}</span>
          <h2 id="modal-title">{product.title}</h2>
          <div className="modal-price-row">
            <strong className="modal-price">¥{yen(product.price_yen)}</strong>
            {favorite && <button className={"favorite-inline" + (favorite.on ? " on" : "")} onClick={favorite.toggle} disabled={favorite.busy} aria-pressed={favorite.on}>
              <span aria-hidden="true">{favorite.on ? "♥" : "♡"}</span> {favorite.on ? "お気に入り済み" : "お気に入り"}
            </button>}
          </div>
          <p>{product.description}</p>
          {detail.state === "loading" && <small className="inline-status"><span className="auth-spinner" aria-hidden="true" />最新の情報を確認中…</small>}
          {detail.state === "error" && <p className="auth-error" role="alert">{detail.message}</p>}
          <div className="seller-line"><span className="seller-avatar">{isOwn ? "あ" : "学"}</span><span>{isOwn ? "あなたの出品" : "出品者"}<small>出品日 {new Date(product.created_at).toLocaleDateString("ja-JP")}</small></span></div>
          {renderPurchaseArea()}
        </div>

        <div className="similar-section" aria-live="polite">
          <div className="similar-head">
            <h3>似ている商品</h3>
            {similar.state === "ready" && similar.data.method === "cluster" && <span className="ml-badge">教師なし学習</span>}
            {similar.state === "ready" && similar.data.method === "category_fallback" && <span className="ml-badge muted">カテゴリと価格で代替表示</span>}
          </div>
          {similar.state === "loading" && <p className="similar-status"><span className="auth-spinner" aria-hidden="true" />似ている商品を探しています…</p>}
          {similar.state === "error" && <div className="similar-status error">
            <span>似ている商品を取得できませんでした。{similar.message}</span>
            <button className="header-link" onClick={() => setSimilarKey((key) => key + 1)}>再試行</button>
          </div>}
          {similar.state === "ready" && similar.data.items.length === 0 && <p className="similar-status">似ている販売中の商品は、いまのところ見つかりませんでした。</p>}
          {similar.state === "ready" && similar.data.items.length > 0 && <>
            <p className="similar-method">{METHOD_EXPLANATIONS[similar.data.method]}</p>
            <div className="similar-list">
              {similar.data.items.map((item) => {
                return (
                  <button key={item.id} className="similar-card" onClick={() => onOpenProduct(item)} disabled={busy}>
                    {item.image_url
                      ? <img className="similar-art" src={item.image_url} alt="" loading="lazy" />
                      : <span className="similar-art photo-empty">写真なし</span>}
                    <span className="similar-info">
                      <strong>{item.title}</strong>
                      <small>¥{yen(item.price_yen)}</small>
                      <span className="reason-chips" aria-label="この商品との比較">
                        {comparison(product, item).map((note) => <span key={note} className="reason-chip">{note}</span>)}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
            <small className="ml-footnote">
              {similar.data.method === "cluster" && similar.data.model_version ? `グループ分けのモデル（${similar.data.model_version}）は、手作業で作成した少数の架空の参考データで学習したものです。` : ""}
              タグは、表示中の商品とのカテゴリ・価格・状態の比較です。
            </small>
          </>}
        </div>
      </section>
    </div>
  );
}
