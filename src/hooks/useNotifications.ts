// 取引通知の未読数と未読一覧。
// 既存の画面と同じく「画面を開いたとき・操作のあと」に取り直し、加えて
// タブに戻ったとき（フォーカス）と、表示中は30秒ごとに未読数を確認する。
import { useCallback, useEffect, useRef, useState } from "react";
import { isAbortError } from "../api/client";
import {
  getUnreadCount, listUnreadNotifications, markTradeNotificationsRead,
  type NotificationKind, type TradeNotification,
} from "../api/notifications";

const POLL_MS = 30000;

export type Notifications = {
  count: number;
  unread: TradeNotification[];
  error: boolean;
  /** 新しい未読通知が届くたびに増える（表示中の一覧を読み直す合図） */
  arrivals: number;
  refresh: () => void;
  isUnread: (kind: NotificationKind, requestId: number) => boolean;
  /** 取引の詳細を取得できたときに、その取引の自分宛て未読をまとめて既読にする（API が一括で処理する） */
  markReadFor: (kind: NotificationKind, requestId: number) => Promise<void>;
};

export function useNotifications(signedIn: boolean, refreshKey: unknown): Notifications {
  const [count, setCount] = useState(0);
  const [unread, setUnread] = useState<TradeNotification[]>([]);
  const [error, setError] = useState(false);
  const [arrivals, setArrivals] = useState(0);
  const seq = useRef(0);
  const maxSeen = useRef(0);

  const load = useCallback(async () => {
    if (!signedIn) return;
    const mine = ++seq.current;
    try {
      const [c, list] = await Promise.all([getUnreadCount(), listUnreadNotifications()]);
      if (mine !== seq.current) return; // 後から始めた取得の結果を優先する
      setCount(c.unread_count);
      setUnread(list);
      setError(false);
      const top = list.reduce((m, n) => Math.max(m, n.id), 0);
      if (top > maxSeen.current) {
        if (maxSeen.current > 0) setArrivals((a) => a + 1);
        maxSeen.current = top;
      }
    } catch (e) {
      if (mine === seq.current && !isAbortError(e)) setError(true);
    }
  }, [signedIn]);

  // ログイン状態の変化・画面の切り替え・操作のあと
  useEffect(() => {
    if (!signedIn) {
      seq.current++;
      setCount(0); setUnread([]); setError(false); maxSeen.current = 0;
      return;
    }
    load();
  }, [signedIn, refreshKey, load]);

  // タブに戻ったとき・表示中の定期確認
  useEffect(() => {
    if (!signedIn) return;
    const onVisible = () => { if (document.visibilityState === "visible") load(); };
    addEventListener("focus", onVisible);
    document.addEventListener("visibilitychange", onVisible);
    const timer = window.setInterval(() => { if (document.visibilityState === "visible") load(); }, POLL_MS);
    return () => {
      removeEventListener("focus", onVisible);
      document.removeEventListener("visibilitychange", onVisible);
      window.clearInterval(timer);
    };
  }, [signedIn, load]);

  const isUnread = useCallback((kind: NotificationKind, requestId: number) =>
    unread.some((n) => n.kind === kind && n.request_id === requestId), [unread]);

  const markReadFor = useCallback(async (kind: NotificationKind, requestId: number) => {
    try {
      await markTradeNotificationsRead(kind, requestId);
    } catch {
      // 既読にできなくても取引の表示は続ける。未読は次回の取得でそのまま表示される
    }
    await load();
  }, [load]);

  return { count, unread, error, arrivals, refresh: load, isUnread, markReadFor };
}
