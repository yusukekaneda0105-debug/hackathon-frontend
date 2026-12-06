import { KeyboardEvent, useEffect, useId, useRef, useState } from "react";

type Props = {
  disabled: boolean;
  onSellGoods: () => void;
  onSellSkill: () => void;
};

/**
 * ヘッダー右上の「出品」ボタン。押すと「モノを出品」「スキルを出品」を選べる。
 * 選択後・外側クリック・Escape キーで閉じる。
 */
export default function SellMenu({ disabled, onSellGoods, onSellSkill }: Props) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const menuId = useId();

  // 開いたら最初の選択肢にフォーカスする
  useEffect(() => {
    if (open) itemRefs.current[0]?.focus();
  }, [open]);

  // メニューの外側を押したら閉じる
  useEffect(() => {
    if (!open) return;
    function onPointerDown(e: PointerEvent) {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  useEffect(() => {
    if (disabled) setOpen(false);
  }, [disabled]);

  function close(returnFocus: boolean) {
    setOpen(false);
    if (returnFocus) buttonRef.current?.focus();
  }

  function choose(action: () => void) {
    setOpen(false);
    action();
  }

  function onMenuKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const items = itemRefs.current.filter((el): el is HTMLButtonElement => !!el);
    const index = items.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === "Escape") { e.preventDefault(); close(true); }
    else if (e.key === "Tab") setOpen(false);
    else if (e.key === "ArrowDown") { e.preventDefault(); items[(index + 1) % items.length]?.focus(); }
    else if (e.key === "ArrowUp") { e.preventDefault(); items[(index - 1 + items.length) % items.length]?.focus(); }
    else if (e.key === "Home") { e.preventDefault(); items[0]?.focus(); }
    else if (e.key === "End") { e.preventDefault(); items[items.length - 1]?.focus(); }
  }

  return (
    <div className="sell-menu" ref={rootRef}>
      <button
        ref={buttonRef}
        type="button"
        className="market-sell"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => setOpen((v) => !v)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" && !open) { e.preventDefault(); setOpen(true); }
          else if (e.key === "Escape" && open) { e.preventDefault(); close(true); }
        }}
        disabled={disabled}
      >
        出品<span className="sell-caret" aria-hidden="true">▾</span>
      </button>
      {open && (
        <div className="sell-menu-list" id={menuId} role="menu" aria-label="出品するもの" onKeyDown={onMenuKeyDown}>
          <button ref={(el) => { itemRefs.current[0] = el; }} type="button" role="menuitem" tabIndex={-1} onClick={() => choose(onSellGoods)}>
            <strong>モノを出品</strong><small>教科書・電卓・PC周辺機器など</small>
          </button>
          <button ref={(el) => { itemRefs.current[1] = el; }} type="button" role="menuitem" tabIndex={-1} onClick={() => choose(onSellSkill)}>
            <strong>スキルを出品</strong><small>学習サポート・制作など</small>
          </button>
        </div>
      )}
    </div>
  );
}
