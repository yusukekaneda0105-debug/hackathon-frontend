// 商品の見た目（ラベル・アイコン・色）。API の値を画面用に変換する。
import type { Condition, Product } from "../../api/marketplace";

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
