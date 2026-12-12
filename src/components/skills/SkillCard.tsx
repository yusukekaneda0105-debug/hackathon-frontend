import type { Skill } from "../../api/skills";
import { SKILL_PRICE_KIND, skillPrice } from "../marketplace/display";
import type { FavoriteControl } from "../marketplace/ProductCard";
import SkillPhoto from "./SkillPhoto";

type Props = {
  skill: Skill;
  own: boolean;
  signedIn: boolean;
  onOpen: () => void;
  /** 自分以外の出品で、お気に入り API が使えるときだけ渡す */
  favorite?: FavoriteControl;
};

/** 写真・スキル名・価格を中心にしたカード（星評価・レビューは出さない） */
export default function SkillCard({ skill: s, own, signedIn, onOpen, favorite }: Props) {
  return (
    <div className="skill-card-wrap">
      <button className={"skill-card" + (s.status !== "active" ? " inactive" : "")} onClick={onOpen}
        aria-label={s.title + "、" + skillPrice(s) + (SKILL_PRICE_KIND[s.price_type] ? "（" + SKILL_PRICE_KIND[s.price_type] + "）" : "")}>
        <SkillPhoto imagePath={s.image_path ?? null} signedIn={signedIn} className="skill-card-photo" />
        <strong className="skill-card-title">{s.title}</strong>
        <span className="skill-card-price">
          <b className="skill-price">{skillPrice(s)}</b>
          {SKILL_PRICE_KIND[s.price_type] && <span className="price-kind">{SKILL_PRICE_KIND[s.price_type]}</span>}
        </span>
        <small className="skill-card-meta">{s.category}{own ? " ・ あなたの出品" : ""}{s.status !== "active" ? " ・ 受付停止中" : ""}{s.is_global && <span className="scope-chip">全大学向け</span>}</small>
      </button>
      {favorite && (
        <button
          className={"favorite-button" + (favorite.on ? " on" : "")}
          onClick={favorite.toggle}
          disabled={favorite.busy}
          aria-pressed={favorite.on}
          aria-label={(favorite.on ? "お気に入りから外す：" : "お気に入りに追加：") + s.title}
          title={favorite.on ? "お気に入りから外す" : "お気に入りに追加"}
        >
          <span aria-hidden="true">{favorite.on ? "♥" : "♡"}</span>
        </button>
      )}
    </div>
  );
}
