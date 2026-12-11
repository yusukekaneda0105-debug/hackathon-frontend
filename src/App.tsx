import { useCallback, useEffect, useMemo, useState } from "react";
import "./App.css";
import AuthDialog, { type AuthMode } from "./components/marketplace/AuthDialog";
import ListingDialog from "./components/marketplace/ListingDialog";
import SellMenu from "./components/marketplace/SellMenu";
import MenuButton from "./components/marketplace/MenuButton";
import { MyListingsPage, MyPage, MyPurchasesPage } from "./components/account/AccountPages";
import ProductCard, { type FavoriteControl } from "./components/marketplace/ProductCard";
import ProductDetailModal from "./components/marketplace/ProductDetailModal";
import { CATEGORIES, SKILL_CATEGORIES } from "./components/marketplace/display";
import SkillDetail from "./components/skills/SkillDetail";
import SkillForm from "./components/skills/SkillForm";
import SkillList from "./components/skills/SkillList";
import PurchaseRequestPage from "./components/trades/PurchaseRequestPage";
import TradesPage, { type TradeKind, type TradeSide } from "./components/trades/TradesPage";
import { GoodsTradePage, SkillTradePage } from "./components/trades/TradeDetailPage";
import SkillCard from "./components/skills/SkillCard";
import { useNotifications } from "./hooks/useNotifications";
import { audienceText, campusReady, scopeText, useCampus } from "./hooks/useCampus";
import { UniversitySelectPage, WelcomePanel } from "./components/campus/CampusPages";
import { useAuthUser } from "./hooks/useAuthUser";
import { authErrorMessage, missingFirebaseEnv, signOutCurrentUser } from "./firebase/emailAuth";
import { apiErrorMessage, isAbortError } from "./api/client";
import { addSkillFavorite, getSkill, listFavoriteSkills, removeSkillFavorite, withdrawSkill, type Skill } from "./api/skills";
import { addFavorite, getProduct, listFavorites, listProducts, removeFavorite, withdrawProduct, type Product } from "./api/marketplace";

// ---- 画面の切り替え（URL の # 以降で表す。再読み込みしても同じ画面に戻れる） ----
type Route =
  | { name: "home" } | { name: "sell" } | { name: "mine"; tab?: "skills" } | { name: "favorites"; tab?: "skills" } | { name: "edit"; id: number }
  | { name: "account" } | { name: "purchases" } | { name: "trades"; side: TradeSide; kind: TradeKind } | { name: "trade"; kind: TradeKind; id: number } | { name: "buy"; id: number }
  | { name: "skills" } | { name: "skillNew" } | { name: "skill"; id: number } | { name: "skillEdit"; id: number };

