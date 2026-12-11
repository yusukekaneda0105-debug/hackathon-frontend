// モノの模擬購入依頼（取引）と、取引中画面で使うスキル依頼一覧の API。
// フィールド名・値はバックエンドの docs/API_CONTRACT.md「モノの模擬購入依頼」に合わせている。
// 決済・送金・実際の配送は行わない（API の応答も simulation: true）。
import { apiRequest } from "./client";
import type { SkillRequest } from "./skills";

export type DeliveryMethod = "campus_meetup" | "campus_box" | "shipping";
export const DELIVERY_METHODS: DeliveryMethod[] = ["campus_meetup", "campus_box", "shipping"];

export type TradeStatus = "pending" | "purchased" | "rejected" | "cancelled";
export type SettlementStatus = "estimated" | "mock_settled" | "none";
export type MockShippingStatus = "mock_label_created" | "mock_in_transit" | "mock_delivered";

export type ShippingDestination = { postal_code: string; address_line: string };
export type ShippingParcel = { weight_grams: number; length_cm: number; width_cm: number; height_cm: number };

/** 受け取り方法ごとの金額内訳（見込額・模擬精算額で同じ形） */
export type Fees = {
  method: DeliveryMethod;
  sales_fee_yen: number;
  buyer_delivery_fee_yen: number;
  buyer_total_yen: number;
  seller_box_fee_yen: number;
  seller_shipping_cost_yen: number;
  seller_proceeds_yen: number;
};

export type Trade = {
  id: number;
  product_id: number;
  product: { id: number; title: string; image_url: string | null };
  buyer_uid: string;
  seller_uid: string;
  status: TradeStatus;
  requested_methods: DeliveryMethod[];
  selected_method: DeliveryMethod | null;
  purchase_id: number | null;
  price_yen: number;
  simulation: true;
  settlement_status: SettlementStatus;
  /** 承認前（pending）だけ、希望した方法ごとの見込額が入る */
  estimates: Fees[];
  /** 承認後の模擬精算額 */
  settlement: Fees | null;
  shipping_destination: ShippingDestination | null;
  shipping_parcel: ShippingParcel | null;
  quoted_shipping_yen: number | null;
  confirmed_shipping_yen: number | null;
  mock_tracking_number: string | null;
  shipping_status: MockShippingStatus | null;
  created_at: string;
  updated_at: string;
};

export type PurchaseRequestCreate = {
  requested_methods: DeliveryMethod[];
  shipping_destination?: ShippingDestination;
  shipping_parcel?: ShippingParcel;
};

export type TradeRole = "buyer" | "seller";
export const TRADE_PAGE_SIZE = 20;

export function createPurchaseRequest(productId: number, body: PurchaseRequestCreate) {
  return apiRequest<Trade>("/api/v1/products/" + productId + "/purchase-requests", { method: "POST", body, auth: true });
}

/** 取引中（返答待ちと、模擬配送が終わっていない購入確定）だけを新しい順に取得する */
export function listActiveTrades(role: TradeRole, offset: number, signal?: AbortSignal) {
  const q = new URLSearchParams({ role, active_only: "true", limit: String(TRADE_PAGE_SIZE), offset: String(offset) });
  return apiRequest<Trade[]>("/api/v1/me/purchase-requests?" + q, { auth: true, signal, timeoutMs: 30000 });
}

/** 出品者の承認（希望された方法から1つ選ぶ）・拒否、購入者の取消。権限の最終判断はバックエンド。 */
export type TradeAction = { action: "approve"; selected_method: DeliveryMethod } | { action: "reject" } | { action: "cancel" };
export function updateTrade(id: number, body: TradeAction) {
  return apiRequest<Trade>("/api/v1/purchase-requests/" + id, { method: "PATCH", body, auth: true });
}

/** 出品者が模擬配送状態を1段階進める（ラベル作成済み → 配送中 → 配達完了） */
export function advanceMockShipping(id: number, status: "mock_in_transit" | "mock_delivered") {
  return apiRequest<Trade>("/api/v1/purchase-requests/" + id + "/shipping", { method: "PATCH", body: { status }, auth: true });
}

/** 取引中のスキル依頼（返答待ち・承諾済み）。モノの一覧とは別にページ分割する。 */
export function listActiveSkillRequests(role: TradeRole, offset: number, signal?: AbortSignal) {
  const q = new URLSearchParams({ role, active_only: "true", limit: String(TRADE_PAGE_SIZE), offset: String(offset) });
  return apiRequest<SkillRequest[]>("/api/v1/me/skill-requests?" + q, { auth: true, signal, timeoutMs: 30000 });
}
