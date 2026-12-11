// 履歴・取引一覧で使う、ページ分割の読み込みと日付表示。
import { useCallback, useEffect, useRef, useState } from "react";
import { HISTORY_PAGE_SIZE } from "../../api/account";
import { apiErrorMessage, isAbortError, type ApiContext } from "../../api/client";

// ---- ページ分割の読み込み（limit・offset。返った件数が limit 未満なら末尾） ----
type Paged<T> = { items: T[]; loading: boolean; error: string | null; done: boolean };

export function usePaged<T>(fetchPage: (offset: number, signal: AbortSignal) => Promise<T[]>, context: ApiContext, reloadKey: unknown, pageSize = HISTORY_PAGE_SIZE) {
  const [state, setState] = useState<Paged<T>>({ items: [], loading: true, error: null, done: false });
  const controller = useRef<AbortController | null>(null);

  const load = useCallback((offset: number) => {
    controller.current?.abort();
    const c = new AbortController();
    controller.current = c;
    setState((s) => ({ ...s, items: offset === 0 ? [] : s.items, loading: true, error: null }));
    fetchPage(offset, c.signal)
      .then((page) => setState((s) => ({ items: offset === 0 ? page : [...s.items, ...page], loading: false, error: null, done: page.length < pageSize })))
      .catch((e) => { if (!isAbortError(e)) setState((s) => ({ ...s, loading: false, error: apiErrorMessage(e, context) })); });
  }, [fetchPage, context, pageSize]);

  // 先頭ページから読み直す（出品・編集・購入のあとも先頭から）
  useEffect(() => {
    load(0);
    return () => controller.current?.abort();
  }, [load, reloadKey]);

  /** 操作後にサーバーが返した最新の行で置き換える */
  const update = useCallback((fn: (items: T[]) => T[]) => setState((s) => ({ ...s, items: fn(s.items) })), []);
  return { ...state, update, loadMore: () => load(state.items.length), retry: () => load(state.items.length) };
}

export function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString("ja-JP", { year: "numeric", month: "2-digit", day: "2-digit" });
}
