// 学内手渡しの地点・日時の表示に使う共通処理（MeetupPicker と取引詳細で使う）。
// 地点は取引の出品大学（listing_university_id）の「地点1」〜「地点5」だけ。
import { useEffect, useState } from "react";
import { apiErrorMessage, isAbortError } from "../../api/client";
import type { MeetupChoice, Trade } from "../../api/trades";
import { listMeetupPoints, type MeetupPoint } from "../../api/universities";

export type Load<T> = { state: "loading" } | { state: "ready"; data: T } | { state: "error"; message: string };
/** 出品大学が未割当（listing_university_id が null）のときは地点を取得しない */
export type PointsLoad = Load<MeetupPoint[]> | { state: "unassigned" };

/**
 * 待ち合わせ地点。購入者・出品者とも、閲覧者自身の大学ではなく取引の出品大学（listing_university_id）の地点を、
 * 取引ID（request_id）を付けて取得する（API契約「手渡しの合意」）。大学IDを推測しない。
 */
export function useMeetupPoints(trade: Trade, reloadKey = 0): PointsLoad {
  const universityId = trade.listing_university_id;
  const [load, setLoad] = useState<PointsLoad>(universityId === null ? { state: "unassigned" } : { state: "loading" });
  useEffect(() => {
    if (universityId === null) { setLoad({ state: "unassigned" }); return; }
    const c = new AbortController();
    setLoad({ state: "loading" });
    listMeetupPoints(universityId, trade.id, c.signal)
      .then((data) => setLoad({ state: "ready", data }))
      .catch((e) => { if (!isAbortError(e)) setLoad({ state: "error", message: apiErrorMessage(e, "meetup") }); });
    return () => c.abort();
  }, [trade.id, universityId, reloadKey]);
  return load;
}

/** 出品大学が未割当のときに手渡しを進められない理由（推測で大学や地点を補わない） */
export const UNASSIGNED_TEXT = "この出品には大学が設定されていないため、待ち合わせ地点を選べず、手渡しで取引できません。取引をキャンセルして、出品者に別の受け渡し方法での出品を相談してください。";

/** 地点名。取得した一覧にない地点は名前を作らず ID だけを示す */
export function pointLabel(points: MeetupPoint[] | null, id: number) {
  return points?.find((x) => x.id === id)?.name ?? `地点（ID ${id}）`;
}

const WEEK = ["日", "月", "火", "水", "木", "金", "土"];
/** "2026-12-12T12:00:00+09:00" → { date: "2026-12-12", dateLabel: "12月12日（土）", time: "12:00" } */
export function jst(startsAtJst: string) {
  const date = startsAtJst.slice(0, 10);
  const [y, m, d] = date.split("-").map(Number);
  const w = WEEK[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
  return { date, dateLabel: `${m}月${d}日（${w}）`, time: startsAtJst.slice(11, 16) };
}
export function choiceText(points: MeetupPoint[] | null, c: MeetupChoice) {
  const t = jst(c.starts_at_jst);
  return `${pointLabel(points, c.point_id)}・${t.dateLabel} ${t.time}`;
}
