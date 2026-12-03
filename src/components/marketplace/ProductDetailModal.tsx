import { useEffect, useState } from "react";
import { ApiError, apiErrorMessage, isAbortError } from "../../api/client";
import { getProduct, getSimilarProducts, purchaseProduct, type Product, type Purchase, type SimilarProducts } from "../../api/marketplace";
import type { AuthStatus } from "../../hooks/useAuthUser";
import { CONDITION_LABELS, productArt, yen } from "./display";

type Props = {
  initial: Product;
  authStatus: AuthStatus;
  currentUid: string | null;
  onClose: () => void;
  onRequireLogin: () => void;
  onOpenProduct: (product: Product) => void;
  /** 購入成功・売り切れ判明など、一覧を更新すべきとき */
  onProductChanged: () => void;
};

type Load<T> = { state: "loading" } | { state: "ready"; data: T } | { state: "error"; message: string };
type PurchaseStep =
  | { step: "idle" }
  | { step: "confirm" }
  | { step: "sending" }
  | { step: "done"; purchase: Purchase }
  | { step: "error"; message: string };

const METHOD_LABELS: Record<SimilarProducts["method"], string> = {
  cluster: "教師なし学習（K-means）で同じグループに分類された商品",
  category_fallback: "同じカテゴリで価格が近い商品（グループ内に候補がないため）",
  none: "",
};

export default function ProductDetailModal({ initial, authStatus, currentUid, onClose, onRequireLogin, onOpenProduct, onProductChanged }: Props) {
  const [product, setProduct] = useState<Product>(initial);
  const [detail, setDetail] = useState<Load<Product>>({ state: "loading" });
  const [similar, setSimilar] = useState<Load<SimilarProducts>>({ state: "loading" });
  const [purchase, setPurchase] = useState<PurchaseStep>({ step: "idle" });

  // 商品が切り替わったら、最新の詳細と類似商品を API から取り直す
  useEffect(() => {
    const controller = new AbortController();
    setProduct(initial);
    setDetail({ state: "loading" });
    setSimilar({ state: "loading" });
    setPurchase({ step: "idle" });

    getProduct(initial.id, controller.signal)
      .then((data) => { setProduct(data); setDetail({ state: "ready", data }); })
      .catch((error) => { if (!isAbortError(error)) setDetail({ state: "error", message: apiErrorMessage(error, "detail") }); });
    getSimilarProducts(initial.id, controller.signal)
      .then((data) => setSimilar({ state: "ready", data }))
      .catch((error) => { if (!isAbortError(error)) setSimilar({ state: "error", message: apiErrorMessage(error, "similar") }); });

    return () => controller.abort();
  }, [initial]);

  const art = productArt(product);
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
    if (detail.state === "error") {
      return <button className="modal-primary" disabled>購入できません</button>;
    }
    if (isSold) return <button className="modal-primary" disabled>SOLD（売り切れ）</button>;
    if (authStatus === "unconfigured") return <button className="modal-primary" disabled>ログイン設定が未完了です</button>;
    if (authStatus !== "signedIn") {
      return <>
        <button className="modal-primary" onClick={onRequireLogin} disabled={authStatus === "loading"}>ログインして購入する</button>
        <small className="modal-caption">購入にはログインが必要です。</small>
      </>;
    }
    if (isOwn) return <button className="modal-primary" disabled>あなたの出品です</button>;
    if (purchase.step === "confirm" || purchase.step === "sending" || purchase.step === "error") {
      return (
        <div className="purchase-confirm">
          <p>¥{yen(product.price_yen)} で購入しますか？<small>模擬購入のため、決済は発生しません。</small></p>
          {purchase.step === "error" && <p className="auth-error" role="alert">{purchase.message}</p>}
          <div className="purchase-buttons">
            <button className="modal-secondary" onClick={() => setPurchase({ step: "idle" })} disabled={busy}>やめる</button>
            <button className="modal-primary" onClick={confirmPurchase} disabled={busy || isSold}>{busy ? "購入処理中…" : "購入を確定する"}</button>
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
        <div className={"modal-art " + art.color}>
          {product.image_url ? <img src={product.image_url} alt="" /> : <span>{art.mark}</span>}
          {isSold && <b className="sold-badge">SOLD</b>}
        </div>
        <div className="modal-content">
          <span className="product-category">{product.category} · {CONDITION_LABELS[product.condition]}{product.brand ? " · " + product.brand : ""}</span>
          <h2 id="modal-title">{product.title}</h2>
          <strong className="modal-price">¥{yen(product.price_yen)}</strong>
          <p>{product.description}</p>
          {detail.state === "loading" && <small className="inline-status"><span className="auth-spinner" aria-hidden="true" />最新の情報を確認中…</small>}
          {detail.state === "error" && <p className="auth-error" role="alert">{detail.message}</p>}
          <div className="seller-line"><span className="seller-avatar">{isOwn ? "あ" : "学"}</span><span>{isOwn ? "あなたの出品" : "学生ユーザー"}<small>出品日 {new Date(product.created_at).toLocaleDateString("ja-JP")}</small></span></div>
          {renderPurchaseArea()}
        </div>

        <div className="similar-section">
          <h3>似ている商品</h3>
          {similar.state === "loading" && <p className="similar-status"><span className="auth-spinner" aria-hidden="true" />似ている商品を探しています…</p>}
          {similar.state === "error" && <p className="similar-status error">{similar.message}</p>}
          {similar.state === "ready" && similar.data.items.length === 0 && <p className="similar-status">似ている販売中の商品はまだありません。</p>}
          {similar.state === "ready" && similar.data.items.length > 0 && <>
            <small className="similar-method">{METHOD_LABELS[similar.data.method]}{similar.data.model_version ? `（${similar.data.model_version}）` : ""}</small>
            <div className="similar-list">
              {similar.data.items.map((item) => {
                const itemArt = productArt(item);
                return (
                  <button key={item.id} className="similar-card" onClick={() => onOpenProduct(item)} disabled={busy}>
                    <span className={"similar-art " + itemArt.color}>{itemArt.mark}</span>
                    <span className="similar-info"><strong>{item.title}</strong><small>{CONDITION_LABELS[item.condition]} · ¥{yen(item.price_yen)}</small></span>
                  </button>
                );
              })}
            </div>
          </>}
        </div>
      </section>
    </div>
  );
}
