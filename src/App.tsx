import { useCallback, useEffect, useMemo, useState } from "react";
import "./App.css";
import AuthDialog, { type AuthMode } from "./components/marketplace/AuthDialog";
import ListingDialog from "./components/marketplace/ListingDialog";
import ProductDetailModal from "./components/marketplace/ProductDetailModal";
import { CATEGORIES, CONDITION_LABELS, yen } from "./components/marketplace/display";
import { useAuthUser } from "./hooks/useAuthUser";
import { authErrorMessage, missingFirebaseEnv, signOutCurrentUser } from "./firebase/emailAuth";
import { apiErrorMessage, isAbortError } from "./api/client";
import { listProducts, type Product } from "./api/marketplace";

type State = { state:"loading" } | { state:"ready"; items:Product[] } | { state:"error"; message:string };
export default function App() {
  const [category,setCategory]=useState("すべて"), [query,setQuery]=useState("");
  const [selected,setSelected]=useState<Product|null>(null);
  const {user,status}=useAuthUser();
  const [authMode,setAuthMode]=useState<AuthMode|null>(null);
  const [notice,setNotice]=useState<{kind:"success"|"error";text:string}|null>(null);
  const [signingOut,setSigningOut]=useState(false), [products,setProducts]=useState<State>({state:"loading"});
  const [reloadKey,setReloadKey]=useState(0), [page,setPage]=useState<"home"|"sell">(location.hash==="#sell"?"sell":"home");
  const reload=useCallback(()=>setReloadKey(k=>k+1),[]);
  useEffect(()=>{const c=new AbortController();setProducts(s=>s.state==="ready"?s:{state:"loading"});listProducts(c.signal).then(items=>setProducts({state:"ready",items})).catch(e=>{if(!isAbortError(e))setProducts({state:"error",message:apiErrorMessage(e,"load")});});return()=>c.abort();},[reloadKey]);
  useEffect(()=>{const sync=()=>setPage(location.hash==="#sell"?"sell":"home");addEventListener("hashchange",sync);return()=>removeEventListener("hashchange",sync);},[]);
  useEffect(()=>{if(status==="signedOut"&&page==="sell"){history.replaceState({},"",location.pathname+location.search+"#");setPage("home");setNotice({kind:"error",text:"出品するにはログインしてください。"});setAuthMode("login");}},[status,page]);
  useEffect(()=>{if(!notice)return;const t=setTimeout(()=>setNotice(null),4000);return()=>clearTimeout(t);},[notice]);
  function navigate(p:"home"|"sell"){history.pushState({},"",location.pathname+location.search+(p==="sell"?"#sell":"#"));setPage(p);setSelected(null);scrollTo({top:0,behavior:"smooth"});}
  function openListing(){if(status==="signedIn")navigate("sell");else if(status!=="unconfigured"&&status!=="loading"){setNotice({kind:"error",text:"出品するにはログインしてください。"});setAuthMode("login");}}
  function openAuth(m:AuthMode){setSelected(null);setAuthMode(m);}
  async function signOut(){setSigningOut(true);try{await signOutCurrentUser();setNotice({kind:"success",text:"ログアウトしました。"});}catch(e){setNotice({kind:"error",text:authErrorMessage(e)});}finally{setSigningOut(false);}}
  const visible=useMemo(()=>products.state!=="ready"?[]:products.items.filter(p=>(category==="すべて"||p.category===category)&&[p.title,p.category,p.brand??"",p.description].join(" ").toLocaleLowerCase("ja-JP").includes(query.trim().toLocaleLowerCase("ja-JP"))),[products,category,query]);
  return <div className="app-shell">
    <header className="market-header">
      <div className="market-header-main">
        <a className="brand" href="#" onClick={()=>navigate("home")} aria-label="Re:Campus 商品一覧"><span className="brand-mark">re</span><span>campus</span></a>
        <label className="market-search"><span aria-hidden="true">⌕</span><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="商品名で検索" aria-label="商品名で検索"/>{query&&<button type="button" onClick={()=>setQuery("")} aria-label="検索をクリア">×</button>}</label>
        <div className="market-header-actions"><div className="header-auth" aria-live="polite">
          {status==="loading"&&<span className="auth-status muted">確認中…</span>}
          {status==="error"&&<span className="auth-status error">認証エラー</span>}
          {status==="unconfigured"&&<span className="auth-status error" title={missingFirebaseEnv.join(", ")}>設定未完了</span>}
          {status==="signedOut"&&<><button className="market-login" onClick={()=>openAuth("login")}>ログイン</button><button className="market-signup" onClick={()=>openAuth("signup")}>会員登録</button></>}
          {status==="signedIn"&&user&&<><span className="auth-email" title={user.email??undefined}>{user.email}</span><button className="market-login" onClick={signOut} disabled={signingOut}>{signingOut?"処理中…":"ログアウト"}</button></>}
        </div><button className="market-sell" onClick={openListing} disabled={status==="loading"||status==="unconfigured"}>出品する</button></div>
      </div>
      <nav className="category-nav" aria-label="カテゴリ">
        {["すべて",...CATEGORIES].map(c=><button key={c} className={"category-link"+(category===c?" selected":"")} onClick={()=>{setCategory(c);navigate("home");}}>{c}</button>)}
      </nav>
    </header>
    {notice&&<div className={"auth-notice "+notice.kind} role="status">{notice.text}</div>}
    <main className="market-main">{page==="sell"?<ListingDialog onClose={()=>navigate("home")} onCreated={p=>{navigate("home");setNotice({kind:"success",text:"出品しました。"});reload();setSelected(p);}}/>:<>
      <div className="catalog-heading"><h1>{category==="すべて"?"商品一覧":category}</h1><div className="catalog-controls"><label className="catalog-search"><span aria-hidden="true">⌕</span><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="商品名・ブランドで検索" aria-label="商品名・ブランドで検索"/></label>{products.state==="ready"&&<span className="catalog-count">{visible.length}件</span>}</div></div>
      {products.state==="loading"&&<div className="list-status" role="status">商品を読み込んでいます…</div>}
      {products.state==="error"&&<div className="list-status error" role="alert"><strong>商品を読み込めませんでした</strong><span>{products.message}</span><button className="header-link" onClick={reload}>再読み込み</button></div>}
      {products.state==="ready"&&products.items.length===0&&<div className="empty-state">出品されている商品はありません。</div>}
      {products.state==="ready"&&products.items.length>0&&visible.length===0&&<div className="empty-state">該当する商品がありません。</div>}
      {visible.length>0&&<div className="catalog-grid">{visible.map(p=><button className={"catalog-card"+(p.status==="sold"?" sold":"")} key={p.id} onClick={()=>setSelected(p)} aria-label={p.title+"、"+yen(p.price_yen)+"円"}>
        <span className="catalog-photo">{p.image_url?<img src={p.image_url} alt={p.title} loading="lazy" onError={e=>{e.currentTarget.style.display="none";}}/>:<span className="photo-empty">写真なし</span>}<span className="catalog-price">¥{yen(p.price_yen)}</span>{p.status==="sold"&&<span className="catalog-sold">売り切れ</span>}</span>
        <span className="catalog-product-title">{p.title}</span><span className="catalog-meta">{user?.uid===p.seller_uid?"あなたの出品":CONDITION_LABELS[p.condition]}</span>
      </button>)}</div>}
      {products.state==="ready"&&<p className="catalog-note">購入は模擬購入です。決済は発生しません。</p>}
    </>}</main>
    <footer className="market-footer"><a className="brand" href="#" onClick={()=>navigate("home")}><span className="brand-mark">re</span><span>campus</span></a><small>Re:Campus</small></footer>
    {selected&&<ProductDetailModal initial={selected} authStatus={status} currentUid={user?.uid??null} onClose={()=>setSelected(null)} onRequireLogin={()=>openAuth("login")} onOpenProduct={setSelected} onProductChanged={reload}/>}
    {authMode&&<AuthDialog initialMode={authMode} onClose={()=>setAuthMode(null)} onSuccess={m=>{setAuthMode(null);setNotice({kind:"success",text:m});}}/>}
  </div>;
}
