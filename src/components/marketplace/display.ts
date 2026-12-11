// 商品の見た目（ラベル・アイコン・色）。API の値を画面用に変換する。
import type { Condition, Product } from "../../api/marketplace";
import type { DeliveryMode, PriceType, Skill, SkillRequestStatus } from "../../api/skills";
import type { DeliveryMethod, MockShippingStatus, Trade, TradeRole } from "../../api/trades";
import type { NotificationEvent, NotificationKind } from "../../api/notifications";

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

// ---- モノの受け渡し方法と模擬取引（出品者には「受け渡し方法」、購入者には「受け取り方法」と表示する） ----

export const DELIVERY_METHOD_LABELS: Record<DeliveryMethod, string> = {
  campus_meetup: "学内で手渡し",
  campus_box: "学内ボックス",
  shipping: "通常配送",
};

/**
 * 依頼前の説明に使う、受け取り方法ごとの料金（API契約「手数料・見積と模擬精算」の表と同じ値）。
 * 実際の金額は依頼送信後に API が返す見込額・模擬精算額を表示する。
 */
export const METHOD_FEES: Record<DeliveryMethod, { buyer: number; sellerNote: string }> = {
  campus_meetup: { buyer: 0, sellerNote: "追加の負担なし" },
  campus_box: { buyer: 100, sellerNote: "ボックス利用料100円を受取額から差し引き" },
  shipping: { buyer: 200, sellerNote: "模擬送料を受取額から差し引き" },
};

export const SHIPPING_STATUS_LABELS: Record<MockShippingStatus, string> = {
  mock_label_created: "配送手続き済み",
  mock_in_transit: "配送中",
  mock_delivered: "配達完了",
};

/** 一覧・詳細で使う短い状態名（閲覧者の立場に合わせる） */
export function tradeStatusLabel(t: Pick<Trade, "status" | "fulfillment_status" | "shipping_status">, role: TradeRole): string {
  if (t.status === "rejected") return role === "buyer" ? "出品者が拒否" : "拒否済み";
  if (t.status === "cancelled") return role === "buyer" ? "取消済み" : "購入者が取消";
  switch (t.fulfillment_status) {
    case "awaiting_meetup_agreement": return "日時調整中";
    case "awaiting_payment": return "模擬決済待ち";
    case "awaiting_campus_meetup": return "受け渡し待ち";
    case "awaiting_box_deposit": return "ボックスへの投入待ち";
    case "awaiting_campus_box": return "ボックスから回収待ち";
    case "awaiting_shipping":
      return t.shipping_status === "mock_in_transit" ? "配送中" : t.shipping_status === "mock_label_created" ? "発送準備中" : "配送手続き待ち";
    case "awaiting_shipping_receipt": return "配達完了・受取確認待ち";
    case "completed": return "取引完了";
  }
  return role === "buyer" ? "承認待ち" : "あなたの承認待ち";
}

/** いま閲覧者が操作する番か（一覧の「要対応」表示に使う。操作できるかの最終判断はバックエンド） */
export function needsMyAction(t: Trade): boolean {
  const role = t.viewer_role;
  if (t.status === "rejected" || t.status === "cancelled") return false;
  switch (t.fulfillment_status) {
    case "awaiting_meetup_agreement": {
      const mine = t.meetup?.[role] ?? null;
      return mine === null || t.meetup?.status === "mismatch";
    }
    case "awaiting_payment": case "awaiting_campus_meetup": case "awaiting_campus_box": case "awaiting_shipping_receipt": return role === "buyer";
    case "awaiting_box_deposit": case "awaiting_shipping": return role === "seller";
    case "completed": return false;
  }
  return t.status === "pending" && role === "seller";
}

/** 進行状況（ステップナビゲーション）の段階。受け渡し方法ごとに異なる */
export type TradeStep = { key: string; label: string };
export function tradeSteps(method: DeliveryMethod | null): TradeStep[] {
  const head = [{ key: "requested", label: "購入依頼" }, { key: "approved", label: "出品者の承認" }];
  switch (method) {
    case "campus_meetup": return [...head, { key: "agree", label: "日時調整" }, { key: "pay", label: "模擬決済" }, { key: "handover", label: "受け渡し" }, { key: "done", label: "受取確認・完了" }];
    case "campus_box": return [...head, { key: "pay", label: "模擬決済" }, { key: "deposit", label: "ボックスに投入" }, { key: "done", label: "回収・受取確認" }];
    case "shipping": return [...head, { key: "pay", label: "模擬決済" }, { key: "ship", label: "配送" }, { key: "done", label: "受取確認・完了" }];
    default: return [...head, { key: "handover", label: "受け渡し" }, { key: "done", label: "取引完了" }];
  }
}
/** 現在の段階のキー（完了なら "finished"） */
export function currentStepKey(t: Pick<Trade, "status" | "fulfillment_status">): string {
  switch (t.fulfillment_status) {
    case "awaiting_meetup_agreement": return "agree";
    case "awaiting_payment": return "pay";
    case "awaiting_campus_meetup": return "handover";
    case "awaiting_box_deposit": return "deposit";
    case "awaiting_campus_box": return "done";
    case "awaiting_shipping": return "ship";
    case "awaiting_shipping_receipt": return "done";
    case "completed": return "finished";
  }
  return "approved";
}

const NOTIFICATION_TEXT: Record<NotificationKind, Partial<Record<NotificationEvent, string>>> = {
  product: {
    requested: "購入依頼が届きました",
    accepted: "購入依頼が承認されました",
    rejected: "購入依頼が拒否されました",
    cancelled: "購入依頼が取り消されました",
    meetup_selected: "相手が手渡しの地点・日時を選びました",
    meetup_agreed: "手渡しの地点・日時が合意済みになりました",
    paid: "購入者が模擬決済しました",
    box_deposited: "出品者が商品をボックスに入れました",
    mock_label_created: "配送手続きが行われました",
    mock_in_transit: "商品が配送中になりました",
    mock_delivered: "配達完了になりました。受け取ったら受取確認をしてください",
    completed: "購入者が受け取りを確認し、取引が完了しました",
    message: "取引のDMが届きました",
  },
  skill: {
    requested: "スキル依頼が届きました",
    accepted: "スキル依頼が承諾されました",
    rejected: "スキル依頼が辞退されました",
    cancelled: "スキル依頼が取り消されました",
    completed: "スキル依頼が完了しました",
    message: "スキル依頼のDMが届きました",
  },
};
export function notificationText(kind: NotificationKind, event: NotificationEvent) {
  return NOTIFICATION_TEXT[kind]?.[event] ?? "取引の状態が変わりました";
}

