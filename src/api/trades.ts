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
/** 承認後の進み具合。FE はこの値で操作を切り替える（API契約「モノの取引」の表） */
export type FulfillmentStatus =
  | "awaiting_meetup_agreement" | "awaiting_payment" | "awaiting_campus_meetup"
  | "awaiting_box_deposit" | "awaiting_campus_box"
  | "awaiting_shipping" | "awaiting_shipping_receipt" | "completed";

export type ShippingDestination = { postal_code: string; address_line: string };

/** 金額は閲覧者別に返る。購入者には購入者負担分、出品者には出品者負担分だけ（相手側のキーは省略される） */
export type BuyerFees = { method: DeliveryMethod; buyer_delivery_fee_yen: number; buyer_total_yen: number };
export type SellerFees = { method: DeliveryMethod; sales_fee_yen: number; seller_box_fee_yen: number; seller_shipping_cost_yen: number; seller_proceeds_yen: number };

/** 手渡しの選択。両者の point_id と slot_id が完全一致したときだけ agreed */
export type MeetupChoice = { point_id: number; slot_id: string; starts_at_jst: string };
export type MeetupState = { status: "unselected" | "one_selected" | "mismatch" | "agreed"; buyer: MeetupChoice | null; seller: MeetupChoice | null };

type TradeBase = {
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
  shipping_destination: ShippingDestination | null;
  mock_tracking_number: string | null;
  shipping_status: MockShippingStatus | null;
  fulfillment_status: FulfillmentStatus | null;
  completed_at: string | null;
  approved_at: string | null;
  paid_at: string | null;
  box_deposited_at: string | null;
  /** 模擬決済後〜完了まで商品が予約中 */
  reserved: boolean;
  /** 手渡しで承認されたあとだけ入る */
  meetup: MeetupState | null;
  /** 出品の大学。手渡しの地点はこの大学のものを使う。未割当の出品は null（手渡しで承認できない） */
  listing_university_id: number | null;
  created_at: string;
  updated_at: string;
};
export type BuyerTrade = TradeBase & { viewer_role: "buyer"; estimates: BuyerFees[]; settlement: BuyerFees | null };
export type SellerTrade = TradeBase & {
  viewer_role: "seller"; estimates: SellerFees[]; settlement: SellerFees | null;
  /** 見積・確定の模擬送料は出品者だけに返る */
  quoted_shipping_yen: number | null; confirmed_shipping_yen: number | null;
};
/** viewer_role で購入者向け・出品者向けが切り替わる */
export type Trade = BuyerTrade | SellerTrade;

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

/** 出品者が模擬配送状態を1段階進める（配送手続き＝ラベル作成 → 配送中 → 配達完了） */
export function advanceMockShipping(id: number, status: MockShippingStatus) {
  return apiRequest<Trade>("/api/v1/purchase-requests/" + id + "/shipping", { method: "PATCH", body: { status }, auth: true });
}

/** 手渡しの地点・日時枠を選ぶ（当事者それぞれ）。自由入力の場所・日時は送れない */
export function selectMeetup(id: number, pointId: number, slotId: string) {
  return apiRequest<Trade>("/api/v1/purchase-requests/" + id + "/meetup", { method: "PUT", body: { point_id: pointId, slot_id: slotId }, auth: true });
}

/** 購入者の模擬決済（本文なし。実際の決済は行わない） */
export function payTrade(id: number) {
  return apiRequest<Trade>("/api/v1/purchase-requests/" + id + "/pay", { method: "PATCH", auth: true });
}

/** 出品者がボックスへの投入を記録する（本文なし） */
export function recordBoxDeposit(id: number) {
  return apiRequest<Trade>("/api/v1/purchase-requests/" + id + "/box-deposit", { method: "PATCH", auth: true });
}

/** 購入者本人が受け取りを確認して取引を完了する（手渡しは合意時刻以降、ボックスは投入後、配送は配達後。本文なし） */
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
