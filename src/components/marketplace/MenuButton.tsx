import { KeyboardEvent, ReactNode, useEffect, useId, useRef, useState } from "react";

export type MenuItem = {
  label: string;
  /** 選択肢の下に出す補足（任意） */
  note?: string;
  /** 赤い件数バッジ（0 なら出さない） */
  badge?: number;
  onSelect: () => void;
};

type Props = {
  /** ボタンに表示する内容 */
  children: ReactNode;
  buttonClassName: string;
  /** ボタンの読み上げ名（表示内容だけでは伝わりにくいとき） */
  buttonLabel?: string;
  menuLabel: string;
  items: MenuItem[];
  disabled?: boolean;
  /** ボタン右上の赤い件数バッジ（0 なら出さない） */
  badge?: number;
};

/** 赤い未読バッジ。10件以上は 9+。数は読み上げ名に含めるので、バッジ自体は読み上げない */
export function CountBadge({ count, className = "" }: { count: number; className?: string }) {
  if (count <= 0) return null;
  return <span className={"count-badge " + className} aria-hidden="true">{count >= 10 ? "9+" : count}</span>;
}

/**
 * ヘッダー右上のメニュー（出品・アカウント）。
 * 選択後・外側クリック・Escape・Tab で閉じ、開閉状態は aria-expanded で伝える。
 */
export default function MenuButton({ children, buttonClassName, buttonLabel, menuLabel, items, disabled = false, badge = 0 }: Props) {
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

  function onMenuKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const list = itemRefs.current.filter((el): el is HTMLButtonElement => !!el);
    const index = list.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === "Escape") { e.preventDefault(); close(true); }
    else if (e.key === "Tab") setOpen(false);
    else if (e.key === "ArrowDown") { e.preventDefault(); list[(index + 1) % list.length]?.focus(); }
    else if (e.key === "ArrowUp") { e.preventDefault(); list[(index - 1 + list.length) % list.length]?.focus(); }
    else if (e.key === "Home") { e.preventDefault(); list[0]?.focus(); }
    else if (e.key === "End") { e.preventDefault(); list[list.length - 1]?.focus(); }
  }

  return (
    <div className="sell-menu" ref={rootRef}>
      <button
        ref={buttonRef}
        type="button"
        className={buttonClassName}
        aria-label={buttonLabel}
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
        {children}<span className="sell-caret" aria-hidden="true">▾</span>
        <CountBadge count={badge} className="on-button" />
      </button>
      {open && (
        <div className="sell-menu-list" id={menuId} role="menu" aria-label={menuLabel} onKeyDown={onMenuKeyDown}>
          {items.map((item, i) => (
            <button key={item.label} ref={(el) => { itemRefs.current[i] = el; }} type="button" role="menuitem" tabIndex={-1}
              aria-label={item.badge ? `${item.label}（未読 ${item.badge}件）` : undefined}
              onClick={() => { setOpen(false); item.onSelect(); }}>
              <strong>{item.label}<CountBadge count={item.badge ?? 0} className="in-menu" /></strong>{item.note && <small>{item.note}</small>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
