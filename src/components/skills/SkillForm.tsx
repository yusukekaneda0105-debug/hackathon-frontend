import { FormEvent, useState } from "react";
import { apiErrorMessage } from "../../api/client";
import { createSkill, type DeliveryMode, type PriceType, type Skill } from "../../api/skills";
import { DELIVERY_LABELS, PRICE_TYPE_LABELS, SKILL_CATEGORIES, normalizePrice } from "../marketplace/display";

type Props = {
  onClose: () => void;
  onCreated: (skill: Skill) => void;
};

const MAX_PRICE = 2147483647;

/** スキルの出品フォーム。モノと違い、価格予測は使わない（料金は出品者が決める）。 */
export default function SkillForm({ onClose, onCreated }: Props) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState<string>(SKILL_CATEGORIES[0]);
  const [deliveryMode, setDeliveryMode] = useState<DeliveryMode>("online");
  const [priceType, setPriceType] = useState<PriceType>("fixed");
  const [price, setPrice] = useState("");
  const [duration, setDuration] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const needsPrice = priceType !== "quote";

  function validate() {
    if (!title.trim()) return "タイトルを入力してください。";
    if (title.trim().length > 120) return "タイトルは120文字以内にしてください。";
    if (!description.trim()) return "内容を入力してください。";
    if (description.trim().length > 4000) return "内容は4000文字以内にしてください。";
    const p = normalizePrice(price);
    if (needsPrice && (!/^\d+$/.test(p) || Number(p) < 1 || Number(p) > MAX_PRICE)) return "料金は1円以上の整数で入力してください。";
    const d = normalizePrice(duration);
    if (d && (!/^\d+$/.test(d) || Number(d) < 1 || Number(d) > 1440)) return "目安の時間は1〜1440分の整数で入力してください。";
    return null;
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    const problem = validate();
    if (problem) { setError(problem); return; }
    setSubmitting(true);
    setError(null);
    const d = normalizePrice(duration);
    try {
      const skill = await createSkill({
        title: title.trim(),
        description: description.trim(),
        category,
        delivery_mode: deliveryMode,
        price_type: priceType,
        price_yen: needsPrice ? Number(normalizePrice(price)) : null,
        duration_minutes: d ? Number(d) : null,
      });
      onCreated(skill);
    } catch (err) {
      setError(apiErrorMessage(err, "skillCreate"));
      setSubmitting(false);
    }
  }

  return (
    <section className="listing-page" aria-labelledby="skill-form-title">
      <button className="listing-back" type="button" onClick={onClose}>← スキル一覧へ戻る</button>
      <div className="listing-page-heading"><h1 id="skill-form-title">スキルを出品する</h1></div>
      <form className="listing-form" onSubmit={submit} noValidate>
        <div className="listing-form-main">
          <label className="listing-field"><span className="form-label">タイトル</span>
            <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} placeholder="例：Pythonの基礎を1対1で教えます" disabled={submitting} />
          </label>
          <div className="form-row">
            <label className="listing-field"><span className="form-label">カテゴリ</span>
              <select value={category} onChange={(e) => setCategory(e.target.value)} disabled={submitting}>
                {SKILL_CATEGORIES.map((c) => <option key={c}>{c}</option>)}
              </select>
            </label>
            <label className="listing-field"><span className="form-label">提供方法</span>
              <select value={deliveryMode} onChange={(e) => setDeliveryMode(e.target.value as DeliveryMode)} disabled={submitting}>
                {(Object.keys(DELIVERY_LABELS) as DeliveryMode[]).map((k) => <option key={k} value={k}>{DELIVERY_LABELS[k]}</option>)}
              </select>
            </label>
          </div>
          <label className="listing-field"><span className="form-label">内容</span>
            <textarea value={description} onChange={(e) => setDescription(e.target.value)} maxLength={4000} rows={8}
              placeholder="提供できること、対象（学年・レベル）、進め方、準備してほしいものなど" disabled={submitting} />
          </label>
          <p className="form-note">課題・レポート・試験の代行など、学業上の不正につながる内容は出品しないでください。</p>
        </div>
        <aside className="listing-form-side">
          <fieldset className="listing-field price-type">
            <legend className="form-label">料金の種類</legend>
            {(Object.keys(PRICE_TYPE_LABELS) as PriceType[]).map((k) => (
              <label key={k} className="radio-line">
                <input type="radio" name="price_type" value={k} checked={priceType === k} onChange={() => setPriceType(k)} disabled={submitting} />
                {PRICE_TYPE_LABELS[k]}
              </label>
            ))}
          </fieldset>
          {needsPrice && <label className="listing-field"><span className="form-label">{priceType === "hourly" ? "1時間あたりの料金（円）" : "料金（円）"}</span>
            <input type="text" inputMode="numeric" autoComplete="off" value={price} onChange={(e) => setPrice(e.target.value)}
              onBlur={() => setPrice((p) => normalizePrice(p))} placeholder="例：2000" disabled={submitting} />
          </label>}
          <label className="listing-field"><span className="form-label">目安の時間（分） <small>任意</small></span>
            <input type="text" inputMode="numeric" autoComplete="off" value={duration} onChange={(e) => setDuration(e.target.value)}
              onBlur={() => setDuration((d) => normalizePrice(d))} placeholder="例：60" disabled={submitting} />
          </label>
          <small className="form-note">スキルには価格予測を使いません。料金は内容に合わせて決めてください。決済は発生しません。</small>
          {error && <p className="form-error" role="alert">{error}</p>}
          <button type="submit" className="market-submit" disabled={submitting}>{submitting ? "出品しています…" : "スキルを出品する"}</button>
        </aside>
      </form>
    </section>
  );
}
