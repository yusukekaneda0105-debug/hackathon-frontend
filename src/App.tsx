import { useCallback, useEffect, useMemo, useState } from "react";
import "./App.css";
import AuthDialog, { type AuthMode } from "./components/marketplace/AuthDialog";
import ListingDialog from "./components/marketplace/ListingDialog";
import ProductDetailModal from "./components/marketplace/ProductDetailModal";
import { CATEGORIES, CONDITION_LABELS, productArt, yen } from "./components/marketplace/display";
import { useAuthUser } from "./hooks/useAuthUser";
import { authErrorMessage, missingFirebaseEnv, signOutCurrentUser } from "./firebase/emailAuth";
import { apiErrorMessage, isAbortError } from "./api/client";
import { listProducts, type Product } from "./api/marketplace";

const FILTERS = ["すべて", ...CATEGORIES];

type ProductsState =
  | { state: "loading" }
  | { state: "ready"; items: Product[] }
  | { state: "error"; message: string };

export default function App() {
  const [category, setCategory] = useState("すべて");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<Product | null>(null);
  const { user, status } = useAuthUser();
  const [authMode, setAuthMode] = useState<AuthMode | null>(null);
  const [notice, setNotice] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const [signingOut, setSigningOut] = useState(false);
  const [products, setProducts] = useState<ProductsState>({ state: "loading" });
  const [reloadKey, setReloadKey] = useState(0);
  const [listingOpen, setListingOpen] = useState(false);

  const reloadProducts = useCallback(() => setReloadKey((key) => key + 1), []);

  // 商品一覧を API から取得する（初回・再読み込み・出品/購入の後）
  useEffect(() => {
    const controller = new AbortController();
    setProducts((current) => current.state === "ready" ? current : { state: "loading" });
    listProducts(controller.signal)
      .then((items) => setProducts({ state: "ready", items }))
      .catch((error) => { if (!isAbortError(error)) setProducts({ state: "error", message: apiErrorMessage(error, "load") }); });
    return () => controller.abort();
  }, [reloadKey]);

  // ログアウトしたら出品フォームを閉じる
  useEffect(() => {
    if (status !== "signedIn") setListingOpen(false);
  }, [status]);

  function openListing() {
    if (status === "signedIn") {
      setSelected(null);
      setListingOpen(true);
    } else if (status !== "unconfigured") {
      setNotice({ kind: "error", text: "出品するにはログインしてください。" });
      openAuth("login");
    }
  }

  // お知らせは数秒後に自動で消す
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 4000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  function openAuth(mode: AuthMode) {
    setSelected(null);
    setAuthMode(mode);
  }

  async function handleSignOut() {
    setSigningOut(true);
    try {
      await signOutCurrentUser();
      setNotice({ kind: "success", text: "ログアウトしました。" });
    } catch (err) {
      setNotice({ kind: "error", text: authErrorMessage(err) });
    } finally {
      setSigningOut(false);
    }
  }

  const visibleProducts = useMemo(() => {
    if (products.state !== "ready") return [];
    const keyword = query.trim().toLowerCase();
    return products.items.filter((product) => {
      const matchesCategory = category === "すべて" || product.category === category;
      const text = [product.title, product.category, product.brand ?? "", product.description].join(" ").toLowerCase();
      return matchesCategory && text.includes(keyword);
    });
  }, [products, category, query]);
  const hasAnyProduct = products.state === "ready" && products.items.length > 0;

  return (
    <div className="app-shell">
      <header className="site-header">
        <a className="brand" href="#" aria-label="Re:Campus ホーム">
          <span className="brand-mark">re</span><span>campus</span>
        </a>
        <nav className="desktop-nav" aria-label="メインメニュー">
          <a href="#products">商品を探す</a>
          <a href="#about">このサービスについて</a>
        </nav>
        <div className="header-actions">
        <button className="header-browse" onClick={() => document.getElementById("products")?.scrollIntoView({ behavior: "smooth" })}>
          商品を見る <span aria-hidden="true">↓</span>
        </button>
        <div className="header-auth" aria-live="polite">
          {status === "loading" && <span className="auth-status muted"><span className="auth-spinner" aria-hidden="true" />確認中…</span>}
          {status === "error" && <span className="auth-status error">ログイン状態を取得できません</span>}
          {status === "unconfigured" && <span className="auth-status error" title={"未設定: " + missingFirebaseEnv.join(", ")}>ログイン設定が未完了です</span>}
          {status === "signedOut" && <>
            <button className="header-link" onClick={() => openAuth("login")}>ログイン</button>
            <button className="header-action" onClick={() => openAuth("signup")}>新規登録 <span aria-hidden="true">↗</span></button>
          </>}
          {status === "signedIn" && user && <>
            <span className="auth-status" title={user.email ?? undefined}><span className="auth-dot" aria-hidden="true" /><span className="auth-email">{user.email}</span></span>
            <button className="header-link" onClick={handleSignOut} disabled={signingOut}>{signingOut ? "ログアウト中…" : "ログアウト"}</button>
          </>}
        </div>
        </div>
      </header>

      {notice && <div className={"auth-notice " + notice.kind} role="status">{notice.text}</div>}

      <main>
        <section className="hero">
          <div className="hero-copy">
            <span className="eyebrow"><span className="eyebrow-dot" /> 学生のためのリユースマーケット</span>
            <h1>まだ使えるを、<br /><span>次の学生へ。</span></h1>
            <p>教科書も、学びの道具も。必要な人へつないで、<br className="desktop-break" />キャンパスの「もったいない」を減らそう。</p>
            <a className="primary-action" href="#products">商品を見てみる <span aria-hidden="true">↓</span></a>
            <div className="hero-note"><span>✦</span> 価格の目安と、似ている商品も見つけやすく</div>
          </div>
          <div className="hero-art" aria-label="本や学用品のイラスト" role="img">
            <div className="sun-disc" />
            <div className="floating-note note-one">次の人に<br />バトンタッチ</div>
            <div className="book book-back">学びをつなぐ</div>
            <div className="book book-front"><span>PHYSICS</span><strong>物理学<br />入門</strong><small>SECOND HAND, NEW STORY</small></div>
            <div className="calculator"><span>⌑</span><b>fx</b><i>012345</i></div>
            <div className="sparkle sparkle-one">✳</div><div className="sparkle sparkle-two">✦</div>
            <div className="art-caption">いいものは、何度でも活躍する。</div>
          </div>
        </section>

        <section className="promise-strip" id="about">
          <div><span className="promise-icon">↗</span><p><strong>学生の道具に特化</strong><small>学びに必要なものを探しやすく</small></p></div>
          <div><span className="promise-icon">◎</span><p><strong>価格選びをサポート</strong><small>出品時に参考価格の目安を表示</small></p></div>
          <div><span className="promise-icon">⟳</span><p><strong>次の持ち主へ循環</strong><small>使わなくなったものを活かす</small></p></div>
        </section>

        <section className="products-section" id="products">
          <div className="section-heading">
            <div><span className="section-kicker">FIND YOUR NEXT FAVORITE</span><h2>キャンパスで見つける、<br className="mobile-break" />ちょうどいい道具。</h2></div>
            <div className="section-tools">
              <label className="search-box"><span aria-hidden="true">⌕</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="商品名・カテゴリで検索" aria-label="商品を検索" /></label>
              <button className="sell-action" onClick={openListing} disabled={status === "loading" || status === "unconfigured"}>＋ 出品する</button>
            </div>
          </div>
          <div className="filter-row" role="group" aria-label="カテゴリで絞り込み">
            {FILTERS.map((item) => <button key={item} className={category === item ? "filter-chip active" : "filter-chip"} onClick={() => setCategory(item)}>{item}</button>)}
            {products.state === "ready" && <span className="result-count">{visibleProducts.length} items</span>}
          </div>
          {products.state === "loading" && <div className="list-status" role="status"><span className="auth-spinner" aria-hidden="true" />商品を読み込んでいます…</div>}
          {products.state === "error" && <div className="list-status error" role="alert">
            <strong>商品を読み込めませんでした</strong>
            <span>{products.message}</span>
            <button className="header-link" onClick={reloadProducts}>もう一度読み込む</button>
          </div>}
          {products.state === "ready" && !hasAnyProduct && <div className="empty-state">まだ出品された商品がありません。最初の出品をしてみませんか？</div>}
          {hasAnyProduct && visibleProducts.length === 0 && <div className="empty-state">見つかりませんでした。別の言葉やカテゴリで探してみてください。</div>}
          {visibleProducts.length > 0 && <div className="product-grid">
            {visibleProducts.map((product) => {
              const art = productArt(product);
              const isOwn = user !== null && product.seller_uid === user.uid;
              return (
                <button className={"product-card" + (product.status === "sold" ? " sold" : "")} key={product.id} onClick={() => setSelected(product)}>
                  <span className={"product-art " + art.color}>
                    {product.image_url ? <img className="product-photo" src={product.image_url} alt="" loading="lazy" /> : <span className="product-emoji">{art.mark}</span>}
                    <span className="condition-tag">{CONDITION_LABELS[product.condition]}</span>
                    {product.status === "sold" && <b className="sold-badge">SOLD</b>}
                  </span>
                  <span className="product-info"><span className="product-category">{product.category}</span><strong>{product.title}</strong><span className="product-bottom"><b>¥{yen(product.price_yen)}</b><small>{isOwn ? "あなたの出品" : "学生ユーザー"}</small></span></span>
                </button>
              );
            })}
          </div>}
          <p className="mock-note">※ 購入は模擬購入です。決済は行われません。参考価格と似ている商品は、架空の参考データで学習した機械学習モデルによる参考情報です。</p>
        </section>
      </main>

      <footer className="site-footer"><a className="brand footer-brand" href="#"><span className="brand-mark">re</span><span>campus</span></a><span>まだ使えるを、次の学生へ。</span><small>© 2026 Re:Campus — 仮名称</small></footer>

      {selected && <ProductDetailModal
        initial={selected}
        authStatus={status}
        currentUid={user?.uid ?? null}
        onClose={() => setSelected(null)}
        onRequireLogin={() => openAuth("login")}
        onOpenProduct={(product) => setSelected(product)}
        onProductChanged={reloadProducts}
      />}

      {listingOpen && <ListingDialog
        onClose={() => setListingOpen(false)}
        onCreated={(product) => {
          setListingOpen(false);
          setNotice({ kind: "success", text: "出品しました。" });
          reloadProducts();
          setSelected(product);
        }}
      />}

      {authMode && <AuthDialog
        initialMode={authMode}
        onClose={() => setAuthMode(null)}
        onSuccess={(message) => { setAuthMode(null); setNotice({ kind: "success", text: message }); }}
      />}
    </div>
  );
}
