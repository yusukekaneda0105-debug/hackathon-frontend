import { FormEvent, useState } from "react";
import { apiErrorMessage } from "../../api/client";
import { createProduct, estimatePrice, type Condition, type PriceEstimate, type Product } from "../../api/marketplace";
import { CATEGORIES, CONDITION_LABELS, yen } from "./display";

type Props = {
  onClose: () => void;
  onCreated: (product: Product) => void;
};

type EstimateState =
  | { state: "idle" }
  | { state: "loading" }
  | { state: "ready"; data: PriceEstimate; key: string }
  | { state: "error"; message: string };

const MAX_PRICE = 2_147_483_647;

export default function ListingDialog({ onClose, onCreated }: Props) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState<string>(CATEGORIES[0]);
  const [brand, setBrand] = useState("");
  const [condition, setCondition] = useState<Condition>("good");
  const [price, setPrice] = useState("");
  const [estimate, setEstimate] = useState<EstimateState>({ state: "idle" });
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // 予測に使った入力が変わったら「古い予測」と分かるようにする
  const estimateKey = [title.trim(), category, brand.trim(), condition].join("|");
  const estimateIsStale = estimate.state === "ready" && estimate.key !== estimateKey;

  async function handleEstimate() {
    if (!title.trim()) {
      setEstimate({ state: "error", message: "価格の目安を出すには、先に商品名を入力してください。" });
      return;
    }
    setEstimate({ state: "loading" });
    try {
      const data = await estimatePrice({ title: title.trim(), category, brand: brand.trim() || null, condition });
      setEstimate({ state: "ready", data, key: estimateKey });
    } catch (err) {
      setEstimate({ state: "error", message: apiErrorMessage(err, "estimate") });
    }
  }

  function validate(): string | null {
    if (!title.trim()) return "商品名を入力してください。";
    if (title.trim().length > 120) return "商品名は120文字以内にしてください。";
    if (!description.trim()) return "商品の説明を入力してください。";
    if (description.trim().length > 4000) return "説明は4000文字以内にしてください。";
    if (brand.trim().length > 80) return "ブランドは80文字以内にしてください。";
    if (!/^\d+$/.test(price.trim())) return "希望価格は1円以上の整数で入力してください。";
    const value = Number(price.trim());
    if (value < 1 || value > MAX_PRICE) return "希望価格は1円以上の整数で入力してください。";
    return null;
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const problem = validate();
    if (problem) { setError(problem); return; }
    setError(null);
    setSubmitting(true);
    try {
      const created = await createProduct({
        title: title.trim(),
        description: description.trim(),
        category,
        brand: brand.trim() || null,
        condition,
        price_yen: Number(price.trim()),
      });
      onCreated(created);
    } catch (err) {
      setError(apiErrorMessage(err, "create"));
      setSubmitting(false);
    }
  }

  return (
    <div className="modal-backdrop" onClick={() => !submitting && onClose()} role="presentation">
      <section className="auth-modal listing-modal" role="dialog" aria-modal="true" aria-labelledby="listing-title" onClick={(event) => event.stopPropagation()}>
        <button className="modal-close" aria-label="閉じる" onClick={onClose} disabled={submitting}>×</button>
        <span className="section-kicker">NEW LISTING</span>
        <h2 id="listing-title">商品を出品する</h2>

        <form className="auth-form" onSubmit={handleSubmit} noValidate>
          <label><span>商品名</span>
            <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} placeholder="例：統計学入門" disabled={submitting} autoFocus />
          </label>
          <div className="form-row">
            <label><span>カテゴリ</span>
              <select value={category} onChange={(e) => setCategory(e.target.value)} disabled={submitting}>
                {CATEGORIES.map((item) => <option key={item} value={item}>{item}</option>)}
              </select>
            </label>
            <label><span>状態</span>
              <select value={condition} onChange={(e) => setCondition(e.target.value as Condition)} disabled={submitting}>
                {(Object.keys(CONDITION_LABELS) as Condition[]).map((key) => <option key={key} value={key}>{CONDITION_LABELS[key]}</option>)}
              </select>
            </label>
          </div>
          <label><span>ブランド<small>（任意）</small></span>
            <input value={brand} onChange={(e) => setBrand(e.target.value)} maxLength={80} placeholder="例：CASIO" disabled={submitting} />
          </label>
          <label><span>説明</span>
            <textarea value={description} onChange={(e) => setDescription(e.target.value)} maxLength={4000} rows={3} placeholder="書き込みの有無、付属品など" disabled={submitting} />
          </label>

          <div className="estimate-box" aria-live="polite">
            <div className="estimate-head">
              <span>参考価格の目安 <span className="ml-badge">教師あり学習</span></span>
              <button type="button" className="header-link" onClick={handleEstimate} disabled={submitting || estimate.state === "loading"}>
                {estimate.state === "loading" ? "計算中…" : estimate.state === "ready" ? "再計算" : "目安を見る"}
              </button>
            </div>
            {estimate.state === "idle" && <small>商品名・カテゴリ・ブランド・状態を入力して「目安を見る」を押すと、機械学習モデルが中古価格の参考値を返します。希望価格や説明文は使いません。</small>}
            {estimate.state === "loading" && <small className="inline-status"><span className="auth-spinner" aria-hidden="true" />参考価格を計算しています…</small>}
            {estimate.state === "error" && <p className="auth-error" role="alert">参考価格を取得できませんでした。{estimate.message} 目安がなくても出品はできます。</p>}
            {estimate.state === "ready" && <>
              <span className="estimate-label">参考価格</span>
              <strong className="estimate-price">¥{yen(estimate.data.estimated_price_yen)}</strong>
              <small>参考の価格帯：¥{yen(estimate.data.range_low_yen)} 〜 ¥{yen(estimate.data.range_high_yen)}</small>
              {!estimate.data.category_seen && <small className="estimate-warn">このカテゴリは学習データに含まれていないため、目安としての信頼性はさらに低くなります。</small>}
              {estimateIsStale && <small className="estimate-warn">入力が変わりました。「再計算」で目安を更新できます。</small>}
              <small className="ml-footnote">これは参考値で、売れる価格を保証するものではありません。モデル（{estimate.data.model_version}）は、手作業で作成した少数の架空の参考データで学習しており、実際の取引データは使っていません。希望価格は自由に決められます。</small>
              <button type="button" className="inline-link" onClick={() => setPrice(String(estimate.data.estimated_price_yen))} disabled={submitting}>この参考価格を希望価格に入れる</button>
            </>}
          </div>

          <label><span>希望価格（円）</span>
            <input inputMode="numeric" value={price} onChange={(e) => setPrice(e.target.value.replace(/[^\d]/g, ""))} placeholder="例：1500" disabled={submitting} />
          </label>

          {error && <p className="auth-error" role="alert">{error}</p>}
          <button type="submit" className="modal-primary" disabled={submitting}>{submitting ? "出品しています…" : "出品する"}</button>
        </form>
      </section>
    </div>
  );
}
