// 購入依頼の確認画面（模擬購入）。送信しても購入は確定せず、出品者の承認で確定する。
// ポイント・カード登録・決済の画面は作らない。
import { FormEvent, useEffect, useState } from "react";
import { ApiError, apiErrorMessage, isAbortError } from "../../api/client";
import { getProduct, type Product } from "../../api/marketplace";
import { createPurchaseRequest, DELIVERY_METHODS, type DeliveryMethod, type PurchaseRequestCreate, type Trade } from "../../api/trades";
import { CONDITION_LABELS, DELIVERY_METHOD_LABELS, METHOD_FEES, normalizePrice, yen } from "../marketplace/display";
import TradeDetail, { SIMULATION_NOTE } from "./TradeDetail";

type Props = {
  productId: number;
  uid: string | null;
  onBack: () => void;
  onOpenTrades: () => void;
  /** 依頼が作成された・売り切れが分かったなど、一覧を更新すべきとき */
  onChanged: () => void;
};

type Load = { state: "loading" } | { state: "ready"; product: Product } | { state: "error"; message: string };

/** 数字入力（全角数字も半角に直す）。整数でなければ null */
function toInt(raw: string) {
  const v = normalizePrice(raw);
  return /^\d+$/.test(v) ? Number(v) : null;
}

