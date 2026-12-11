import { apiRequest } from "./client";
import type { DeliveryMethod } from "./trades";
export type Condition="like_new"|"good"|"fair";
export type ProductStatus="available"|"sold";
export type Product={id:number;seller_uid:string;title:string;description:string;category:string;brand:string|null;condition:Condition;price_yen:number;image_url:string|null;
  /** 出品者が対応する受け取り方法（API契約: 1〜3件、重複なし）。古いAPIの応答では欠けることがある */
  delivery_methods?:DeliveryMethod[];status:ProductStatus;created_at:string;updated_at:string};
export type ProductCreate={title:string;description:string;category:string;brand?:string|null;condition:Condition;price_yen:number;image_url?:string|null;delivery_methods:DeliveryMethod[]};
export type PriceEstimateInput={title:string;category:string;brand?:string|null;condition:Condition};
export type PriceEstimate={estimated_price_yen:number;range_low_yen:number;range_high_yen:number;model_version:string;category_seen:boolean};
export type SimilarProducts={product_id:number;method:"cluster"|"category_fallback"|"none";model_version:string|null;items:Product[]};
// Cloud Run のスケールダウン後の起動時間を考慮し、一覧取得は30秒まで待つ。
export function listProducts(signal?:AbortSignal){return apiRequest<Product[]>("/api/v1/products?limit=100",{signal,timeoutMs:30000});}
export function getProduct(id:number,signal?:AbortSignal){return apiRequest<Product>("/api/v1/products/"+id,{signal});}
export function createProduct(body:ProductCreate){return apiRequest<Product>("/api/v1/products",{method:"POST",body,auth:true});}
// 即時購入（POST /products/{id}/purchase）は廃止。購入は api/trades.ts の購入依頼を使う。
export function estimatePrice(body:PriceEstimateInput,signal?:AbortSignal){return apiRequest<PriceEstimate>("/api/v1/ml/price-estimate",{method:"POST",body,signal});}
export function getSimilarProducts(id:number,signal?:AbortSignal){return apiRequest<SimilarProducts>("/api/v1/ml/similar-products?product_id="+id+"&limit=6",{signal});}
export type DescriptionGenerateInput={title:string;category:string;condition:Condition;brand?:string|null;notes?:string|null};
export type GeneratedDescription={description:string;model:string};
export function generateDescription(body:DescriptionGenerateInput){return apiRequest<GeneratedDescription>("/api/v1/ai/generate-description",{method:"POST",body,auth:true,timeoutMs:45000});}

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
 * お気に入り一覧。応答の形がまだ確定していないため、
 * 「商品の配列」「{ items: 商品[] }」「{ product: 商品 }[]」のどれでも商品の配列にそろえる。
 */
export async function listFavorites(signal?: AbortSignal): Promise<Product[]> {
  const data = await apiRequest<unknown>("/api/v1/me/favorites", { auth: true, signal });
  const rows = Array.isArray(data) ? data : data && typeof data === "object" && Array.isArray((data as { items?: unknown }).items) ? (data as { items: unknown[] }).items : [];
  return rows
    .map((row) => (row && typeof row === "object" && "product" in row ? (row as { product: unknown }).product : row))
    .filter((row): row is Product => !!row && typeof row === "object" && typeof (row as Product).id === "number" && typeof (row as Product).title === "string");
}
export function addFavorite(id: number) {
  return apiRequest<unknown>("/api/v1/products/" + id + "/favorite", { method: "PUT", auth: true });
}
export function removeFavorite(id: number) {
  return apiRequest<unknown>("/api/v1/products/" + id + "/favorite", { method: "DELETE", auth: true });
}
