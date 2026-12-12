// 学内手渡しの地点・日時の選択（画面内に配置する。モーダルにしない）。
// 地点は API の「地点1」〜「地点5」、日時は API が生成した今後14日間の30分枠だけから選ぶ。
// 合意かどうかはサーバーの meetup.status だけで判断する（DM の内容では合意にしない）。
import { useEffect, useMemo, useState } from "react";
import { apiErrorMessage, isAbortError } from "../../api/client";
import { selectMeetup, type Trade } from "../../api/trades";
import { listMeetupSlots, type MeetupSlot } from "../../api/universities";
import { choiceText, jst, UNASSIGNED_TEXT, useMeetupPoints, type Load } from "./meetup";

const STATUS_TEXT = {
  unselected: "まだどちらも選んでいません。",
  mismatch: "地点か日時が一致していません。同じ地点・日時を選ぶと合意になります。",
  agreed: "地点と日時が一致し、合意済みです。",
} as const;

export default function MeetupPicker({ trade, onSaved }: { trade: Trade; onSaved: (t: Trade) => void }) {
  const role = trade.viewer_role;
  const meetup = trade.meetup ?? { status: "unselected" as const, buyer: null, seller: null };
  const mine = meetup[role];
  const theirs = meetup[role === "buyer" ? "seller" : "buyer"];
  const other = role === "buyer" ? "出品者" : "購入者";

  const [pointsKey, setPointsKey] = useState(0);
  const points = useMeetupPoints(trade, pointsKey);
  const [slots, setSlots] = useState<Load<MeetupSlot[]>>({ state: "loading" });
  const [slotsKey, setSlotsKey] = useState(0);
  const [pointId, setPointId] = useState<number | null>(mine?.point_id ?? null);
  const [slotId, setSlotId] = useState<string | null>(mine?.slot_id ?? null);
  const [date, setDate] = useState<string | null>(mine ? jst(mine.starts_at_jst).date : null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{ point?: string; date?: string; time?: string }>({});

  useEffect(() => {
    const c = new AbortController();
    setSlots({ state: "loading" });
    listMeetupSlots(c.signal)
      .then((data) => setSlots({ state: "ready", data }))
      .catch((e) => { if (!isAbortError(e)) setSlots({ state: "error", message: apiErrorMessage(e, "meetup") }); });
    return () => c.abort();
  }, [slotsKey]);

  // 日付ごとにまとめた時間枠
  const byDate = useMemo(() => {
    const map = new Map<string, { label: string; slots: { id: string; time: string }[] }>();
    if (slots.state === "ready") for (const s of slots.data) {
      const t = jst(s.starts_at_jst);
      if (!map.has(t.date)) map.set(t.date, { label: t.dateLabel, slots: [] });
      map.get(t.date)!.slots.push({ id: s.id, time: t.time });
    }
    return map;
  }, [slots]);
  const times = date ? byDate.get(date)?.slots ?? [] : [];
  const list = points.state === "ready" ? points.data : null;
  const unchanged = mine !== null && mine.point_id === pointId && mine.slot_id === slotId;
  const theirsAvailable = theirs !== null && slots.state === "ready" && slots.data.some((s) => s.id === theirs.slot_id);

  function copyTheirs() {
    if (!theirs) return;
    setPointId(theirs.point_id);
    setDate(jst(theirs.starts_at_jst).date);
    setSlotId(theirs.slot_id);
    setFieldErrors({});
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const errs: typeof fieldErrors = {};
    if (pointId === null) errs.point = "待ち合わせ地点を選んでください。";
    if (!date) errs.date = "日付を選んでください。";
    else if (!slotId || !times.some((t) => t.id === slotId)) errs.time = "時間を選んでください。";
    setFieldErrors(errs);
    if (Object.keys(errs).length) return;
    setSaving(true);
    setError(null);
    try {
      onSaved(await selectMeetup(trade.id, pointId!, slotId!));
    } catch (err) {
      setError(apiErrorMessage(err, "meetup"));
    } finally {
      setSaving(false);
    }
  }

  const statusText = meetup.status === "one_selected"
    ? (mine ? `${other}の選択を待っています。` : `${other}が選びました。同じ地点・日時を選ぶと合意になります。`)
    : STATUS_TEXT[meetup.status];

  return (
    <section className="meetup-picker" aria-labelledby="meetup-title">
      <h3 id="meetup-title" className="visually-hidden">待ち合わせの地点と日時</h3>
      <dl className="meetup-status">
        <div><dt>あなたの選択</dt><dd>{mine ? choiceText(list, mine) : "未選択"}</dd></div>
        <div><dt>{other}の選択</dt><dd>{theirs ? choiceText(list, theirs) : "未選択"}</dd></div>
        <div className={"meetup-state " + meetup.status}><dt>状態</dt><dd>{statusText}</dd></div>
      </dl>
      {theirs && !unchanged && (mine?.point_id !== theirs.point_id || mine?.slot_id !== theirs.slot_id) && theirsAvailable && (
        <button type="button" className="header-link" onClick={copyTheirs}>{other}の選択を入力欄に入れる</button>
      )}

      <form onSubmit={submit} noValidate>
        <fieldset className="meetup-points" disabled={saving} aria-describedby={fieldErrors.point ? "meetup-point-error" : undefined}>
          <legend className="form-label">待ち合わせ地点 <span className="required-mark">必須</span></legend>
          {points.state === "loading" && <p className="trade-muted" role="status">地点を読み込んでいます…</p>}
          {points.state === "unassigned" && <p className="form-error" role="alert">{UNASSIGNED_TEXT}</p>}
          {points.state === "error" && <p className="form-error" role="alert">{points.message} <button type="button" className="inline-link" onClick={() => setPointsKey((k) => k + 1)}>再読み込み</button></p>}
          {list && list.length === 0 && <p className="form-error" role="alert">この出品の大学には選べる待ち合わせ地点がありません。取引をキャンセルするか、DMで出品者に相談してください。</p>}
          {list && list.length > 0 && (
            <div className="point-options">
              {list.map((p) => (
                <label key={p.id} className="point-option">
                  <input type="radio" name={"point-" + trade.id} checked={pointId === p.id} onChange={() => { setPointId(p.id); setFieldErrors((f) => ({ ...f, point: undefined })); }} />
                  <span>{p.name}</span>
                </label>
              ))}
            </div>
          )}
          {fieldErrors.point && <p id="meetup-point-error" className="form-error">{fieldErrors.point}</p>}
        </fieldset>

        <fieldset className="meetup-when" disabled={saving}>
          <legend className="form-label">日時 <span className="required-mark">必須</span></legend>
          <p className="field-help">今から14日以内の30分ごとの時間枠から選びます（日本時間）。</p>
          {slots.state === "loading" && <p className="trade-muted" role="status">時間枠を読み込んでいます…</p>}
          {slots.state === "error" && <p className="form-error" role="alert">{slots.message} <button type="button" className="inline-link" onClick={() => setSlotsKey((k) => k + 1)}>再読み込み</button></p>}
          {slots.state === "ready" && <div className="form-row">
            <label className="listing-field"><span className="form-label">日付</span>
              <select value={date ?? ""} aria-invalid={!!fieldErrors.date} aria-describedby={fieldErrors.date ? "meetup-date-error" : undefined}
                onChange={(e) => { setDate(e.target.value || null); setSlotId(null); setFieldErrors((f) => ({ ...f, date: undefined })); }}>
                <option value="">選んでください</option>
                {[...byDate.entries()].map(([d, v]) => <option key={d} value={d}>{v.label}</option>)}
              </select>
              {fieldErrors.date && <span id="meetup-date-error" className="form-error">{fieldErrors.date}</span>}
            </label>
            <label className="listing-field"><span className="form-label">時間</span>
              <select value={slotId ?? ""} disabled={!date} aria-invalid={!!fieldErrors.time} aria-describedby={fieldErrors.time ? "meetup-time-error" : undefined}
                onChange={(e) => { setSlotId(e.target.value || null); setFieldErrors((f) => ({ ...f, time: undefined })); }}>
                <option value="">{date ? "選んでください" : "先に日付を選んでください"}</option>
                {times.map((t) => <option key={t.id} value={t.id}>{t.time}</option>)}
              </select>
              {fieldErrors.time && <span id="meetup-time-error" className="form-error">{fieldErrors.time}</span>}
            </label>
          </div>}
        </fieldset>

        {error && <p className="form-error" role="alert">{error}</p>}
        <button type="submit" className="market-signup" disabled={saving || unchanged || points.state !== "ready" || slots.state !== "ready"}>
          {saving ? "保存しています…" : unchanged ? "この地点・日時を選択済みです" : "この地点と日時を選ぶ"}
        </button>
      </form>
    </section>
  );
}