export default function PurchaseRequestPage({ productId, uid, onBack, onOpenTrades, onChanged }: Props) {
  const [load, setLoad] = useState<Load>({ state: "loading" });
  const [reloadKey, setReloadKey] = useState(0);
  const [methods, setMethods] = useState<DeliveryMethod[]>([]);
  const [postal, setPostal] = useState("");
  const [address, setAddress] = useState("");
  const [parcel, setParcel] = useState({ weight: "", length: "", width: "", height: "" });
  const [error, setError] = useState<string | null>(null);
  // サーバーが拒否したとき（売り切れ・依頼中など）だけ、商品の読み直しを案内する
  const [serverRejected, setServerRejected] = useState(false);
  const [sending, setSending] = useState(false);
  const [created, setCreated] = useState<Trade | null>(null);

  useEffect(() => {
    const c = new AbortController();
    setLoad({ state: "loading" });
    getProduct(productId, c.signal)
      .then((product) => {
        setLoad({ state: "ready", product });
        // 対応方法が1つだけなら最初から選んでおく
        const offered = product.delivery_methods ?? [];
        setMethods((cur) => cur.filter((m) => offered.includes(m)).length ? cur.filter((m) => offered.includes(m)) : offered.length === 1 ? [...offered] : []);
      })
      .catch((e) => { if (!isAbortError(e)) setLoad({ state: "error", message: apiErrorMessage(e, "detail") }); });
    return () => c.abort();
  }, [productId, reloadKey]);

  if (load.state === "loading") return <div className="list-status" role="status">商品を読み込んでいます…</div>;
  if (load.state === "error") return <div className="list-status error" role="alert"><strong>商品を表示できませんでした</strong><span>{load.message}</span><button className="header-link" onClick={onBack}>戻る</button></div>;

  const product = load.product;
  const offered = DELIVERY_METHODS.filter((m) => (product.delivery_methods ?? []).includes(m));
  const wantsShipping = methods.includes("shipping");
  const blocked =
    product.status === "sold" ? "この商品は売り切れています。" :
    uid !== null && product.seller_uid === uid ? "自分が出品した商品には購入依頼できません。" :
    offered.length === 0 ? "この商品の受け取り方法を取得できませんでした。バックエンドが受け取り方法に未対応の可能性があります。" : null;

  function validate(): string | PurchaseRequestCreate {
    if (methods.length === 0) return "希望する受け取り方法を1つ以上選んでください。";
    const body: PurchaseRequestCreate = { requested_methods: DELIVERY_METHODS.filter((m) => methods.includes(m)) };
    if (!wantsShipping) return body;
    const postal_code = normalizePrice(postal).replace(/[-‐－ー〒]/g, "");
    if (!/^\d{7}$/.test(postal_code)) return "郵便番号はハイフンなしの7桁で入力してください。";
    const address_line = address.trim();
    if (address_line.length < 1 || address_line.length > 240) return "住所を1〜240文字で入力してください。";
    const w = toInt(parcel.weight), l = toInt(parcel.length), wd = toInt(parcel.width), h = toInt(parcel.height);
    if (w === null || w < 1 || w > 30000) return "荷物の重さは1〜30,000 gの整数で入力してください。";
    if ([l, wd, h].some((v) => v === null || v < 1 || v > 200)) return "荷物の縦・横・高さは1〜200 cmの整数で入力してください。";
    return { ...body, shipping_destination: { postal_code, address_line }, shipping_parcel: { weight_grams: w, length_cm: l!, width_cm: wd!, height_cm: h! } };
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (blocked || sending) return;
    const body = validate();
    if (typeof body === "string") { setError(body); setServerRejected(false); return; }
    setSending(true);
    setError(null);
    setServerRejected(false);
    try {
      // 201 が返ったときだけ「依頼を送信しました」と表示する
      setCreated(await createPurchaseRequest(product.id, body));
      onChanged();
    } catch (err) {
      setError(apiErrorMessage(err, "purchaseRequest"));
      setServerRejected(err instanceof ApiError && err.kind === "http");
      if (err instanceof ApiError && (err.status === 409 || err.status === 404)) onChanged();
    } finally {
      setSending(false);
    }
  }

  const header = (
    <>
      <button className="listing-back" type="button" onClick={onBack}>← 商品一覧へ戻る</button>
      <div className="listing-page-heading"><h1 id="checkout-title">{created ? "購入依頼を送信しました" : "購入依頼の確認"}</h1></div>
    </>
  );

  if (created) {
    return (
      <section className="checkout-page" aria-labelledby="checkout-title">
        {header}
        <div className="checkout-done" role="status">
          <strong>出品者の承認を待っています。まだ購入は確定していません。</strong>
          <span>出品者が希望の受け取り方法から1つを選んで承認すると、模擬購入が確定します。拒否された場合は購入されません。</span>
        </div>
        <div className="checkout-card"><TradeDetail trade={created} role="buyer" /></div>
        <div className="checkout-done-actions">
          <button className="market-signup" onClick={onOpenTrades}>取引中の画面を見る</button>
          <button className="market-login" onClick={onBack}>商品一覧へ戻る</button>
        </div>
      </section>
    );
  }

  return (
    <section className="checkout-page" aria-labelledby="checkout-title">
      {header}
      <p className="sim-banner">{SIMULATION_NOTE} ポイント・クレジットカードは使いません。</p>
      <form className="checkout-layout" onSubmit={submit} noValidate>
        <div className="checkout-main">
          <div className="checkout-card checkout-product">
            <span className="history-thumb">{product.image_url ? <img src={product.image_url} alt="" /> : <span className="photo-empty">写真なし</span>}</span>
            <div>
              <strong>{product.title}</strong>
              <small>{product.category}・{CONDITION_LABELS[product.condition]}{product.brand ? "・" + product.brand : ""}</small>
              <span className="checkout-price">¥{yen(product.price_yen)}</span>
            </div>
          </div>

          <fieldset className="checkout-card method-picker" disabled={!!blocked || sending}>
            <legend className="form-label">希望する受け取り方法 <small>出品者の対応方法から1つ以上</small></legend>
            {offered.map((m) => (
              <label key={m} className="method-option">
                <input type="checkbox" checked={methods.includes(m)}
                  onChange={(e) => setMethods((cur) => e.target.checked ? [...cur, m] : cur.filter((x) => x !== m))} />
                <span><strong>{DELIVERY_METHOD_LABELS[m]}</strong>
                  <small>購入者の追加料金 {METHOD_FEES[m].buyer === 0 ? "なし" : `¥${yen(METHOD_FEES[m].buyer)}`}{m === "shipping" ? "（配送手数料）" : ""}</small></span>
              </label>
            ))}
            {DELIVERY_METHODS.filter((m) => !offered.includes(m)).map((m) => (
              <p key={m} className="method-off">{DELIVERY_METHOD_LABELS[m]}：この出品者は対応していません</p>
            ))}
            <small className="method-note">複数選んだ場合、最終的な受け取り方法は出品者が承認時に1つ選びます。</small>
          </fieldset>

          {wantsShipping && (
            <fieldset className="checkout-card shipping-fields" disabled={!!blocked || sending}>
              <legend className="form-label">配送先と荷物（通常配送を希望する場合のみ）</legend>
              <p className="trade-muted">デモのため、実在の住所は入力しないでください。配送は模擬で、配送業者へ送信されません。</p>
              <div className="form-row">
                <label className="listing-field"><span className="form-label">郵便番号</span>
                  <input value={postal} onChange={(e) => setPostal(e.target.value)} inputMode="numeric" maxLength={8} placeholder="例：1000000" autoComplete="off" />
                </label>
                <label className="listing-field"><span className="form-label">住所</span>
                  <input value={address} onChange={(e) => setAddress(e.target.value)} maxLength={240} placeholder="例：架空の配送先" autoComplete="off" />
                </label>
              </div>
              <span className="form-label">荷物の目安 <small>模擬送料の見積に使います</small></span>
              <div className="parcel-grid">
                <label className="listing-field"><span>重さ（g）</span><input value={parcel.weight} onChange={(e) => setParcel({ ...parcel, weight: e.target.value })} inputMode="numeric" placeholder="例：1000" /></label>
                <label className="listing-field"><span>縦（cm）</span><input value={parcel.length} onChange={(e) => setParcel({ ...parcel, length: e.target.value })} inputMode="numeric" placeholder="例：20" /></label>
                <label className="listing-field"><span>横（cm）</span><input value={parcel.width} onChange={(e) => setParcel({ ...parcel, width: e.target.value })} inputMode="numeric" placeholder="例：10" /></label>
                <label className="listing-field"><span>高さ（cm）</span><input value={parcel.height} onChange={(e) => setParcel({ ...parcel, height: e.target.value })} inputMode="numeric" placeholder="例：10" /></label>
              </div>
            </fieldset>
          )}
        </div>

        <aside className="checkout-side checkout-card" aria-label="金額の内訳">
          <h2>金額の内訳</h2>
          <dl className="fee-table">
            <div><dt>商品代金</dt><dd>¥{yen(product.price_yen)}</dd></div>
          </dl>
          {methods.length === 0 && <small className="trade-muted">受け取り方法を選ぶと、方法ごとの支払い見込みを表示します。</small>}
          {DELIVERY_METHODS.filter((m) => methods.includes(m)).map((m) => (
            <dl key={m} className="fee-table">
              <div><dt>{DELIVERY_METHOD_LABELS[m]}の追加料金</dt><dd>{METHOD_FEES[m].buyer === 0 ? "なし" : `¥${yen(METHOD_FEES[m].buyer)}`}</dd></div>
              <div className="fee-total"><dt>{DELIVERY_METHOD_LABELS[m]}の場合</dt><dd>¥{yen(product.price_yen + METHOD_FEES[m].buyer)}</dd></div>
            </dl>
          ))}
          <ul className="checkout-notes">
            <li>依頼を送信しても、まだ購入は確定しません。出品者が承認すると確定します。</li>
            {methods.length > 1 && <li>支払い見込みは方法ごとの金額です。出品者が承認時に選んだ方法の金額になります。</li>}
            <li>販売手数料10%は出品者が負担します。</li>
            {wantsShipping && <li>配送業者の模擬送料は送信時に見積もり、出品者の受取額から差し引きます。購入者の負担は配送手数料200円だけです。</li>}
            <li>{SIMULATION_NOTE}</li>
          </ul>
          {blocked && <p className="form-error" role="alert">{blocked}</p>}
          {error && <p className="form-error" role="alert">{error}</p>}
          <button type="submit" className="market-submit" disabled={!!blocked || sending}>{sending ? "送信しています…" : "購入依頼を送信する"}</button>
          {error && serverRejected && <button type="button" className="inline-link" onClick={() => { setError(null); setReloadKey((k) => k + 1); }}>商品の最新情報を読み込み直す</button>}
        </aside>
      </form>
    </section>
  );
}
