import { apiRequest } from "./client";
import type { DeliveryMethod } from "./trades";
export type Condition="like_new"|"good"|"fair";
export type ProductStatus="available"|"sold";
export type HazardWarning={code:"weapon_like_blade"|"damaged_battery"|"hazardous_material";reason:string};
export type Product={id:number;seller_uid:string;
  /** サーバーが設定する公開範囲。開発者の出品は is_global=true（全大学向け） */
  university_id?:number|null;is_global?:boolean;title:string;description:string;category:string;brand:string|null;condition:Condition;price_yen:number;image_url:string|null;hazard_warning?:HazardWarning;
  /** 出品者が対応する受け取り方法（API契約: 1〜3件、重複なし）。古いAPIの応答では欠けることがある */
  delivery_methods?:DeliveryMethod[];status:ProductStatus;created_at:string;updated_at:string};
export type ProductCreate={title:string;description:string;category:string;brand?:string|null;condition:Condition;price_yen:number;image_url?:string|null;delivery_methods:DeliveryMethod[]};
export type PriceEstimateInput={title:string;category:string;brand?:string|null;condition:Condition};
export type PriceEstimate={estimated_price_yen:number;range_low_yen:number;range_high_yen:number;model_version:string;category_seen:boolean};
export type SimilarProducts={product_id:number;method:"cluster"|"category_fallback"|"none";model_version:string|null;items:Product[]};
// Cloud Run のスケールダウン後の起動時間を考慮し、一覧取得は30秒まで待つ。
export function listProducts(signal?:AbortSignal){return apiRequest<Product[]>("/api/v1/products?limit=100",{signal,auth:true,timeoutMs:30000});}
export function getProduct(id:number,signal?:AbortSignal){return apiRequest<Product>("/api/v1/products/"+id,{signal,auth:true});}
export function createProduct(body:ProductCreate){return apiRequest<Product>("/api/v1/products",{method:"POST",body,auth:true});}
// 即時購入（POST /products/{id}/purchase）は廃止。購入は api/trades.ts の購入依頼を使う。
export function estimatePrice(body:PriceEstimateInput,signal?:AbortSignal){return apiRequest<PriceEstimate>("/api/v1/ml/price-estimate",{method:"POST",body,signal});}
export function getSimilarProducts(id:number,signal?:AbortSignal){return apiRequest<SimilarProducts>("/api/v1/ml/similar-products?product_id="+id+"&limit=6",{signal,auth:true});}
export type DescriptionGenerateInput={title:string;category:string;condition:Condition;brand?:string|null;notes?:string|null};
export type GeneratedDescription={description:string;model:string};
export function generateDescription(body:DescriptionGenerateInput){return apiRequest<GeneratedDescription>("/api/v1/ai/generate-description",{method:"POST",body,auth:true,timeoutMs:45000});}
/** 出品前の危険物チェック（API契約「出品前の危険物チェック」）。商品名と説明文だけを送る。警告は status="warning" のときだけ */
export type HazardCheckInput={title:string;description:string};
export type HazardCheck={status:"warning"|"no_warning"|"inconclusive";warning:{code:"weapon_like_blade"|"damaged_battery"|"hazardous_material";reason:string}|null};
export function checkListingHazard(body:HazardCheckInput,signal?:AbortSignal){return apiRequest<HazardCheck>("/api/v1/ai/check-listing-hazard",{method:"POST",body,auth:true,signal,timeoutMs:20000});}

// ---- 自分の出品の編集・お気に入り（API契約: PATCH /products/{id}, /me/favorites, PUT・DELETE /products/{id}/favorite） ----
/** 変更した項目だけを送る。出品者かどうかはバックエンドが判定する。 */
export type ProductUpdate = Partial<Pick<Product, "title" | "description" | "category" | "brand" | "condition" | "price_yen" | "image_url" | "delivery_methods">>;
export function updateProduct(id: number, body: ProductUpdate) {
  return apiRequest<Product>("/api/v1/products/" + id, { method: "PATCH", body, auth: true });
}

/** 販売中の商品を出品者本人が取り下げる。成功時は 204。 */
export function withdrawProduct(id: number) {
  return apiRequest<null>("/api/v1/products/" + id + "/withdraw", { method: "POST", auth: true });
}

/**
 * お気に入りのモノ（自分以外の出品だけ。登録日時の新しい順）。
 * 一覧の各カードでハートの状態を出すため、最後のページまで続けて取得する。
 */
export async function listFavorites(signal?: AbortSignal): Promise<Product[]> {
  return fetchAllPages<Product>("/api/v1/me/favorites", signal);
}

/** limit=100 で、返った件数が100未満になるまで取得する（上限 1,000 件） */
export async function fetchAllPages<T>(path: string, signal?: AbortSignal): Promise<T[]> {
  const all: T[] = [];
  for (let offset = 0; offset < 1000; offset += 100) {
    const page = await apiRequest<T[]>(`${path}?limit=100&offset=${offset}`, { auth: true, signal });
    all.push(...page);
    if (page.length < 100) break;
  }
  return all;
}
export function addFavorite(id: number) {
  return apiRequest<unknown>("/api/v1/products/" + id + "/favorite", { method: "PUT", auth: true });
}
export function removeFavorite(id: number) {
  return apiRequest<unknown>("/api/v1/products/" + id + "/favorite", { method: "DELETE", auth: true });
}
