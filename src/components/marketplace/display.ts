// 商品の見た目（ラベル・アイコン・色）。API の値を画面用に変換する。
import type { Condition, Product } from "../../api/marketplace";
import type { DeliveryMode, PriceType, Skill, SkillRequestStatus } from "../../api/skills";

/** 価格予測モデルの学習データと同じカテゴリ名（backend app/ml/reference_products.csv） */
export const CATEGORIES = ["教科書・参考書", "電卓・文具", "PC周辺機器", "実験・製図用品"] as const;

export const CONDITION_LABELS: Record<Condition, string> = {
  like_new: "美品",
  good: "良好",
  fair: "使用感あり",
};

const CATEGORY_ART: Record<string, { mark: string; color: string }> = {
  "教科書・参考書": { mark: "📘", color: "blue" },
  "電卓・文具": { mark: "🧮", color: "mint" },
  "PC周辺機器": { mark: "🔌", color: "orange" },
  "実験・製図用品": { mark: "📐", color: "lavender" },
};

export function productArt(product: Pick<Product, "category">) {
  return CATEGORY_ART[product.category] ?? { mark: "📦", color: "yellow" };
}

export function yen(value: number) {
  return new Intl.NumberFormat("ja-JP").format(value);
}

// ---- スキル ----

/** 大学生活に合わせたスキルのカテゴリ（仮。バックエンドと確定させる） */
export const SKILL_CATEGORIES = ["学習サポート", "プログラミング", "デザイン・制作", "動画・写真", "語学", "相談・アドバイス", "その他"] as const;

export const DELIVERY_LABELS: Record<DeliveryMode, string> = {
  online: "オンライン",
  on_campus: "学内で対面",
  both: "オンライン・学内対面",
};

export const PRICE_TYPE_LABELS: Record<PriceType, string> = {
  fixed: "固定料金",
  hourly: "1時間あたり",
  quote: "見積もり相談",
};

/**
 * カードで料金の種類を区別する短いラベル。
 * 時間単価は価格欄の「/ 時間」、見積もり相談は「見積もり相談」で区別できるので、重ねて表示しない。
 */
export const SKILL_PRICE_KIND: Record<PriceType, string | null> = {
  fixed: "固定料金",
  hourly: null,
  quote: null,
};

/** スキル出品の掲載状態。API が返す値だけを表示用の言葉にする（知らない値はそのまま出す）。 */
export const SKILL_STATUS_LABELS: Partial<Record<string, string>> = {
  active: "掲載中",
};

export const REQUEST_STATUS_LABELS: Record<SkillRequestStatus, string> = {
  requested: "返答待ち",
  accepted: "承諾済み",
  declined: "辞退",
  completed: "完了",
  cancelled: "取消",
};

export function skillPrice(skill: Pick<Skill, "price_type" | "price_yen">) {
  if (skill.price_type === "quote" || skill.price_yen == null) return "見積もり相談";
  return "¥" + yen(skill.price_yen) + (skill.price_type === "hourly" ? " / 時間" : "");
}

/**
 * 価格欄の入力を半角数字にそろえる。
 * 日本語入力がオンだと「１５００」のような全角数字が入るため、消さずに半角へ変換する。
 * カンマ・空白・「円」「¥」は取り除く。
 */
export function normalizePrice(raw: string) {
  return raw
    .replace(/[０-９]/g, (d) => String.fromCharCode(d.charCodeAt(0) - 0xfee0))
    .replace(/[,，、\s\u3000円¥￥]/g, "");
}
