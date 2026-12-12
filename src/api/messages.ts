// 取引ごとの DM（API契約「金額の表示とDM」）。参加者だけが使える。
// 取得しただけでは既読にならないため、表示し終えたら markMessagesRead を呼ぶ。
// DM の内容は合意とは無関係。手渡しの合意は地点・日時枠の選択（meetup）だけで決まる。
import { apiRequest } from "./client";
import type { NotificationKind } from "./notifications";

export type TradeMessage = { id: number; body: string; is_mine: boolean; created_at: string; read_at: string | null };
export const MESSAGE_PAGE_SIZE = 50;
export const MESSAGE_MAX_LENGTH = 2000;

const base = (kind: NotificationKind, id: number) => `/api/v1/trades/${kind}/${id}/messages`;

/** 新しい順。before_id を付けるとそれより古いメッセージ */
export function listMessages(kind: NotificationKind, id: number, beforeId?: number, signal?: AbortSignal) {
  const q = new URLSearchParams({ limit: String(MESSAGE_PAGE_SIZE) });
  if (beforeId) q.set("before_id", String(beforeId));
  return apiRequest<TradeMessage[]>(base(kind, id) + "?" + q, { auth: true, signal });
}
export function sendMessage(kind: NotificationKind, id: number, body: string) {
  return apiRequest<TradeMessage>(base(kind, id), { method: "POST", body: { body }, auth: true });
}
export function getMessageUnreadCount(kind: NotificationKind, id: number, signal?: AbortSignal) {
  return apiRequest<{ unread_count: number }>(base(kind, id) + "/unread-count", { auth: true, signal });
}
export function markMessagesRead(kind: NotificationKind, id: number, throughId: number) {
  return apiRequest<{ marked_read_count: number }>(base(kind, id) + "/read", { method: "PATCH", body: { through_id: throughId }, auth: true });
}