function parseRoute(hash: string): Route {
  const path = hash.replace(/^#\/?/, "");
  const id = (prefix: string) => { const m = path.match(new RegExp("^" + prefix + "/(\\d+)$")); return m ? Number(m[1]) : null; };
  if (path === "sell") return { name: "sell" };
  if (path === "mine") return { name: "mine" };
  if (path === "mine/skills") return { name: "mine", tab: "skills" };
  if (path === "favorites") return { name: "favorites" };
  if (path === "favorites/skills") return { name: "favorites", tab: "skills" };
  if (path === "account") return { name: "account" };
  if (path === "purchases") return { name: "purchases" };
  const skillEditId = path.match(/^skills\/(\d+)\/edit$/); if (skillEditId) return { name: "skillEdit", id: Number(skillEditId[1]) };
  if (path === "skills") return { name: "skills" };
  if (path === "skills/new") return { name: "skillNew" };
  // 旧「スキル依頼」画面（#requests）は「取引中」に統合した
  if (path === "trades" || path === "requests") return { name: "trades", side: "sent", kind: "goods" };
  const tradesTab = path.match(/^trades\/(sent|received)\/(goods|skills)$/);
  if (tradesTab) return { name: "trades", side: tradesTab[1] as TradeSide, kind: tradesTab[2] as TradeKind };
  const tradeId = path.match(/^trades\/(goods|skills)\/(\d+)$/);
  if (tradeId) return { name: "trade", kind: tradeId[1] as TradeKind, id: Number(tradeId[2]) };
  const buyId = path.match(/^products\/(\d+)\/request$/); if (buyId) return { name: "buy", id: Number(buyId[1]) };
  const editId = id("edit"); if (editId) return { name: "edit", id: editId };
  const skillId = id("skills"); if (skillId) return { name: "skill", id: skillId };
  return { name: "home" };
}
function routeHash(route: Route) {
  switch (route.name) {
    case "home": return "#";
    case "mine": return route.tab === "skills" ? "#mine/skills" : "#mine";
    case "edit": return "#edit/" + route.id;
    case "skill": return "#skills/" + route.id;
    case "skillNew": return "#skills/new";
    case "skillEdit": return "#skills/" + route.id + "/edit";
    case "buy": return "#products/" + route.id + "/request";
    case "favorites": return route.tab === "skills" ? "#favorites/skills" : "#favorites";
    case "trades": return `#trades/${route.side}/${route.kind}`;
    case "trade": return `#trades/${route.kind}/${route.id}`;
    default: return "#" + route.name;
  }
}
const SKILL_ROUTES: Route["name"][] = ["skills", "skillNew", "skill", "skillEdit"];
const LOGIN_ROUTES: Route["name"][] = ["sell", "mine", "favorites", "edit", "account", "purchases", "trades", "trade", "buy", "skillNew", "skillEdit"];

type ProductsState = { state: "loading" } | { state: "ready"; items: Product[] } | { state: "error"; message: string };
type FavoritesState<T = Product> = { state: "off" } | { state: "loading" } | { state: "ready"; items: T[] } | { state: "error"; message: string };

export default function App() {
  const { user, status } = useAuthUser();
  const uid = user?.uid ?? null;
  const [route, setRoute] = useState<Route>(() => parseRoute(location.hash));
  const [productCategory, setProductCategory] = useState("すべて");
  const [skillCategory, setSkillCategory] = useState("すべて");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<Product | null>(null);
  const [authMode, setAuthMode] = useState<AuthMode | null>(null);
  // スキル編集フォームを閉じたあとの戻り先（「出品した商品」から開いたときはそこへ戻る）
  const [skillEditReturn, setSkillEditReturn] = useState<Route | null>(null);
  const [notice, setNotice] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const [signingOut, setSigningOut] = useState(false);
  const [products, setProducts] = useState<ProductsState>({ state: "loading" });
  const [reloadKey, setReloadKey] = useState(0);
  const [favorites, setFavorites] = useState<FavoritesState>({ state: "off" });
  const [favoriteBusy, setFavoriteBusy] = useState<number[]>([]);
  const [favoritesKey, setFavoritesKey] = useState(0);
  const [skillFavorites, setSkillFavorites] = useState<FavoritesState<Skill>>({ state: "off" });
  const [skillFavoriteBusy, setSkillFavoriteBusy] = useState<number[]>([]);
  // 大学選択と開発者権限（API の値だけを使う）。選択前は一覧・出品・取引を使えない
  const { campus, retry: retryCampus, update: updateCampus } = useCampus(status === "signedIn", uid);
  const ready = status === "signedIn" && campusReady(campus);
  // 取引通知（画面の切り替え・操作のあとにも取り直す）
  const notes = useNotifications(ready, `${uid}|${routeHash(route)}|${reloadKey}`);

  const inSkills = SKILL_ROUTES.includes(route.name);
  const reload = useCallback(() => setReloadKey((k) => k + 1), []);

  // 商品一覧（ログインして大学を選んだあとだけ。未ログインは 401、未選択は 403 になるため呼ばない）
  useEffect(() => {
    if (!ready) { setProducts({ state: "loading" }); return; }
    const c = new AbortController();
    setProducts((s) => (s.state === "ready" ? s : { state: "loading" }));
    listProducts(c.signal)
      .then((items) => setProducts({ state: "ready", items }))
      .catch((e) => { if (!isAbortError(e)) setProducts({ state: "error", message: apiErrorMessage(e, "load") }); });
    return () => c.abort();
  }, [reloadKey, ready]);

  // お気に入り（ログイン中だけ）
  useEffect(() => {
    if (!ready) { setFavorites({ state: "off" }); return; }
    const c = new AbortController();
    setFavorites({ state: "loading" });
    listFavorites(c.signal)
      .then((items) => setFavorites({ state: "ready", items }))
      .catch((e) => { if (!isAbortError(e)) setFavorites({ state: "error", message: apiErrorMessage(e, "favorite") }); });
    return () => c.abort();
  }, [ready, uid, favoritesKey]);

  // お気に入りのスキル（ログイン中だけ）
  useEffect(() => {
    if (!ready) { setSkillFavorites({ state: "off" }); return; }
    const c = new AbortController();
    setSkillFavorites({ state: "loading" });
    listFavoriteSkills(c.signal)
      .then((items) => setSkillFavorites({ state: "ready", items }))
      .catch((e) => { if (!isAbortError(e)) setSkillFavorites({ state: "error", message: apiErrorMessage(e, "favorite") }); });
    return () => c.abort();
  }, [ready, uid, favoritesKey]);

  // ブラウザの戻る・進む
  useEffect(() => {
    const sync = () => setRoute(parseRoute(location.hash));
    addEventListener("hashchange", sync);
    return () => removeEventListener("hashchange", sync);
  }, []);

  // ログインが必要な画面をログアウト状態で開いたとき
  useEffect(() => {
    if (status === "signedOut" && LOGIN_ROUTES.includes(route.name)) {
      const back: Route = SKILL_ROUTES.includes(route.name) ? { name: "skills" } : { name: "home" };
      history.replaceState({}, "", location.pathname + location.search + routeHash(back));
      setRoute(back);
      setNotice({ kind: "error", text: "この画面を使うにはログインしてください。" });
      setAuthMode("login");
    }
  }, [status, route.name]);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), 4000);
    return () => clearTimeout(t);
  }, [notice]);

  function navigate(next: Route) {
    history.pushState({}, "", location.pathname + location.search + routeHash(next));
    setRoute(next);
    setSelected(null);
    scrollTo({ top: 0, behavior: "smooth" });
  }

  /** ログインが必要な画面へ。未ログインならログイン画面を出す */
  function openLoggedIn(next: Route) {
    if (status === "signedIn") navigate(next);
    else if (status !== "unconfigured" && status !== "loading") {
      setNotice({ kind: "error", text: "この操作にはログインが必要です。" });
      setAuthMode("login");
    }
  }
  /** 購入履歴の行から商品詳細を開く（購入記録には商品の一部しか含まれないため取り直す） */
  async function openProductById(id: number) {
    try {
      setSelected(await getProduct(id));
    } catch (e) {
      setNotice({ kind: "error", text: apiErrorMessage(e, "detail") });
    }
  }
  function openAuth(m: AuthMode) { setSelected(null); setAuthMode(m); }

  async function withdrawListing(product: Product) {
    const confirmed = window.confirm(`「${product.title}」を取り下げますか？\n取り下げ後は商品一覧と出品一覧から非表示になります。`);
    if (!confirmed) return;
    try {
      await withdrawProduct(product.id);
      if (selected?.id === product.id) setSelected(null);
      setNotice({ kind: "success", text: "商品を取り下げました。" });
      reload();
      setFavoritesKey((key) => key + 1);
    } catch (error) {
      setNotice({ kind: "error", text: apiErrorMessage(error, "withdraw") });
    }
  }

  async function withdrawSkillListing(id: number, title: string, afterSuccess?: () => void) {
    const confirmed = window.confirm(`「${title}」を取り下げますか？\\n取り下げ後はスキル一覧と出品一覧から非表示になります。`);
    if (!confirmed) return;
    try {
      await withdrawSkill(id);
      setNotice({ kind: "success", text: "スキルを取り下げました。" });
      reload();
      afterSuccess?.();
    } catch (error) {
      setNotice({ kind: "error", text: apiErrorMessage(error, "skillWithdraw") });
    }
  }

  async function signOut() {
    setSigningOut(true);
    try {
      await signOutCurrentUser();
      setNotice({ kind: "success", text: "ログアウトしました。" });
    } catch (e) {
      setNotice({ kind: "error", text: authErrorMessage(e) });
    } finally {
      setSigningOut(false);
    }
  }

  // ---- お気に入り ----
  async function toggleFavorite(p: Product) {
    if (favorites.state === "error") {
      setNotice({ kind: "error", text: "お気に入りを読み込めていないため操作できません。" + favorites.message });
      setFavoritesKey((k) => k + 1);
      return;
    }
    if (favorites.state !== "ready") return;
    const on = favorites.items.some((f) => f.id === p.id);
    setFavoriteBusy((b) => [...b, p.id]);
    try {
      if (on) await removeFavorite(p.id); else await addFavorite(p.id);
      // サーバーが成功を返したときだけ表示を切り替える
      setFavorites((s) => s.state !== "ready" ? s : { state: "ready", items: on ? s.items.filter((f) => f.id !== p.id) : [p, ...s.items] });
    } catch (e) {
      setNotice({ kind: "error", text: apiErrorMessage(e, "favorite") });
    } finally {
      setFavoriteBusy((b) => b.filter((id) => id !== p.id));
    }
  }
  function favoriteFor(p: Product): FavoriteControl | undefined {
    // 自分の出品にはお気に入りボタンを出さない
    if (uid !== null && p.seller_uid === uid) return undefined;
    if (status !== "signedIn" || (favorites.state !== "ready" && favorites.state !== "error")) return undefined;
    return {
      on: favorites.state === "ready" && favorites.items.some((f) => f.id === p.id),
      busy: favoriteBusy.includes(p.id),
      toggle: () => toggleFavorite(p),
    };
  }

  async function toggleSkillFavorite(sk: Skill) {
    if (skillFavorites.state === "error") {
      setNotice({ kind: "error", text: "お気に入りを読み込めていないため操作できません。" + skillFavorites.message });
      setFavoritesKey((k) => k + 1);
      return;
    }
    if (skillFavorites.state !== "ready") return;
    const on = skillFavorites.items.some((f) => f.id === sk.id);
    setSkillFavoriteBusy((b) => [...b, sk.id]);
    try {
      if (on) await removeSkillFavorite(sk.id); else await addSkillFavorite(sk.id);
      // サーバーが成功を返したときだけ表示を切り替える
      setSkillFavorites((s) => s.state !== "ready" ? s : { state: "ready", items: on ? s.items.filter((f) => f.id !== sk.id) : [sk, ...s.items] });
    } catch (e) {
      setNotice({ kind: "error", text: apiErrorMessage(e, "favorite") });
    } finally {
      setSkillFavoriteBusy((b) => b.filter((id) => id !== sk.id));
    }
  }
  function skillFavoriteFor(sk: Skill): FavoriteControl | undefined {
    // 自分の出品にはお気に入りボタンを出さない
    if (uid !== null && sk.seller_uid === uid) return undefined;
    if (status !== "signedIn" || (skillFavorites.state !== "ready" && skillFavorites.state !== "error")) return undefined;
    return {
      on: skillFavorites.state === "ready" && skillFavorites.items.some((f) => f.id === sk.id),
      busy: skillFavoriteBusy.includes(sk.id),
      toggle: () => toggleSkillFavorite(sk),
    };
  }

  const visible = useMemo(() => {
    if (products.state !== "ready") return [];
    const q = query.trim().toLocaleLowerCase("ja-JP");
    return products.items.filter((p) =>
      (productCategory === "すべて" || p.category === productCategory) &&
      [p.title, p.category, p.brand ?? "", p.description].join(" ").toLocaleLowerCase("ja-JP").includes(q));
  }, [products, productCategory, query]);

  function productGrid(items: Product[]) {
    return (
      <div className="catalog-grid">
        {items.map((p) => (
          <ProductCard key={p.id} product={p} own={uid === p.seller_uid} onOpen={() => setSelected(p)}
            favorite={favoriteFor(p)} />
        ))}
      </div>
    );
  }

  function productsStatus() {
    return <>
      {products.state === "loading" && <div className="list-status" role="status">商品を読み込んでいます…</div>}
      {products.state === "error" && <div className="list-status error" role="alert">
        <strong>商品を読み込めませんでした</strong><span>{products.message}</span>
        <button className="header-link" onClick={reload}>再読み込み</button>
      </div>}
    </>;
  }

  function renderMain() {
    // ログイン状態の確認が終わるまで、ログインが必要な画面は表示しない
    if (LOGIN_ROUTES.includes(route.name) && status !== "signedIn") {
      return <div className="list-status" role="status">{status === "loading" ? "ログイン状態を確認しています…" : "この画面を使うにはログインしてください。"}</div>;
    }
    // 一覧・詳細はログインが必要（API が 401 を返す）。未ログインでは案内を表示する
    if (status === "signedOut") return <WelcomePanel onLogin={() => openAuth("login")} onSignup={() => openAuth("signup")} />;
    if (status === "loading") return <div className="list-status" role="status">ログイン状態を確認しています…</div>;
    if (status !== "signedIn") return <div className="list-status error" role="alert"><strong>ログイン機能を利用できません</strong><span>{status === "unconfigured" ? "Firebase の設定が完了していません。" : "認証の確認中にエラーが発生しました。ページを読み込み直してください。"}</span></div>;
    {
      if (campus.state === "loading" || campus.state === "off") return <div className="list-status" role="status">利用する大学を確認しています…</div>;
      if (campus.state === "error") return <div className="list-status error" role="alert">
        <strong>大学の選択状況を確認できませんでした</strong><span>{campus.message}</span>
        <button className="header-link" onClick={retryCampus}>再読み込み</button>
      </div>;
      // 大学を選ぶまでは、どの画面を開いても大学選択を表示する
      if (campus.profile.selection_required) return <UniversitySelectPage universities={campus.universities} onSelected={(p) => {
        updateCampus(p); setNotice({ kind: "success", text: "大学を設定しました。" });
      }} />;
    }
    switch (route.name) {
      case "sell":
        return <ListingDialog audience={audienceText(campus)} onClose={() => navigate({ name: "home" })} onSaved={(p) => {
          navigate({ name: "home" }); setNotice({ kind: "success", text: "出品しました。" }); reload(); setSelected(p);
        }} />;
      case "edit":
        return <EditProduct id={route.id} uid={uid} products={products} onClose={() => navigate({ name: "mine" })} onSaved={() => {
          navigate({ name: "mine" }); setNotice({ kind: "success", text: "変更を保存しました。" }); reload();
        }} />;
      case "mine":
        return <MyListingsPage tab={route.tab === "skills" ? "skills" : "goods"} onTab={(t) => navigate(t === "skills" ? { name: "mine", tab: "skills" } : { name: "mine" })}
          reloadKey={reloadKey} signedIn={status === "signedIn"}
          onOpen={setSelected} onEdit={(p) => navigate({ name: "edit", id: p.id })} onWithdraw={withdrawListing} onSell={() => navigate({ name: "sell" })}
          onOpenSkill={(id) => navigate({ name: "skill", id })} onSellSkill={() => navigate({ name: "skillNew" })} onWithdrawSkill={withdrawSkillListing}
          onEditSkill={(id) => { setSkillEditReturn({ name: "mine", tab: "skills" }); navigate({ name: "skillEdit", id }); }} />;
      case "purchases":
        return <MyPurchasesPage reloadKey={reloadKey} onOpenProduct={openProductById} />;
      case "account":
        return <MyPage email={user?.email ?? null} scope={scopeText(campus)} onMine={() => navigate({ name: "mine" })} onPurchases={() => navigate({ name: "purchases" })} onTrades={() => navigate({ name: "trades", side: "sent", kind: "goods" })} />;
      case "trades":
        return <TradesPage side={route.side} kind={route.kind} reloadKey={reloadKey} notes={notes}
          onNavigate={(side, kind) => navigate({ name: "trades", side, kind })} onOpenTrade={(kind, id) => navigate({ name: "trade", kind, id })} />;
      case "trade": {
        const back = (kind: TradeKind) => (role: "buyer" | "seller" | null) => navigate({ name: "trades", side: role === "seller" ? "received" : "sent", kind });
        return route.kind === "goods"
          ? <GoodsTradePage key={route.id} id={route.id} notes={notes} onBack={back("goods")} onOpenProduct={openProductById} onChanged={reload} />
          : <SkillTradePage key={route.id} id={route.id} uid={uid} notes={notes} onBack={back("skills")} onOpenSkill={(id) => navigate({ name: "skill", id })} />;
      }
      case "buy":
        return <PurchaseRequestPage key={route.id} productId={route.id} uid={uid} onBack={() => navigate({ name: "home" })}
          onOpenTrades={() => navigate({ name: "trades", side: "sent", kind: "goods" })} onChanged={reload} />;
      case "favorites": {
        const tab = route.tab === "skills" ? "skills" : "goods";
        const st = tab === "goods" ? favorites : skillFavorites;
        return <>
          <div className="catalog-heading"><h1>お気に入り</h1>{st.state === "ready" && <span className="catalog-count">{st.items.length}件</span>}</div>
          <div className="section-tabs history-tabs" role="tablist" aria-label="モノとスキル">
            <button role="tab" aria-selected={tab === "goods"} className={tab === "goods" ? "selected" : ""} onClick={() => navigate({ name: "favorites" })}>モノ</button>
            <button role="tab" aria-selected={tab === "skills"} className={tab === "skills" ? "selected" : ""} onClick={() => navigate({ name: "favorites", tab: "skills" })}>スキル</button>
          </div>
          {st.state === "loading" && <div className="list-status" role="status">お気に入りを読み込んでいます…</div>}
          {st.state === "error" && <div className="list-status error" role="alert">
            <strong>お気に入りを読み込めませんでした</strong><span>{st.message}</span>
            <button className="header-link" onClick={() => setFavoritesKey((k) => k + 1)}>再読み込み</button>
          </div>}
          {st.state === "ready" && st.items.length === 0 && <div className="empty-state">{tab === "goods" ? "お気に入りの商品はまだありません。" : "お気に入りのスキルはまだありません。"}自分以外の出品の ♡ を押すと追加できます。</div>}
          {tab === "goods" && favorites.state === "ready" && favorites.items.length > 0 && productGrid(favorites.items)}
          {tab === "skills" && skillFavorites.state === "ready" && skillFavorites.items.length > 0 && <div className="skill-grid">
            {skillFavorites.items.map((sk) => <SkillCard key={sk.id} skill={sk} own={false} signedIn onOpen={() => navigate({ name: "skill", id: sk.id })} favorite={skillFavoriteFor(sk)} />)}
          </div>}
        </>;
      }
      case "skills":
        return <SkillList category={skillCategory} query={query} currentUid={uid} signedIn={status === "signedIn"} onOpen={(id) => navigate({ name: "skill", id })} favoriteFor={skillFavoriteFor} />;
      case "skill":
        return <SkillDetail id={route.id} authStatus={status} currentUid={uid} onBack={() => navigate({ name: "skills" })}
          onRequireLogin={() => openAuth("login")} onOpenRequests={() => navigate({ name: "trades", side: "sent", kind: "skills" })} favoriteFor={skillFavoriteFor}
          onEdit={(s) => { setSkillEditReturn(null); navigate({ name: "skillEdit", id: s.id }); }}
          onWithdraw={(s) => withdrawSkillListing(s.id, s.title, () => navigate({ name: "skills" }))} />;
      case "skillEdit": {
        const back = skillEditReturn ?? { name: "skill" as const, id: route.id };
        return <EditSkill id={route.id} uid={uid} backLabel={skillEditReturn ? "出品した商品へ戻る" : undefined} onClose={() => navigate(back)} onSaved={() => {
          setNotice({ kind: "success", text: "変更を保存しました。" }); reload(); navigate(back);
        }} />;
      }
      case "skillNew":
        return <SkillForm onClose={() => navigate({ name: "skills" })} onSaved={(s) => {
          setNotice({ kind: "success", text: "スキルを出品しました。" }); navigate({ name: "skill", id: s.id });
        }} />;
      case "home":
        return <>
          <div className="catalog-heading">
            <h1>{productCategory === "すべて" ? "商品一覧" : productCategory}</h1>
            {products.state === "ready" && <span className="catalog-count">{visible.length}件</span>}
          </div>
          {productsStatus()}
          {products.state === "ready" && products.items.length === 0 && <div className="empty-state">出品されている商品はありません。</div>}
          {products.state === "ready" && products.items.length > 0 && visible.length === 0 && <div className="empty-state">該当する商品がありません。</div>}
          {visible.length > 0 && productGrid(visible)}
          {products.state === "ready" && <p className="catalog-note">購入は模擬購入です。決済は発生しません。</p>}
        </>;
    }
  }

  const categories = inSkills ? SKILL_CATEGORIES : CATEGORIES;
  const currentCategory = inSkills ? skillCategory : productCategory;

  return (
    <div className="app-shell">
      <header className="market-header">
        <div className="market-header-main">
          <a className="brand" href="#" onClick={(e) => { e.preventDefault(); navigate({ name: "home" }); }} aria-label="Re:Campus 商品一覧">
            <span className="brand-mark">re</span><span>campus</span>
          </a>
          <label className="market-search">
            <span aria-hidden="true">⌕</span>
            <input value={query} onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" && !["home", "skills"].includes(route.name)) navigate({ name: inSkills ? "skills" : "home" }); }}
              placeholder={inSkills ? "スキルを検索" : "商品名・ブランドで検索"} aria-label={inSkills ? "スキルを検索" : "商品を検索"} />
            {query && <button type="button" onClick={() => setQuery("")} aria-label="検索をクリア">×</button>}
          </label>
          <div className="market-header-actions">
            <div className="header-auth" aria-live="polite">
              {status === "loading" && <span className="auth-status muted">確認中…</span>}
              {status === "error" && <span className="auth-status error">認証エラー</span>}
              {status === "unconfigured" && <span className="auth-status error" title={missingFirebaseEnv.join(", ")}>設定未完了</span>}
              {status === "signedOut" && <>
                <button className="market-login" onClick={() => openAuth("login")}>ログイン</button>
                <button className="market-signup" onClick={() => openAuth("signup")}>新規登録</button>
              </>}
              {status === "signedIn" && user && (
                <MenuButton
                  buttonClassName="account-button"
                  buttonLabel={"アカウントメニュー：" + (user.email ?? "ログイン中") + (notes.count > 0 ? `（取引の未読 ${notes.count}件）` : "")}
                  badge={notes.count}
                  menuLabel="アカウント"
                  disabled={signingOut}
                  items={[
                    { label: "マイページ", onSelect: () => navigate({ name: "account" }) },
                    { label: "出品した商品", onSelect: () => navigate({ name: "mine" }) },
                    { label: "購入した商品", onSelect: () => navigate({ name: "purchases" }) },
                    { label: "取引中", badge: notes.count, onSelect: () => navigate({ name: "trades", side: "sent", kind: "goods" }) },
                    { label: "ログアウト", onSelect: signOut },
                  ]}
                >
                  <span className="auth-email" title={user.email ?? undefined}>{signingOut ? "処理中…" : user.email}</span>
                </MenuButton>
              )}
            </div>
            <SellMenu
              disabled={status === "loading" || status === "unconfigured" || (status === "signedIn" && !ready)}
              onSellGoods={() => openLoggedIn({ name: "sell" })}
              onSellSkill={() => openLoggedIn({ name: "skillNew" })}
            />
          </div>
        </div>
        <nav className="category-nav" aria-label="カテゴリ">
          <div className="section-tabs" role="tablist" aria-label="モノとスキル">
            <button role="tab" aria-selected={!inSkills} className={!inSkills ? "selected" : ""} onClick={() => navigate({ name: "home" })}>モノ</button>
            <button role="tab" aria-selected={inSkills} className={inSkills ? "selected" : ""} onClick={() => navigate({ name: "skills" })}>スキル</button>
          </div>
          {["すべて", ...categories].map((c) => (
            <button key={c} className={"category-link" + (currentCategory === c && (route.name === "home" || route.name === "skills") ? " selected" : "")}
              onClick={() => {
                if (inSkills) { setSkillCategory(c); navigate({ name: "skills" }); } else { setProductCategory(c); navigate({ name: "home" }); }
              }}>{c}</button>
          ))}
          {ready && <div className="my-links">
            <button className={"category-link" + (route.name === "favorites" ? " selected" : "")} onClick={() => navigate({ name: "favorites" })}>お気に入り</button>
          </div>}
        </nav>
      </header>
      {ready && <p className="scope-bar">{scopeText(campus)}</p>}
      {notice && <div className={"auth-notice " + notice.kind} role="status">{notice.text}</div>}
      <main className="market-main">{renderMain()}</main>
      <footer className="market-footer">
        <a className="brand" href="#" onClick={(e) => { e.preventDefault(); navigate({ name: "home" }); }}><span className="brand-mark">re</span><span>campus</span></a>
        <small>Re:Campus</small>
      </footer>
      {selected && <ProductDetailModal initial={selected} authStatus={status} currentUid={uid} onClose={() => setSelected(null)}
        onRequireLogin={() => openAuth("login")} onOpenProduct={setSelected} onRequestPurchase={(p) => openLoggedIn({ name: "buy", id: p.id })}
        favorite={favoriteFor(selected)} favoriteFor={favoriteFor} onEdit={(p) => navigate({ name: "edit", id: p.id })} onWithdraw={withdrawListing} />}
      {authMode && <AuthDialog initialMode={authMode} onClose={() => setAuthMode(null)} onSuccess={(m) => { setAuthMode(null); setNotice({ kind: "success", text: m }); }} />}
    </div>
  );
}

