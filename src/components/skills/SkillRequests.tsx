import { useEffect, useState } from "react";
import { apiErrorMessage, isAbortError } from "../../api/client";
import { listMySkillRequests, updateSkillRequest, type SkillRequest, type SkillRequestAction } from "../../api/skills";
import { REQUEST_STATUS_LABELS, skillPrice } from "../marketplace/display";

type Role = "buyer" | "seller";
type Props = { onOpenSkill: (id: number) => void };
type Load = { state: "loading" } | { state: "ready"; items: SkillRequest[] } | { state: "error"; message: string };

const ACTION_LABELS: Record<SkillRequestAction, string> = {
  accepted: "承諾する",
  declined: "辞退する",
  completed: "完了にする",
  cancelled: "取り消す",
};

/** 画面に出す操作ボタン。実際に操作できるかはバックエンドが判定する。 */
function actionsFor(role: Role, request: SkillRequest): SkillRequestAction[] {
  if (role === "seller") {
    if (request.status === "requested") return ["accepted", "declined"];
    if (request.status === "accepted") return ["completed"];
    return [];
  }
  if (request.status === "requested" || request.status === "accepted") return ["cancelled"];
  return [];
}

export default function SkillRequests({ onOpenSkill }: Props) {
  const [role, setRole] = useState<Role>("buyer");
  const [load, setLoad] = useState<Load>({ state: "loading" });
  const [reloadKey, setReloadKey] = useState(0);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [rowError, setRowError] = useState<{ id: number; message: string } | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    setLoad({ state: "loading" });
    setRowError(null);
    listMySkillRequests(role, controller.signal)
      .then((items) => setLoad({ state: "ready", items }))
      .catch((e) => { if (!isAbortError(e)) setLoad({ state: "error", message: apiErrorMessage(e, "requests") }); });
    return () => controller.abort();
  }, [role, reloadKey]);

  async function act(request: SkillRequest, action: SkillRequestAction) {
    if ((action === "declined" || action === "cancelled") && !window.confirm(action === "declined" ? "この依頼を辞退しますか？" : "この依頼を取り消しますか？")) return;
    setBusyId(request.id);
    setRowError(null);
    try {
      const updated = await updateSkillRequest(request.id, action);
      // サーバーが返した状態だけを反映する
      setLoad((s) => s.state === "ready" ? { state: "ready", items: s.items.map((r) => r.id === request.id ? { ...r, ...updated } : r) } : s);
    } catch (err) {
      setRowError({ id: request.id, message: apiErrorMessage(err, "requestUpdate") });
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section className="requests-page" aria-labelledby="requests-title">
      <div className="catalog-heading"><h1 id="requests-title">スキル依頼</h1></div>
      <div className="role-tabs" role="tablist" aria-label="表示する依頼">
        <button role="tab" aria-selected={role === "buyer"} className={role === "buyer" ? "selected" : ""} onClick={() => setRole("buyer")}>自分が送った依頼</button>
        <button role="tab" aria-selected={role === "seller"} className={role === "seller" ? "selected" : ""} onClick={() => setRole("seller")}>自分が受けた依頼</button>
      </div>
      {load.state === "loading" && <div className="list-status" role="status">読み込んでいます…</div>}
      {load.state === "error" && <div className="list-status error" role="alert">
        <strong>依頼を読み込めませんでした</strong><span>{load.message}</span>
        <button className="header-link" onClick={() => setReloadKey((k) => k + 1)}>再読み込み</button>
      </div>}
      {load.state === "ready" && load.items.length === 0 && <div className="empty-state">{role === "buyer" ? "送った依頼はまだありません。" : "受けた依頼はまだありません。"}</div>}
      {load.state === "ready" && load.items.length > 0 && <ul className="request-list">
        {load.items.map((r) => (
          <li key={r.id} className="request-row">
            <div className="request-row-head">
              <button className="inline-link" onClick={() => onOpenSkill(r.skill?.id ?? r.skill_id)}>{r.skill?.title ?? `スキル #${r.skill_id}`}</button>
              <span className={"request-status " + r.status}>{REQUEST_STATUS_LABELS[r.status] ?? r.status}</span>
            </div>
            {r.skill && <small className="request-meta">{skillPrice(r.skill)}</small>}
            <p className="request-message">{r.message}</p>
            <small className="request-meta">送信日 {new Date(r.created_at).toLocaleDateString("ja-JP")}</small>
            {rowError?.id === r.id && <p className="form-error" role="alert">{rowError.message}</p>}
            {actionsFor(role, r).length > 0 && <div className="request-actions">
              {actionsFor(role, r).map((a) => (
                <button key={a} className={a === "accepted" || a === "completed" ? "market-signup" : "market-login"} onClick={() => act(r, a)} disabled={busyId === r.id}>
                  {busyId === r.id ? "処理中…" : ACTION_LABELS[a]}
                </button>
              ))}
            </div>}
          </li>
        ))}
      </ul>}
    </section>
  );
}
