// 本人の出品一覧・購入履歴（API契約: GET /api/v1/me/products, /api/v1/me/skills, /api/v1/me/purchases）。
// いずれも認証必須。limit・offset でページ分割し、返った件数が limit 未満なら末尾。
import { apiRequest } from "./client";
import type { Product } from "./marketplace";
import type { PriceType, SkillStatus } from "./skills";

/** 購入履歴の1件。価格・日時は購入記録の値、product は結合した商品の現在値。 */
export type PurchaseHistoryItem = {
  id: number;
  product_id: number;
  price_yen: number;
  purchased_at: string;
  /** 保存済みの模擬購入が成立したことを表す。配送・受け渡しの進捗ではない。 */
  status: "purchased";
  product: { id: number; title: string; image_url: string | null };
};

/** 本人のスキル出品の1件（作成日時の降順、同時刻は ID の降順）。 */
export type MySkillItem = {
  id: number;
  title: string;
  image_path: string | null;
  price_type: PriceType;
  price_yen: number | null;
  created_at: string;
  status: SkillStatus;
  /** 返答待ち・承諾済みの依頼が1件でもあれば true。取得後に変わることがあるので、編集時の 409 も別に扱う。 */
  has_active_requests: boolean;
};

export const HISTORY_PAGE_SIZE = 20;

function page(limit: number, offset: number) {
  return "?limit=" + limit + "&offset=" + offset;
}

export function listMyProducts(offset: number, signal?: AbortSignal) {
  return apiRequest<Product[]>("/api/v1/me/products" + page(HISTORY_PAGE_SIZE, offset), { auth: true, signal, timeoutMs: 30000 });
}

export function listMySkills(offset: number, signal?: AbortSignal) {
  return apiRequest<MySkillItem[]>("/api/v1/me/skills" + page(HISTORY_PAGE_SIZE, offset), { auth: true, signal, timeoutMs: 30000 });
}

export function listMyPurchases(offset: number, signal?: AbortSignal) {
  return apiRequest<PurchaseHistoryItem[]>("/api/v1/me/purchases" + page(HISTORY_PAGE_SIZE, offset), { auth: true, signal, timeoutMs: 30000 });
}