/** 自分の出品の編集。一覧にない商品は API から取り直す。編集できるかの最終判断はバックエンドが行う。 */
function EditProduct({ id, uid, products, onClose, onSaved }: {
  id: number; uid: string | null; products: ProductsState; onClose: () => void; onSaved: () => void;
}) {
  const fromList = products.state === "ready" ? products.items.find((p) => p.id === id) ?? null : null;
  const [fetched, setFetched] = useState<{ state: "idle" | "loading" } | { state: "ready"; product: Product } | { state: "error"; message: string }>({ state: "idle" });

  useEffect(() => {
    if (fromList || products.state === "loading") return;
    const c = new AbortController();
    setFetched({ state: "loading" });
    getProduct(id, c.signal)
      .then((product) => setFetched({ state: "ready", product }))
      .catch((e) => { if (!isAbortError(e)) setFetched({ state: "error", message: apiErrorMessage(e, "detail") }); });
    return () => c.abort();
  }, [id, fromList, products.state]);

  const product = fromList ?? (fetched.state === "ready" ? fetched.product : null);
  if (fetched.state === "error") return <div className="list-status error" role="alert"><strong>商品を表示できませんでした</strong><span>{fetched.message}</span><button className="header-link" onClick={onClose}>戻る</button></div>;
  if (!product) return <div className="list-status" role="status">読み込んでいます…</div>;
  if (product.seller_uid !== uid) return <div className="list-status error" role="alert"><strong>この商品は編集できません</strong><span>自分が出品した商品だけ編集できます。</span><button className="header-link" onClick={onClose}>戻る</button></div>;
  return <ListingDialog key={product.id} product={product} onClose={onClose} onSaved={onSaved} />;
}

