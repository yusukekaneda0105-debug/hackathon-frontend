import { useEffect, useMemo, useState } from "react";
import "./App.css";
import AuthDialog, { type AuthMode } from "./components/marketplace/AuthDialog";
import { useAuthUser } from "./hooks/useAuthUser";
import { authErrorMessage, missingFirebaseEnv, signOutCurrentUser } from "./firebase/emailAuth";

type Product = {
  id: number;
  title: string;
  category: string;
  condition: string;
  price: number;
  seller: string;
  mark: string;
  color: string;
  detail: string;
};

const products: Product[] = [
  { id: 1, title: "大学の力学 第3版", category: "教科書・参考書", condition: "良好", price: 900, seller: "物理学科 3年", mark: "📘", color: "blue", detail: "書き込みは数ページだけ。授業で使った定番の力学テキストです。" },
  { id: 2, title: "関数電卓 fx-JP900", category: "電卓・文具", condition: "美品", price: 1800, seller: "工学部 2年", mark: "🧮", color: "mint", detail: "動作確認済み。ケースと説明書が付属します。" },
  { id: 3, title: "USB-C 7-in-1 ハブ", category: "PC周辺機器", condition: "良好", price: 1200, seller: "理学部 4年", mark: "🔌", color: "orange", detail: "HDMI、USB-A、SDカード対応。買い替えのため出品します。" },
  { id: 4, title: "線形代数の演習ノート", category: "教科書・参考書", condition: "使用感あり", price: 500, seller: "理学部 2年", mark: "📝", color: "pink", detail: "解答の書き込みがあります。演習問題を解くときの参考にどうぞ。" },
  { id: 5, title: "ワイヤレスマウス", category: "PC周辺機器", condition: "美品", price: 1500, seller: "経済学部 3年", mark: "🖱️", color: "lavender", detail: "Bluetooth接続、動作良好。予備の単三電池もお付けします。" },
  { id: 6, title: "統計学入門", category: "教科書・参考書", condition: "良好", price: 700, seller: "教養学部 2年", mark: "📗", color: "yellow", detail: "目立った汚れはありません。基礎から学ぶ方向けです。" },
];

const categories = ["すべて", "教科書・参考書", "電卓・文具", "PC周辺機器"];

function yen(value: number) {
  return new Intl.NumberFormat("ja-JP").format(value);
}

export default function App() {
  const [category, setCategory] = useState("すべて");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<Product | null>(null);
  const { user, status } = useAuthUser();
  const [authMode, setAuthMode] = useState<AuthMode | null>(null);
  const [notice, setNotice] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const [signingOut, setSigningOut] = useState(false);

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

  const visibleProducts = useMemo(() => products.filter((product) => {
    const matchesCategory = category === "すべて" || product.category === category;
    const matchesQuery = (product.title + product.category).toLowerCase().includes(query.trim().toLowerCase());
    return matchesCategory && matchesQuery;
  }), [category, query]);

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
          <div><span className="promise-icon">◎</span><p><strong>価格選びをサポート</strong><small>出品時の価格目安をめざします</small></p></div>
          <div><span className="promise-icon">⟳</span><p><strong>次の持ち主へ循環</strong><small>使わなくなったものを活かす</small></p></div>
        </section>

        <section className="products-section" id="products">
          <div className="section-heading">
            <div><span className="section-kicker">FIND YOUR NEXT FAVORITE</span><h2>キャンパスで見つける、<br className="mobile-break" />ちょうどいい道具。</h2></div>
            <label className="search-box"><span aria-hidden="true">⌕</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="商品名・カテゴリで検索" aria-label="商品を検索" /></label>
          </div>
          <div className="filter-row" role="group" aria-label="カテゴリで絞り込み">
            {categories.map((item) => <button key={item} className={category === item ? "filter-chip active" : "filter-chip"} onClick={() => setCategory(item)}>{item}</button>)}
            <span className="result-count">{visibleProducts.length} items</span>
          </div>
          <div className="product-grid">
            {visibleProducts.map((product) => (
              <button className="product-card" key={product.id} onClick={() => setSelected(product)}>
                <span className={"product-art " + product.color}><span className="product-emoji">{product.mark}</span><span className="condition-tag">{product.condition}</span></span>
                <span className="product-info"><span className="product-category">{product.category}</span><strong>{product.title}</strong><span className="product-bottom"><b>¥{yen(product.price)}</b><small>{product.seller}</small></span></span>
              </button>
            ))}
          </div>
          {visibleProducts.length === 0 && <div className="empty-state">見つかりませんでした。別の言葉で検索してみてください。</div>}
          <p className="mock-note">※表示中の商品は画面確認用のサンプルです。出品・購入・AI機能はこれからAPIと接続します。</p>
        </section>
      </main>

      <footer className="site-footer"><a className="brand footer-brand" href="#"><span className="brand-mark">re</span><span>campus</span></a><span>まだ使えるを、次の学生へ。</span><small>© 2026 Re:Campus — 仮名称</small></footer>

      {selected && <div className="modal-backdrop" onClick={() => setSelected(null)} role="presentation">
        <section className="product-modal" role="dialog" aria-modal="true" aria-labelledby="modal-title" onClick={(event) => event.stopPropagation()}>
          <button className="modal-close" aria-label="閉じる" onClick={() => setSelected(null)}>×</button>
          <div className={"modal-art " + selected.color}><span>{selected.mark}</span></div>
          <div className="modal-content"><span className="product-category">{selected.category} · {selected.condition}</span><h2 id="modal-title">{selected.title}</h2><strong className="modal-price">¥{yen(selected.price)}</strong><p>{selected.detail}</p><div className="seller-line"><span className="seller-avatar">{selected.seller.slice(0, 1)}</span><span>{selected.seller}<small>学生ユーザー</small></span></div><button className="modal-primary" onClick={() => setSelected(null)}>閉じる</button>{status === "signedIn"
              ? <small className="modal-caption">ログイン中です。購入機能は次のステップで接続します。</small>
              : <small className="modal-caption">購入にはログインが必要です。<button type="button" className="inline-link" onClick={() => openAuth("login")}>ログイン</button>／<button type="button" className="inline-link" onClick={() => openAuth("signup")}>新規登録</button></small>}</div>
        </section>
      </div>}

      {authMode && <AuthDialog
        initialMode={authMode}
        onClose={() => setAuthMode(null)}
        onSuccess={(message) => { setAuthMode(null); setNotice({ kind: "success", text: message }); }}
      />}
    </div>
  );
}
