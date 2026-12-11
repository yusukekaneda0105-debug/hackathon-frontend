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
/** 購入確定後の受け取りの進み具合（API契約「承認・取消・模擬配送」の表） */
export type FulfillmentStatus = "awaiting_campus_meetup" | "awaiting_campus_box" | "awaiting_shipping" | "awaiting_shipping_receipt" | "completed";

export type ShippingDestination = { postal_code: string; address_line: string };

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
  quoted_shipping_yen: number | null;
  confirmed_shipping_yen: number | null;
  mock_tracking_number: string | null;
  shipping_status: MockShippingStatus | null;
  fulfillment_status: FulfillmentStatus | null;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
};

export type PurchaseRequestCreate = {
  requested_methods: DeliveryMethod[];
  /** 通常配送を希望するときだけ送る。荷物の寸法・重量や送料は送らない（送ると 422） */
  shipping_destination?: ShippingDestination;
};

export type TradeRole = "buyer" | "seller";
export const TRADE_PAGE_SIZE = 20;

export function createPurchaseRequest(productId: number, body: PurchaseRequestCreate) {
  return apiRequest<Trade>("/api/v1/products/" + productId + "/purchase-requests", { method: "POST", body, auth: true });
}

/** 一覧の絞り込み。active は取引中（返答待ち・受け取り待ち）、completed は受け取り完了の履歴 */
export type TradeFilter = "active" | "completed";

function pageQuery(role: TradeRole, filter: TradeFilter, offset: number) {
  return new URLSearchParams({ role, [filter === "active" ? "active_only" : "completed_only"]: "true", limit: String(TRADE_PAGE_SIZE), offset: String(offset) });
}

export function listTrades(role: TradeRole, filter: TradeFilter, offset: number, signal?: AbortSignal) {
  return apiRequest<Trade[]>("/api/v1/me/purchase-requests?" + pageQuery(role, filter, offset), { auth: true, signal, timeoutMs: 30000 });
}

/** 当事者だけが取得できる取引の詳細（拒否・取消・完了後も取得できる） */
export function getTrade(id: number, signal?: AbortSignal) {
  return apiRequest<Trade>("/api/v1/purchase-requests/" + id, { auth: true, signal });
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

/** 購入者本人が受け取りを確認して取引を完了する（手渡し・ボックス・配達済みの配送。本文なし） */
export function completeTrade(id: number) {
  return apiRequest<Trade>("/api/v1/purchase-requests/" + id + "/complete", { method: "PATCH", auth: true });
}

/** スキル依頼の一覧。active は返答待ち・承諾済み、completed は完了のみ。モノの一覧とは別にページ分割する。 */
export function listSkillRequests(role: TradeRole, filter: TradeFilter, offset: number, signal?: AbortSignal) {
  return apiRequest<SkillRequest[]>("/api/v1/me/skill-requests?" + pageQuery(role, filter, offset), { auth: true, signal, timeoutMs: 30000 });
}

/** 当事者だけが取得できるスキル依頼の詳細 */
export function getSkillRequest(id: number, signal?: AbortSignal) {
  return apiRequest<SkillRequest>("/api/v1/skill-requests/" + id, { auth: true, signal });
}
