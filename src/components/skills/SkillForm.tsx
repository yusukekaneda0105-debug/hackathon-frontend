import { FormEvent, useEffect, useRef, useState } from "react";
import { apiErrorMessage } from "../../api/client";
import { createSkill, updateSkill, type DeliveryMode, type PriceType, type Skill, type SkillUpdate } from "../../api/skills";
import { uploadSkillPhoto } from "../../firebase/storage";
import { DELIVERY_LABELS, PRICE_TYPE_LABELS, SKILL_CATEGORIES, normalizePrice } from "../marketplace/display";
import SkillPhoto from "./SkillPhoto";

type Props = {
  /** 渡したときは「自分のスキル出品の編集」になる */
  skill?: Skill;
  onClose: () => void;
  onSaved: (skill: Skill) => void;
  /** 戻るボタンの文言（戻り先に合わせる） */
  backLabel?: string;
};

const MAX_PRICE = 2147483647;
const MAX_PHOTO = 5 * 1024 * 1024;
const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"];

/**
 * スキルの出品・編集フォーム。モノと違い、価格予測は使わない（料金は出品者が決める）。
 * 編集では変更した項目だけを送る。依頼の条件や状態はこのフォームでは変わらない。
 */
export default function SkillForm({ skill, onClose, onSaved, backLabel }: Props) {
  const editing = !!skill;
  const [title, setTitle] = useState(skill?.title ?? "");
  const [description, setDescription] = useState(skill?.description ?? "");
  const [category, setCategory] = useState<string>(skill?.category ?? SKILL_CATEGORIES[0]);
  const [deliveryMode, setDeliveryMode] = useState<DeliveryMode>(skill?.delivery_mode ?? "online");
  const [priceType, setPriceType] = useState<PriceType>(skill?.price_type ?? "fixed");
  const [price, setPrice] = useState(skill?.price_yen != null ? String(skill.price_yen) : "");
  const [duration, setDuration] = useState(skill?.duration_minutes != null ? String(skill.duration_minutes) : "");
  const [photo, setPhoto] = useState<File | null>(null);
  const [keepPath, setKeepPath] = useState<string | null>(skill?.image_path ?? null);
  const [preview, setPreview] = useState<string | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  // 同じ写真を再送信のたびにアップロードし直さないよう、アップロード済みのパスを覚えておく
  const uploaded = useRef<{ file: File; path: string } | null>(null);

  const needsPrice = priceType !== "quote";

  useEffect(() => {
    if (!photo) { setPreview(null); return; }
    const url = URL.createObjectURL(photo);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [photo]);

  function choosePhoto(f?: File) {
    setPhotoError(null);
    if (!f) return;
    if (!PHOTO_TYPES.includes(f.type)) { setPhotoError("JPEG・PNG・WebP画像を選んでください。"); return; }
    if (f.size > MAX_PHOTO) { setPhotoError("画像は5MB以下にしてください。"); return; }
    setPhoto(f);
  }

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

  async function photoPath(): Promise<string | null> {
    if (!photo) return keepPath;
    if (uploaded.current?.file === photo) return uploaded.current.path;
    const path = await uploadSkillPhoto(photo);
    uploaded.current = { file: photo, path };
    return path;
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    const problem = validate();
    if (problem) { setError(problem); return; }
    setSubmitting(true);
    setError(null);

    let image_path: string | null;
    try {
      image_path = await photoPath();
    } catch {
      setError("写真を保存できませんでした。スキル写真の保存ルールがまだ反映されていない可能性があります。写真を外すと、写真なしで" + (editing ? "保存" : "出品") + "できます。");
      setSubmitting(false);
      return;
    }

    const d = normalizePrice(duration);
    const fields = {
      title: title.trim(),
      description: description.trim(),
      category,
      delivery_mode: deliveryMode,
      price_type: priceType,
      price_yen: needsPrice ? Number(normalizePrice(price)) : null,
      duration_minutes: d ? Number(d) : null,
      image_path,
    };
    try {
      if (skill) {
        const changes: SkillUpdate = {};
        (Object.keys(fields) as (keyof typeof fields)[]).forEach((key) => {
          if (fields[key] !== (skill[key] ?? null)) (changes as Record<string, unknown>)[key] = fields[key];
        });
        if (Object.keys(changes).length === 0) { setSubmitting(false); setError("変更された項目がありません。"); return; }
        onSaved(await updateSkill(skill.id, changes));
      } else {
        const { image_path: path, ...rest } = fields;
        onSaved(await createSkill(path ? { ...rest, image_path: path } : rest));
      }
    } catch (err) {
      setError(apiErrorMessage(err, editing ? "skillUpdate" : "skillCreate"));
      setSubmitting(false);
    }
  }

  return (
    <section className="listing-page" aria-labelledby="skill-form-title">
      <button className="listing-back" type="button" onClick={onClose}>← {backLabel ?? (editing ? "スキルの詳細へ戻る" : "スキル一覧へ戻る")}</button>
      <div className="listing-page-heading">
        <h1 id="skill-form-title">{editing ? "スキル出品を編集" : "スキルを出品する"}</h1>
        {editing && <p className="form-note">返答待ち・承諾済みの依頼があるあいだは編集できません。編集しても、送信済みの依頼の内容や状態は変わりません。</p>}
      </div>
      <form className="listing-form" onSubmit={submit} noValidate>
        <div className="listing-form-main">
          <label className="photo-picker">
            <span className="form-label">写真 <small>任意・1枚</small></span>
            {preview
              ? <img className="photo-preview" src={preview} alt="選択した写真" />
              : keepPath
                ? <SkillPhoto imagePath={keepPath} signedIn className="photo-preview" />
                : <span className="photo-drop"><b aria-hidden="true">＋</b><span>写真を選択</span><small>JPEG・PNG・WebP、5MB以下</small></span>}
            <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => choosePhoto(e.target.files?.[0])} disabled={submitting} />
          </label>
          {photoError && <p className="form-error" role="alert">{photoError}</p>}
          {(photo || keepPath) && !submitting && <button className="photo-remove" type="button" onClick={() => { setPhoto(null); setKeepPath(null); }}>写真を外す</button>}
          <small className="form-note">写真の保存には、スキル写真用の保存ルールが必要です。保存できない場合は写真なしで出品できます。</small>

          <label className="listing-field"><span className="form-label">タイトル</span>
            <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} placeholder="例：Pythonの基礎を1対1で教えます" disabled={submitting} />
          </label>
          <div className="form-row">
            <label className="listing-field"><span className="form-label">カテゴリ</span>
              <select value={category} onChange={(e) => setCategory(e.target.value)} disabled={submitting}>
                {SKILL_CATEGORIES.map((c) => <option key={c}>{c}</option>)}
                {!(SKILL_CATEGORIES as readonly string[]).includes(category) && <option>{category}</option>}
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
          <button type="submit" className="market-submit" disabled={submitting}>
            {submitting ? (editing ? "保存しています…" : "出品しています…") : editing ? "変更を保存する" : "スキルを出品する"}
          </button>
        </aside>
      </form>
    </section>
  );
}
