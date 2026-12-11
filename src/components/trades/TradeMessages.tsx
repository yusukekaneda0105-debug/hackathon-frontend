// 取引ごとの DM。取引の参加者だけが使える（参加者以外は API が 404）。
// 取得しただけでは既読にならないため、表示したあとに表示済みの最新IDまで既読にする。
// DM で場所や日時を書いても合意にはならない（合意は地点・日時の選択だけで決まる）。
import { useCallback, useEffect, useRef, useState } from "react";
import { apiErrorMessage, isAbortError } from "../../api/client";
import { getMessageUnreadCount, listMessages, markMessagesRead, MESSAGE_MAX_LENGTH, MESSAGE_PAGE_SIZE, sendMessage, type TradeMessage } from "../../api/messages";
import type { NotificationKind } from "../../api/notifications";

type Props = {
  kind: NotificationKind;
  id: number;
  /** 手渡しの日時調整中など、DM を使ってほしい段階（静的に強調し、最初から開く） */
  emphasize?: boolean;
  /** 新しい通知が届いたときに増える値。変わったら読み直す */
  refreshKey?: unknown;
  note?: string;
};

function timeText(iso: string) {
  return new Date(iso).toLocaleString("ja-JP", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });
}

export default function TradeMessages({ kind, id, emphasize = false, refreshKey, note }: Props) {
  const [open, setOpen] = useState(emphasize);
  const [items, setItems] = useState<TradeMessage[]>([]);
  const [state, setState] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [error, setError] = useState<string | null>(null);
  const [hasOlder, setHasOlder] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [unread, setUnread] = useState<number | null>(null);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [localKey, setLocalKey] = useState(0);
  const listRef = useRef<HTMLOListElement>(null);
  const inputId = `dm-input-${kind}-${id}`;

  useEffect(() => { if (emphasize) setOpen(true); }, [emphasize]);

  // 閉じているあいだは未読数だけ取得する
  useEffect(() => {
    if (open) return;
    const c = new AbortController();
    getMessageUnreadCount(kind, id, c.signal)
      .then((r) => setUnread(r.unread_count))
      .catch((e) => { if (!isAbortError(e)) setUnread(null); });
    return () => c.abort();
  }, [open, kind, id, refreshKey]);

  /** 表示した相手のメッセージを既読にする（表示済みの最新IDまで） */
  const markShown = useCallback(async (list: TradeMessage[]) => {
    const latestUnread = list.filter((m) => !m.is_mine && m.read_at === null).reduce((max, m) => Math.max(max, m.id), 0);
    if (!latestUnread) { setUnread(0); return; }
    try {
      await markMessagesRead(kind, id, latestUnread);
      setUnread(0);
    } catch {
      // 既読にできなくても表示は続ける（次回も未読として数えられる）
    }
  }, [kind, id]);

  // 開いているときは最新ページを取得し、手元の古いメッセージとまとめる
  useEffect(() => {
    if (!open) return;
    const c = new AbortController();
    setState((s) => (s === "ready" ? s : "loading"));
    listMessages(kind, id, undefined, c.signal)
      .then((page) => {
        setItems((cur) => {
          const map = new Map(cur.map((m) => [m.id, m]));
          page.forEach((m) => map.set(m.id, m));
          return [...map.values()].sort((a, b) => a.id - b.id);
        });
        setHasOlder((h) => h || page.length === MESSAGE_PAGE_SIZE);
        setState("ready");
        setError(null);
        markShown(page);
      })
      .catch((e) => { if (!isAbortError(e)) { setState("error"); setError(apiErrorMessage(e, "messages")); } });
    return () => c.abort();
  }, [open, kind, id, refreshKey, localKey, markShown]);

  useEffect(() => {
    const el = listRef.current;
    if (el && state === "ready") el.scrollTop = el.scrollHeight;
  }, [items.length, state]);

  async function loadOlder() {
    if (items.length === 0) return;
    setLoadingOlder(true);
    try {
      const page = await listMessages(kind, id, items[0].id);
      setItems((cur) => [...page.reverse(), ...cur]);
      setHasOlder(page.length === MESSAGE_PAGE_SIZE);
    } catch (e) {
      setError(apiErrorMessage(e, "messages"));
    } finally {
      setLoadingOlder(false);
    }
  }

  function reload() {
    setState((s) => (s === "error" ? "loading" : s));
    setLocalKey((k) => k + 1);
  }

  async function send(e: React.FormEvent) {
    e.preventDefault();
    const body = draft.trim();
    if (!body) { setSendError("メッセージを入力してください。"); return; }
    if (body.length > MESSAGE_MAX_LENGTH) { setSendError(`メッセージは${MESSAGE_MAX_LENGTH.toLocaleString()}文字以内で入力してください。`); return; }
    setSending(true);
    setSendError(null);
    try {
      // サーバーが保存して返したメッセージだけを表示に加える
      const saved = await sendMessage(kind, id, body);
      setItems((cur) => [...cur.filter((m) => m.id !== saved.id), saved].sort((a, b) => a.id - b.id));
      setDraft("");
    } catch (err) {
      setSendError(apiErrorMessage(err, "messageSend"));
    } finally {
      setSending(false);
    }
  }

  const length = draft.trim().length;
  return (
    <section className={"trade-dm" + (emphasize ? " emphasize" : "")} aria-labelledby={`dm-title-${kind}-${id}`}>
      <div className="trade-dm-head">
        <h3 id={`dm-title-${kind}-${id}`} className="trade-sub">取引メッセージ（DM）</h3>
        {!open && unread !== null && unread > 0 && <span className="count-badge" aria-label={`未読 ${unread}件`}>{unread}</span>}
        <button type="button" className="header-link" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
          {open ? "閉じる" : unread ? `DMを開く（未読 ${unread}件）` : "DMを開く"}
        </button>
      </div>
      {emphasize && <p className="trade-dm-lead">日時の都合などを相手と相談できます。</p>}
      {open && <>
        {note && <p className="field-help">{note}</p>}
        {state === "loading" && <p className="trade-muted" role="status">メッセージを読み込んでいます…</p>}
        {state === "error" && <div className="list-status error" role="alert"><strong>DMを表示できませんでした</strong><span>{error}</span>
          <button type="button" className="header-link" onClick={reload}>再読み込み</button></div>}
        {state === "ready" && <>
          {hasOlder && <button type="button" className="inline-link" onClick={loadOlder} disabled={loadingOlder}>{loadingOlder ? "読み込み中…" : "以前のメッセージを表示"}</button>}
          {items.length === 0
            ? <p className="trade-muted">まだメッセージはありません。</p>
            : <ol className="dm-list" ref={listRef} aria-label="メッセージ履歴" tabIndex={0}>
              {items.map((m) => (
                <li key={m.id} className={m.is_mine ? "mine" : "theirs"}>
                  <span className="dm-who">{m.is_mine ? "あなた" : "相手"}</span>
                  <p className="dm-body">{m.body}</p>
                  <time className="dm-time" dateTime={m.created_at}>{timeText(m.created_at)}</time>
                </li>
              ))}
            </ol>}
          {error && <p className="form-error" role="alert">{error}</p>}
          <button type="button" className="inline-link" onClick={reload}>新しいメッセージを確認</button>
        </>}
        <form className="dm-form" onSubmit={send} noValidate>
          <label className="form-label" htmlFor={inputId}>メッセージ</label>
          <textarea id={inputId} value={draft} rows={3} maxLength={MESSAGE_MAX_LENGTH + 200} disabled={sending || state === "error"}
            aria-invalid={!!sendError} aria-describedby={`${inputId}-count${sendError ? ` ${inputId}-error` : ""}`}
            onChange={(e) => { setDraft(e.target.value); setSendError(null); }} />
          <div className="dm-form-foot">
            <small id={`${inputId}-count`} className={length > MESSAGE_MAX_LENGTH ? "form-error" : "trade-muted"}>{length.toLocaleString()} / {MESSAGE_MAX_LENGTH.toLocaleString()}文字</small>
            <button type="submit" className="market-signup" disabled={sending || state === "error"}>{sending ? "送信しています…" : "送信する"}</button>
          </div>
          {sendError && <p id={`${inputId}-error`} className="form-error" role="alert">{sendError}</p>}
        </form>
      </>}
    </section>
  );
}
