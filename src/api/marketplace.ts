// hackathon-ai-backend の実装（app/products.py, app/ml/routes.py）に合わせた型と呼び出し。
import { apiRequest } from "./client";

export type Condition = "like_new" | "good" | "fair";
export type ProductStatus = "available" | "sold";

export type Product = {
  id: number;
  seller_uid: string;
  title: string;
  description: string;
  category: string;
  brand: string | null;
  condition: Condition;
  price_yen: number;
  image_url: string | null;
  status: ProductStatus;
  created_at: string;
  updated_at: string;
};

export type ProductCreate = {
  title: string;
  description: string;
  category: string;
  brand?: string | null;
  condition: Condition;
  price_yen: number;
};

export type Purchase = {
  id: number;
  product_id: number;
  buyer_uid: string;
  price_yen: number;
  purchased_at: string;
};

export type PriceEstimateInput = {
  title: string;
  category: string;
  brand?: string | null;
  condition: Condition;
};

export type PriceEstimate = {
  estimated_price_yen: number;
  range_low_yen: number;
  range_high_yen: number;
  model_version: string;
  category_seen: boolean;
};

export type SimilarProducts = {
  product_id: number;
  method: "cluster" | "category_fallback" | "none";
  model_version: string | null;
  items: Product[];
};

export function listProducts(signal?: AbortSignal) {
  return apiRequest<Product[]>("/api/v1/products?limit=100", { signal });
}

export function getProduct(id: number, signal?: AbortSignal) {
  return apiRequest<Product>(`/api/v1/products/${id}`, { signal });
}

export function createProduct(body: ProductCreate) {
  return apiRequest<Product>("/api/v1/products", { method: "POST", body, auth: true });
}

export function purchaseProduct(id: number) {
  return apiRequest<Purchase>(`/api/v1/products/${id}/purchase`, { method: "POST", body: {}, auth: true });
}

export function estimatePrice(body: PriceEstimateInput, signal?: AbortSignal) {
  return apiRequest<PriceEstimate>("/api/v1/ml/price-estimate", { method: "POST", body, signal });
}

export function getSimilarProducts(id: number, signal?: AbortSignal) {
  return apiRequest<SimilarProducts>(`/api/v1/ml/similar-products?product_id=${id}&limit=6`, { signal });
}


export type DescriptionGenerateInput = {
  title: string;
  category: string;
  condition: Condition;
  brand?: string | null;
  notes?: string | null;
};

export type GeneratedDescription = {
  description: string;
  model: string;
};

export function generateDescription(body: DescriptionGenerateInput) {
  return apiRequest<GeneratedDescription>("/api/v1/ai/generate-description", {
    method: "POST",
    body,
    auth: true,
    timeoutMs: 45000,
  });
}
