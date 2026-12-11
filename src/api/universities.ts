// 大学選択・手渡し地点・日時枠の API（API契約「大学選択・取引・DM（デモ）」）。
// 大学選択は表示と取引の絞り込み用で、学生資格や所属を証明するものではない。
// 開発者かどうかはサーバーが判定して返す（FE はメールアドレスで判定しない）。
import { apiRequest } from "./client";

export type University = { id: number; name: string };
export type UniversityProfile = { university_id: number | null; is_developer: boolean; selection_required: boolean };
export type MeetupPoint = { id: number; university_id: number; name: string };
/** id はサーバーが生成した UTC の枠 ID、starts_at_jst は表示用の日本時間 */
export type MeetupSlot = { id: string; starts_at_jst: string };

export function listUniversities(signal?: AbortSignal) {
  return apiRequest<University[]>("/api/v1/universities", { signal });
}
export function getMyUniversity(signal?: AbortSignal) {
  return apiRequest<UniversityProfile>("/api/v1/me/university", { auth: true, signal });
}
/** 初回の大学選択。選択後に別の大学へ変えると 409 */
export function selectUniversity(universityId: number) {
  return apiRequest<UniversityProfile>("/api/v1/me/university", { method: "PUT", body: { university_id: universityId }, auth: true });
}
/** 手渡し地点。開発者が参加する取引では request_id を付けると当事者が他大学の地点も取得できる */
export function listMeetupPoints(universityId: number, requestId?: number, signal?: AbortSignal) {
  const q = requestId ? "?request_id=" + requestId : "";
  return apiRequest<MeetupPoint[]>(`/api/v1/universities/${universityId}/meetup-points${q}`, { auth: true, signal });
}
/** 今後14日間の30分枠（サーバーが生成） */
export function listMeetupSlots(signal?: AbortSignal) {
  return apiRequest<MeetupSlot[]>("/api/v1/meetup-slots", { auth: true, signal });
}
