import { FormEvent, useEffect, useRef, useState } from "react";
import { ApiError, apiErrorMessage } from "../../api/client";
import {
  checkListingHazard, createProduct, estimatePrice, generateDescription, updateProduct,
  type Condition, type PriceEstimate, type Product, type ProductUpdate,
} from "../../api/marketplace";
import { CATEGORIES, CONDITION_LABELS, DELIVERY_METHOD_LABELS, METHOD_FEES, normalizePrice, yen } from "./display";
import { DELIVERY_METHODS, type DeliveryMethod } from "../../api/trades";
import { uploadProductPhoto } from "../../firebase/storage";

type Props = {
  /** 渡したときは「自分の出品の編集」になる */
  product?: Product;
  onClose: () => void;
  /** 出品が表示される範囲の説明（API の大学選択・開発者権限から作る） */
  audience?: string | null;
  onSaved: (product: Product) => void;
};
type Estimate = { state: "idle" } | { state: "loading" } | { state: "ready"; data: PriceEstimate; key: string } | { state: "error"; message: string };
type Description = { state: "idle" } | { state: "loading" } | { state: "ready"; key: string; model: string } | { state: "error"; message: string };
/** 危険物チェックの結果。警告は BE が status="warning" を返したときだけ持つ（key は判定した商品名・説明文） */
type Hazard = { state: "idle" } | { state: "warning"; key: string; reason: string } | { state: "failed"; key: string; message: string };

const MAX_PRICE = 2147483647;

/** 危険物チェックの失敗（API契約: 401 は認証、422 は入力、503・タイムアウト等はチェック不可）。危険物の警告とは別に、出品を止めない文言にする */
function hazardErrorText(e: unknown) {
  if (e instanceof ApiError && (e.kind === "auth" || e.status === 401)) return "ログインを確認できなかったため、危険物チェックを実行できませんでした。出品はこのまま続けられます。";
  if (e instanceof ApiError && e.status === 422) return "商品名と商品説明の入力内容を確認してください。危険物チェックを実行できませんでした。";
  return "危険物チェックを実行できませんでした。出品はこのまま続けられます。";
}
const MAX_PHOTO = 5 * 1024 * 1024;
const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"];

