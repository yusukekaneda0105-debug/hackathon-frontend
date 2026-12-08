import { useEffect, useMemo, useState } from "react";
import { apiErrorMessage, isAbortError } from "../../api/client";
import { listSkills, type Skill } from "../../api/skills";
import { SKILL_PRICE_KIND, skillPrice } from "../marketplace/display";
import SkillPhoto from "./SkillPhoto";

type Props = {
  category: string;
  query: string;
  currentUid: string | null;
  signedIn: boolean;
  onOpen: (id: number) => void;
};
type Load = { state: "loading" } | { state: "ready"; items: Skill[] } | { state: "error"; message: string };

export default function SkillList({ category, query, currentUid, signedIn, onOpen }: Props) {
  const [skills, setSkills] = useState<Load>({ state: "loading" });
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setSkills({ state: "loading" });
    listSkills(controller.signal)
      .then((items) => setSkills({ state: "ready", items }))
      .catch((e) => { if (!isAbortError(e)) setSkills({ state: "error", message: apiErrorMessage(e, "skills") }); });
    return () => controller.abort();
  }, [reloadKey]);

  const visible = useMemo(() => {
    if (skills.state !== "ready") return [];
    const q = query.trim().toLocaleLowerCase("ja-JP");
    return skills.items.filter((s) =>
      (category === "すべて" || s.category === category) &&
      [s.title, s.category, s.description].join(" ").toLocaleLowerCase("ja-JP").includes(q));
  }, [skills, category, query]);

  return (
    <>
      <div className="catalog-heading">
        <h1>{category === "すべて" ? "スキル一覧" : category}</h1>
        {skills.state === "ready" && <span className="catalog-count">{visible.length}件</span>}
      </div>
      {skills.state === "loading" && <div className="list-status" role="status">スキルを読み込んでいます…</div>}
      {skills.state === "error" && <div className="list-status error" role="alert">
        <strong>スキルを読み込めませんでした</strong><span>{skills.message}</span>
        <button className="header-link" onClick={() => setReloadKey((k) => k + 1)}>再読み込み</button>
      </div>}
      {skills.state === "ready" && skills.items.length === 0 && <div className="empty-state">出品されているスキルはありません。</div>}
      {skills.state === "ready" && skills.items.length > 0 && visible.length === 0 && <div className="empty-state">該当するスキルがありません。</div>}
      {visible.length > 0 && <div className="skill-grid">
        {visible.map((s) => (
          // 写真・スキル名・価格を中心にしたカード（星評価・レビューは出さない）
          <button key={s.id} className={"skill-card" + (s.status !== "active" ? " inactive" : "")} onClick={() => onOpen(s.id)}
            aria-label={s.title + "、" + skillPrice(s) + (SKILL_PRICE_KIND[s.price_type] ? "（" + SKILL_PRICE_KIND[s.price_type] + "）" : "")}>
            <SkillPhoto imagePath={s.image_path ?? null} signedIn={signedIn} className="skill-card-photo" />
            <strong className="skill-card-title">{s.title}</strong>
            <span className="skill-card-price">
              <b className="skill-price">{skillPrice(s)}</b>
              {SKILL_PRICE_KIND[s.price_type] && <span className="price-kind">{SKILL_PRICE_KIND[s.price_type]}</span>}
            </span>
            <small className="skill-card-meta">{s.category}{currentUid === s.seller_uid ? " ・ あなたの出品" : ""}{s.status !== "active" ? " ・ 受付停止中" : ""}</small>
          </button>
        ))}
      </div>}
    </>
  );
}
