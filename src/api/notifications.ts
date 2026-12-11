// 取引通知（API契約「取引通知」）。メール通知はない。一覧・件数の取得では既読にならない。
import { apiRequest } from "./client";

export type NotificationKind = "product" | "skill";
export type NotificationEvent =
  | "requested" | "accepted" | "rejected" | "cancelled" | "completed"
  | "mock_label_created" | "mock_in_transit" | "mock_delivered"
  | "message" | "meetup_selected" | "meetup_agreed" | "paid" | "box_deposited";

export type TradeNotification = {
  id: number;
  kind: NotificationKind;
  request_id: number;
  event: NotificationEvent;
  /** 関連するモノ・スキルの現在の出品名。取得できない場合は null */
  listing_title: string | null;
  created_at: string;
  /** null は未読 */
  read_at: string | null;
};

export function getUnreadCount(signal?: AbortSignal) {
  return apiRequest<{ unread_count: number }>("/api/v1/me/notifications/unread-count", { auth: true, signal });
}

/** 未読の通知（新しい順、最大100件） */
export function listUnreadNotifications(signal?: AbortSignal) {
  return apiRequest<TradeNotification[]>("/api/v1/me/notifications?unread_only=true&limit=100&offset=0", { auth: true, signal });
}

/** 取引に紐づく自分宛ての未読をまとめて既読にする（取引詳細の取得に成功した後に呼ぶ） */
export function markTradeNotificationsRead(kind: NotificationKind, requestId: number) {
  return apiRequest<{ marked_read_count: number }>(`/api/v1/me/notifications/trades/${kind}/${requestId}/read`, { method: "PATCH", auth: true });
}