export default function ListingDialog({ product, onClose, onSaved, audience }: Props) {
  const editing = !!product;
  const [title, setTitle] = useState(product?.title ?? "");
  const [description, setDescription] = useState(product?.description ?? "");
  const [notes, setNotes] = useState("");
  const [category, setCategory] = useState<string>(product?.category ?? CATEGORIES[0]);
  const [brand, setBrand] = useState(product?.brand ?? "");
  const [condition, setCondition] = useState<Condition>(product?.condition ?? "good");
  const [price, setPrice] = useState(product ? String(product.price_yen) : "");
  // API契約: 省略時と移行前の商品は「学内で手渡し」だけ
  const [methods, setMethods] = useState<DeliveryMethod[]>(product?.delivery_methods ?? ["campus_meetup"]);
  const [photo, setPhoto] = useState<File | null>(null);
  const [keepImage, setKeepImage] = useState<string | null>(product?.image_url ?? null);
  const [preview, setPreview] = useState<string | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [estimate, setEstimate] = useState<Estimate>({ state: "idle" });
  const [descriptionState, setDescriptionState] = useState<Description>({ state: "idle" });
  const [hazard, setHazard] = useState<Hazard>({ state: "idle" });
  const hazardRun = useRef<{ key: string; controller: AbortController } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const estimateKey = [title.trim(), category, brand.trim(), condition].join("|");
  const descriptionKey = [title.trim(), category, brand.trim(), condition, notes.trim()].join("|");
  const hazardKey = title.trim() + "\n" + description.trim();
  const normalizedPrice = normalizePrice(price);
  const priceLooksWrong = price.trim() !== "" && !/^\d+$/.test(normalizedPrice);
  const sold = product?.status === "sold";
  const locked = submitting || sold;

  useEffect(() => {
    if (!photo) { setPreview(null); return; }
    const url = URL.createObjectURL(photo);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [photo]);

  async function getEstimate() {
    if (!title.trim()) { setEstimate({ state: "error", message: "先に商品名を入力してください。" }); return; }
    setEstimate({ state: "loading" });
    try {
      const data = await estimatePrice({ title: title.trim(), category, brand: brand.trim() || null, condition });
      setEstimate({ state: "ready", data, key: estimateKey });
    } catch (e) {
      setEstimate({ state: "error", message: apiErrorMessage(e, "estimate") });
    }
  }

  // 危険物チェック：商品名・説明文の入力を終えたとき（欄から離れたとき）と、説明文の下書きを入れたときに BE へ確認する。
  // 警告するかは BE の status だけで決め、FE では判定しない。エラーや判定不能を警告として扱わず、出品も止めない。
  function checkHazard(rawTitle: string, rawDescription: string) {
    const t = rawTitle.trim();
    const d = rawDescription.trim();
    const key = t + "\n" + d;
    // API契約の入力範囲（商品名1〜120文字・説明1〜4,000文字）を満たすときだけ送る
    if (locked || !t || !d || t.length > 120 || d.length > 4000) return;
    if (hazardRun.current?.key === key) return;
    hazardRun.current?.controller.abort();
    const controller = new AbortController();
    hazardRun.current = { key, controller };
    setHazard({ state: "idle" });
    checkListingHazard({ title: t, description: d }, controller.signal)
      .then((r) => {
        if (controller.signal.aborted) return;
        setHazard(r.status === "warning" && r.warning?.reason ? { state: "warning", key, reason: r.warning.reason } : { state: "idle" });
      })
      .catch((e) => {
        if (controller.signal.aborted) return;
        // 次に同じ入力で欄から離れたときに再確認できるようにする
        hazardRun.current = null;
        setHazard({ state: "failed", key, message: hazardErrorText(e) });
      });
  }
  useEffect(() => () => hazardRun.current?.controller.abort(), []);

  async function makeDescription() {
    if (!title.trim()) { setDescriptionState({ state: "error", message: "先に商品名を入力してください。" }); return; }
    setDescriptionState({ state: "loading" });
    const key = descriptionKey;
    try {
      const r = await generateDescription({ title: title.trim(), category, condition, brand: brand.trim() || null, notes: notes.trim() || null });
      setDescription(r.description);
      setDescriptionState({ state: "ready", key, model: r.model });
      checkHazard(title, r.description);
    } catch (e) {
      setDescriptionState({ state: "error", message: apiErrorMessage(e, "generate") });
    }
  }

  function choosePhoto(f?: File) {
    setPhotoError(null);
    if (!f) { setPhoto(null); return; }
    if (!PHOTO_TYPES.includes(f.type)) { setPhotoError("JPEG・PNG・WebP画像を選んでください。"); return; }
    if (f.size > MAX_PHOTO) { setPhotoError("画像は5MB以下にしてください。"); return; }
    setPhoto(f);
  }

  function validate() {
    if (!title.trim()) return "商品名を入力してください。";
    if (title.trim().length > 120) return "商品名は120文字以内にしてください。";
    if (!description.trim()) return "商品説明を入力してください。";
    if (description.trim().length > 4000) return "説明は4000文字以内にしてください。";
    if (brand.trim().length > 80) return "ブランドは80文字以内にしてください。";
    if (methods.length === 0) return "受け渡し方法を1つ以上選んでください。";
    if (!/^\d+$/.test(normalizedPrice) || Number(normalizedPrice) < 1 || Number(normalizedPrice) > MAX_PRICE) return "販売価格は1円以上の整数で入力してください。";
    return null;
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (sold) return;
    const problem = validate();
    if (problem) { setError(problem); return; }
    setPrice(normalizedPrice);
    setSubmitting(true);
    setError(null);
    try {
      const image_url = photo ? await uploadProductPhoto(photo) : keepImage;
      // 受け渡し方法は選択肢の順にそろえて送る
      const delivery_methods = DELIVERY_METHODS.filter((m) => methods.includes(m));
      const fields = { title: title.trim(), description: description.trim(), category, brand: brand.trim() || null, condition, price_yen: Number(normalizedPrice), image_url };
      if (product) {
        // 変更した項目だけを送る
        const changes: ProductUpdate = {};
        (Object.keys(fields) as (keyof typeof fields)[]).forEach((key) => {
          if (fields[key] !== product[key]) (changes as Record<string, unknown>)[key] = fields[key];
        });
        const before = DELIVERY_METHODS.filter((m) => (product.delivery_methods ?? []).includes(m));
        if (before.join() !== delivery_methods.join()) changes.delivery_methods = delivery_methods;
        if (Object.keys(changes).length === 0) { setSubmitting(false); setError("変更された項目がありません。"); return; }
        onSaved(await updateProduct(product.id, changes));
      } else {
        onSaved(await createProduct({ ...fields, delivery_methods }));
      }
    } catch (err) {
      setError(apiErrorMessage(err, editing ? "update" : "create") + (photo ? " 写真保存の設定も確認してください。" : ""));
      setSubmitting(false);
    }
  }

  const shownImage = preview ?? keepImage;

  return (
    <section className="listing-page" aria-labelledby="listing-title">
      <button className="listing-back" type="button" onClick={onClose}>← {editing ? "自分の出品へ戻る" : "商品一覧へ戻る"}</button>
      <div className="listing-page-heading">
        <h1 id="listing-title">{editing ? "出品した商品を編集" : "商品を出品する"}</h1>
        {sold && <p className="form-error" role="alert">売り切れた商品は編集できません。</p>}
      </div>
      <form className="listing-form" onSubmit={submit} noValidate>
        <div className="listing-form-main">
          <label className="photo-picker">
            <span className="form-label">商品写真</span>
            {shownImage
              ? <img className="photo-preview" src={shownImage} alt="選択した商品の写真" />
              : <span className="photo-drop"><b aria-hidden="true">＋</b><span>写真を選択</span><small>JPEG・PNG・WebP、5MB以下</small></span>}
            <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => choosePhoto(e.target.files?.[0])} disabled={locked} />
          </label>
          {photoError && <p className="form-error" role="alert">{photoError}</p>}
          {(photo || keepImage) && !locked && <button className="photo-remove" type="button" onClick={() => { setPhoto(null); setKeepImage(null); }}>写真を削除</button>}

          <label className="listing-field"><span className="form-label">商品名</span>
            <input value={title} onChange={(e) => setTitle(e.target.value)} onBlur={() => checkHazard(title, description)} maxLength={120} placeholder="例：統計学入門" disabled={locked} />
          </label>
          <div className="form-row">
            <label className="listing-field"><span className="form-label">カテゴリ</span>
              <select value={category} onChange={(e) => setCategory(e.target.value)} disabled={locked}>
                {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
                {!(CATEGORIES as readonly string[]).includes(category) && <option>{category}</option>}
              </select>
            </label>
            <label className="listing-field"><span className="form-label">商品の状態</span>
              <select value={condition} onChange={(e) => setCondition(e.target.value as Condition)} disabled={locked}>
                {(Object.keys(CONDITION_LABELS) as Condition[]).map((k) => <option key={k} value={k}>{CONDITION_LABELS[k]}</option>)}
              </select>
            </label>
          </div>
          <label className="listing-field"><span className="form-label">ブランド <small>任意</small></span>
            <input value={brand} onChange={(e) => setBrand(e.target.value)} maxLength={80} placeholder="例：CASIO" disabled={locked} />
          </label>
          <label className="listing-field"><span className="form-label">商品説明</span>
            <textarea value={description} onChange={(e) => setDescription(e.target.value)} onBlur={() => checkHazard(title, description)} maxLength={4000} rows={5} placeholder="商品の状態や付属品などを入力してください" disabled={locked} />
          </label>
          {/* 危険物の可能性を BE が検知したときだけ、BE の理由を赤字で示す（出品は続けられる）。今の入力に対する結果だけを出す */}
          {hazard.state === "warning" && hazard.key === hazardKey && <p className="form-error" role="alert">{hazard.reason}</p>}
          {hazard.state === "failed" && hazard.key === hazardKey && <small className="field-help">{hazard.message}</small>}

          <fieldset className="method-picker" disabled={locked}>
            <legend className="form-label">受け渡し方法 <small>複数選べます</small></legend>
            {DELIVERY_METHODS.map((m) => (
              <label key={m} className="method-option">
                <input type="checkbox" checked={methods.includes(m)}
                  onChange={(e) => setMethods((cur) => e.target.checked ? [...cur, m] : cur.filter((x) => x !== m))} />
                <span><strong>{DELIVERY_METHOD_LABELS[m]}</strong>
                  <small>{METHOD_FEES[m].sellerNote}</small></span>
              </label>
            ))}
            <small className="method-note">販売手数料として価格の10%が受取額から差し引かれます。購入者が希望した方法から、承認時に1つを選びます。配送・決済・送金はすべて模擬で、実際には行われません。</small>
            {audience && !product && <small className="method-note">{audience}</small>}
          </fieldset>

          <section className="listing-ai-box">
            <div className="estimate-head">
              <strong>Geminiで説明文を作る</strong>
              <button type="button" className="header-link" onClick={makeDescription} disabled={locked || descriptionState.state === "loading"}>
                {descriptionState.state === "loading" ? "生成中…" : "下書きを生成"}
              </button>
            </div>
            <label className="listing-field"><span className="form-label">説明に含めるメモ <small>任意</small></span>
              <textarea value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={1000} rows={2} placeholder="例：ケース付き、数ページに書き込みあり" disabled={locked} />
            </label>
            {descriptionState.state === "error" && <p className="form-error">{descriptionState.message}</p>}
            {descriptionState.state === "ready" && <small>Gemini（{descriptionState.model}）の案です。内容を確認して編集してください。</small>}
            {descriptionState.state === "ready" && descriptionState.key !== descriptionKey && <small>商品情報が変わりました。必要なら作り直してください。</small>}
          </section>
        </div>

        {/* 広い画面では、販売価格・参考価格・出品ボタンの一式がスクロールに追従する */}
        <aside className="listing-form-side">
          <label className="listing-field"><span className="form-label">販売価格（円）</span>
            <input
              type="text"
              inputMode="numeric"
              autoComplete="off"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              onBlur={() => setPrice((p) => normalizePrice(p))}
              placeholder="例：1500"
              aria-invalid={priceLooksWrong}
              disabled={locked}
            />
          </label>
          {priceLooksWrong && <p className="form-error">数字だけで入力してください（全角数字も使えます）。</p>}
          <section className="listing-ai-box price-estimate">
            <div className="estimate-head">
              <strong>参考価格</strong>
              <button type="button" className="header-link" onClick={getEstimate} disabled={locked || estimate.state === "loading"}>
                {estimate.state === "loading" ? "計算中…" : estimate.state === "ready" ? "再計算" : "価格を予測"}
              </button>
            </div>
            {estimate.state === "idle" && <small>商品情報から機械学習モデルが価格の目安を予測します。</small>}
            {estimate.state === "error" && <p className="form-error">{estimate.message}</p>}
            {estimate.state === "ready" && <>
              <span className="ml-badge">教師あり学習</span>
              <strong className="estimate-price">¥{yen(estimate.data.estimated_price_yen)}</strong>
              <small>参考範囲：¥{yen(estimate.data.range_low_yen)}〜¥{yen(estimate.data.range_high_yen)}</small>
              <small>架空の参考データによる目安です。販売価格を保証しません。</small>
              {estimate.key !== estimateKey && <small>入力が変わりました。再計算してください。</small>}
              <button type="button" className="inline-link" onClick={() => setPrice(String(estimate.data.estimated_price_yen))} disabled={locked}>参考価格を入力</button>
            </>}
          </section>
          {error && <p className="form-error" role="alert">{error}</p>}
          <button type="submit" className="market-submit" disabled={locked}>
            {submitting ? (editing ? "保存しています…" : "出品しています…") : editing ? "変更を保存する" : "出品する"}
          </button>
        </aside>
      </form>
    </section>
  );
}
