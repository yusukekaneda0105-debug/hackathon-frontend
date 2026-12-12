// スキル出品と依頼の API（モノの購入とは別の取引フロー）。
// パスはフロントエンド・バックエンドで合意した API 契約に合わせている。
// フィールド名はバックエンドの docs/API_CONTRACT.md（スキル出品と依頼・スキル出品の編集・スキル画像）に合わせている。
import { apiRequest } from "./client";
import { fetchAllPages } from "./marketplace";

export type DeliveryMode = "online" | "on_campus" | "both";
export type PriceType = "fixed" | "hourly" | "quote";
export type SkillStatus = "active" | "paused" | "closed";

export type Skill = {
  id: number;
  seller_uid: string;
  /** サーバーが設定する公開範囲。開発者の出品は is_global=true（全大学向け） */
  university_id?: number | null;
  is_global?: boolean;
  title: string;
  description: string;
  category: string;
  delivery_mode: DeliveryMode;
  price_type: PriceType;
  /** 見積もり相談（quote）のときは null */
  price_yen: number | null;
  duration_minutes: number | null;
  /** Firebase Storage のパス（skill-photos/{出品者UID}/{UUID}.{拡張子}）。画像がなければ null */
  image_path: string | null;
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
  image_path?: string | null;
};

/** スキル出品の編集。変更するキーだけを送る。依頼の状態や条件はここでは変えられない。 */
export type SkillUpdate = Partial<Pick<Skill, "title" | "description" | "category" | "price_type" | "price_yen" | "delivery_mode" | "duration_minutes" | "image_path">>;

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
  /** 依頼した時点の条件（API契約: 依頼時のスナップショット） */
  terms?: Pick<Skill, "title" | "price_type" | "price_yen" | "delivery_mode" | "duration_minutes"> | null;
};

export function listSkills(signal?: AbortSignal) {
  return apiRequest<Skill[]>("/api/v1/skills", { signal, auth: true, timeoutMs: 30000 });
}
export function getSkill(id: number, signal?: AbortSignal) {
  return apiRequest<Skill>("/api/v1/skills/" + id, { signal, auth: true });
}
export function createSkill(body: SkillCreate) {
  return apiRequest<Skill>("/api/v1/skills", { method: "POST", body, auth: true });
}
/** 本人の出品だけ編集できる。進行中の依頼（返答待ち・承諾済み）があると 409。 */
export function updateSkill(id: number, body: SkillUpdate) {
  return apiRequest<Skill>("/api/v1/skills/" + id, { method: "PATCH", body, auth: true });
}
/** 販売中のスキルを出品者本人が取り下げる。進行中の依頼があれば409。 */
export function withdrawSkill(id: number) {
  return apiRequest<null>("/api/v1/skills/" + id + "/withdraw", { method: "POST", auth: true });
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

// ---- スキルのお気に入り（自分以外の出品だけ登録できる。自分の出品への登録は 403） ----
export function listFavoriteSkills(signal?: AbortSignal) {
  return fetchAllPages<Skill>("/api/v1/me/favorites/skills", signal);
}
export function addSkillFavorite(id: number) {
  return apiRequest<null>("/api/v1/skills/" + id + "/favorite", { method: "PUT", auth: true });
}
export function removeSkillFavorite(id: number) {
  return apiRequest<null>("/api/v1/skills/" + id + "/favorite", { method: "DELETE", auth: true });
}