/** 自分のスキル出品の編集。最新のスキルを取り直してから開く。編集できるかの最終判断はバックエンドが行う。 */
function EditSkill({ id, uid, onClose, onSaved, backLabel }: { id: number; uid: string | null; onClose: () => void; onSaved: (skill: Skill) => void; backLabel?: string }) {
  const [load, setLoad] = useState<{ state: "loading" } | { state: "ready"; skill: Skill } | { state: "error"; message: string }>({ state: "loading" });

  useEffect(() => {
    const c = new AbortController();
    setLoad({ state: "loading" });
    getSkill(id, c.signal)
      .then((skill) => setLoad({ state: "ready", skill }))
      .catch((e) => { if (!isAbortError(e)) setLoad({ state: "error", message: apiErrorMessage(e, "skill") }); });
    return () => c.abort();
  }, [id]);

  if (load.state === "error") return <div className="list-status error" role="alert"><strong>スキルを表示できませんでした</strong><span>{load.message}</span><button className="header-link" onClick={onClose}>戻る</button></div>;
  if (load.state === "loading") return <div className="list-status" role="status">読み込んでいます…</div>;
  if (load.skill.seller_uid !== uid) return <div className="list-status error" role="alert"><strong>このスキルは編集できません</strong><span>自分が出品したスキルだけ編集できます。</span><button className="header-link" onClick={onClose}>戻る</button></div>;
  return <SkillForm key={load.skill.id} skill={load.skill} onClose={onClose} onSaved={onSaved} backLabel={backLabel} />;
}
