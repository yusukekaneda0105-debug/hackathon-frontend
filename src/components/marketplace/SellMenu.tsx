import MenuButton from "./MenuButton";

type Props = {
  disabled: boolean;
  onSellGoods: () => void;
  onSellSkill: () => void;
};

/** ヘッダー右上の「出品」ボタン。押すと「モノを出品」「スキルを出品」を選べる。 */
export default function SellMenu({ disabled, onSellGoods, onSellSkill }: Props) {
  return (
    <MenuButton
      buttonClassName="market-sell"
      menuLabel="出品するもの"
      disabled={disabled}
      items={[
        { label: "モノを出品", note: "教科書・電卓・PC周辺機器など", onSelect: onSellGoods },
        { label: "スキルを出品", note: "学習サポート・制作など", onSelect: onSellSkill },
      ]}
    >
      出品
    </MenuButton>
  );
}
