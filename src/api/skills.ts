// スキル出品と依頼の API（モノの購入とは別の取引フロー）。
// パスはフロントエンド・バックエンドで合意した API 契約に合わせている。
// フィールド名は契約の確定前に置いた仮の定義。バックエンドの実装に合わせて、このファイルだけ直せばよい。
import { apiRequest } from "./client";

export type DeliveryMode = "online" | "on_campus" | "both";
export type PriceType = "fixed" | "hourly" | "quote";
export type SkillStatus = "active" | "paused" | "closed";

export type Skill = {
  id: number;
  seller_uid: string;
  title: string;
  description: string;
  category: string;
  delivery_mode: DeliveryMode;
  price_type: PriceType;
  /** 見積もり相談（quote）のときは null */
  price_yen: number | null;
  duration_minutes: number | null;
  status: SkillStatus;
  created_at: string;
  updated_at: string;
};

export type SkillCreate = {
  title: string;
  description: string;
  category: string;
  delivery_mode: DeliveryMode;
  price_type: PriceType;
  price_yen: number | null;
  duration_minutes: number | null;
};

export type SkillRequestStatus = "requested" | "accepted" | "declined" | "completed" | "cancelled";
export type SkillRequestAction = Exclude<SkillRequestStatus, "requested">;

export type SkillRequest = {
  id: number;
  skill_id: number;
  requester_uid: string;
  seller_uid?: string;
  message: string;
  status: SkillRequestStatus;
  created_at: string;
  updated_at: string;
  /** 一覧で表示するためにバックエンドが含めてくれる場合だけ使う */
  skill?: Pick<Skill, "id" | "title" | "price_type" | "price_yen"> | null;
};

export function listSkills(signal?: AbortSignal) {
  return apiRequest<Skill[]>("/api/v1/skills", { signal, timeoutMs: 30000 });
}
export function getSkill(id: number, signal?: AbortSignal) {
  return apiRequest<Skill>("/api/v1/skills/" + id, { signal });
}
export function createSkill(body: SkillCreate) {
  return apiRequest<Skill>("/api/v1/skills", { method: "POST", body, auth: true });
}
export function requestSkill(id: number, message: string) {
  return apiRequest<SkillRequest>("/api/v1/skills/" + id + "/requests", { method: "POST", body: { message }, auth: true });
}
export function listMySkillRequests(role: "buyer" | "seller", signal?: AbortSignal) {
  return apiRequest<SkillRequest[]>("/api/v1/me/skill-requests?role=" + role, { auth: true, signal });
}
/** 承諾・辞退・完了・取消。誰が何をできるかはバックエンドが判定する。 */
export function updateSkillRequest(id: number, status: SkillRequestAction) {
  return apiRequest<SkillRequest>("/api/v1/skill-requests/" + id, { method: "PATCH", body: { status }, auth: true });
}
