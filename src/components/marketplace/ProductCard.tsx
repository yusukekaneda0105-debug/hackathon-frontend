import type { Product } from "../../api/marketplace";
import { CONDITION_LABELS, yen } from "./display";

export type FavoriteControl = {
  on: boolean;
  busy: boolean;
  toggle: () => void;
};

type Props = {
  product: Product;
  own: boolean;
  onOpen: () => void;
  /** ログイン中でお気に入り API が使えるときだけ渡す */
  favorite?: FavoriteControl;
  /** 自分の出品一覧で使う */
  onEdit?: () => void;
};

/** 写真・写真上の価格・写真下の商品名を中心にした商品カード */
export default function ProductCard({ product: p, own, onOpen, favorite, onEdit }: Props) {
  return (
    <div className={"catalog-card" + (p.status === "sold" ? " sold" : "")}>
      <button className="catalog-open" onClick={onOpen} aria-label={p.title + "、" + yen(p.price_yen) + "円" + (p.status === "sold" ? "、売り切れ" : "") + (p.hazard_warning ? "、注意：" + p.hazard_warning.reason : "")}>
        <span className="catalog-photo">
          {p.image_url
            ? <img src={p.image_url} alt="" loading="lazy" onError={(e) => { e.currentTarget.style.display = "none"; }} />
            : <span className="photo-empty">写真なし</span>}
          <span className="catalog-price">¥{yen(p.price_yen)}</span>
          {p.status === "sold" && <span className="catalog-sold">売り切れ</span>}
        </span>
        {p.hazard_warning && <span className="catalog-hazard-warning">{p.hazard_warning.reason}</span>}
        <span className="catalog-product-title">{p.title}</span>
        <span className="catalog-meta">{own ? "あなたの出品" : CONDITION_LABELS[p.condition]}{p.is_global && <span className="scope-chip">全大学向け</span>}</span>
      </button>
      {favorite && (
        <button
          className={"favorite-button" + (favorite.on ? " on" : "")}
          onClick={favorite.toggle}
          disabled={favorite.busy}
          aria-pressed={favorite.on}
          aria-label={(favorite.on ? "お気に入りから外す：" : "お気に入りに追加：") + p.title}
          title={favorite.on ? "お気に入りから外す" : "お気に入りに追加"}
        >
          <span aria-hidden="true">{favorite.on ? "♥" : "♡"}</span>
        </button>
      )}
      {onEdit && <button className="card-edit" onClick={onEdit} disabled={p.status === "sold"}>{p.status === "sold" ? "売り切れ（編集不可）" : "編集する"}</button>}
    </div>
  );
}
