// バックエンド API（FastAPI）への JSON 通信をまとめる。
// API の URL は VITE_API_BASE_URL から読み込む（推測した URL は使わない）。
import { getCurrentIdToken } from "../firebase/emailAuth";

const RAW_BASE_URL = import.meta.env.VITE_API_BASE_URL?.trim() ?? "";
export const API_BASE_URL = RAW_BASE_URL.replace(/\/+$/, "");
export const isApiConfigured = API_BASE_URL.length > 0;

const TIMEOUT_MS = 15000;

export type ApiErrorKind = "config" | "network" | "timeout" | "auth" | "http";

/** API 呼び出しの失敗。画面ではこの情報からメッセージを作る。 */
export class ApiError extends Error {
  constructor(
    readonly kind: ApiErrorKind,
    readonly status: number | null,
    readonly detail: unknown,
  ) {
    super(`API error: ${kind}${status ? " " + status : ""}`);
  }
}

type RequestOptions = {
  method?: "GET" | "POST";
  body?: unknown;
  /** true のとき Firebase ID トークンを Authorization: Bearer で送る */
  auth?: boolean;
  signal?: AbortSignal;
  timeoutMs?: number;
};

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  if (!isApiConfigured) throw new ApiError("config", null, null);
  try {
    return await sendOnce<T>(path, options, false);
  } catch (error) {
    // 401 は ID トークンの期限切れの可能性があるため、トークンを更新して1回だけ再送する。
    // バックエンドは認証を処理より先に確認するので、再送しても二重に出品・購入されない。
    if (options.auth && error instanceof ApiError && error.status === 401) {
      return sendOnce<T>(path, options, true);
    }
    throw error;
  }
}

async function sendOnce<T>(path: string, options: RequestOptions, forceRefreshToken: boolean): Promise<T> {
  const headers: Record<string, string> = { Accept: "application/json" };
  if (options.body !== undefined) headers["Content-Type"] = "application/json";
  if (options.auth) {
    const token = await getCurrentIdToken(forceRefreshToken);
    if (!token) throw new ApiError("auth", null, null);
    headers.Authorization = `Bearer ${token}`;
  }

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort("timeout"), options.timeoutMs ?? TIMEOUT_MS);
  const onOuterAbort = () => controller.abort("cancelled");
  options.signal?.addEventListener("abort", onOuterAbort);

  let response: Response;
  try {
    response = await fetch(API_BASE_URL + path, {
      method: options.method ?? "GET",
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: controller.signal,
    });
  } catch (error) {
    if (options.signal?.aborted) throw error; // 呼び出し側がキャンセルした
    throw new ApiError(controller.signal.aborted ? "timeout" : "network", null, null);
  } finally {
    window.clearTimeout(timer);
    options.signal?.removeEventListener("abort", onOuterAbort);
  }

  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const detail = data && typeof data === "object" && "detail" in data ? (data as { detail: unknown }).detail : null;
    throw new ApiError("http", response.status, detail);
  }
  return data as T;
}

export function isAbortError(error: unknown) {
  return (error instanceof DOMException && error.name === "AbortError") || error === "cancelled";
}

const FIELD_LABELS: Record<string, string> = {
  title: "商品名",
  description: "説明",
  category: "カテゴリ",
  brand: "ブランド",
  condition: "状態",
  price_yen: "価格",
  image_url: "画像URL",
  notes: "メモ",
};

/** API エラーを利用者向けの日本語にする。成功と誤解される文言は返さない。 */
export function apiErrorMessage(error: unknown, context: "load" | "detail" | "similar" | "estimate" | "create" | "purchase" | "generate"): string {
  if (!(error instanceof ApiError)) return "予期しないエラーが発生しました。時間をおいて再度お試しください。";
  switch (error.kind) {
    case "config":
      return "APIの接続先（VITE_API_BASE_URL）が設定されていません。";
    case "network":
      return "サーバーに接続できませんでした。APIが起動しているか、通信環境を確認してください。";
    case "timeout":
      // 送信済みの出品・購入は、応答が届かなくてもサーバー側で完了している可能性がある
      if (context === "purchase") return "サーバーの応答がなく、購入が完了したか確認できませんでした。商品の状態（SOLD表示）を確認してから、必要なら再度お試しください。";
      if (context === "create") return "サーバーの応答がなく、出品が完了したか確認できませんでした。商品一覧を確認してから、必要なら再度お試しください。";
      if (context === "generate") return "Geminiから応答がありませんでした。時間をおいてもう一度お試しください。";
      return "サーバーの応答がありません（タイムアウト）。時間をおいて再度お試しください。";
    case "auth":
      return "ログインが必要です。ログインしてから再度お試しください。";
  }

  const status = error.status ?? 0;
  if (status === 401) return "ログインの確認に失敗しました。もう一度ログインしてからお試しください。";
  if (status === 404) return context === "purchase" || context === "detail" || context === "similar"
    ? "この商品は見つかりませんでした。削除された可能性があります。"
    : "APIの接続先が見つかりません。VITE_API_BASE_URL を確認してください。";
  if (context === "purchase" && status === 403) return "自分が出品した商品は購入できません。";
  if (context === "purchase" && status === 409) return "この商品はすでに売り切れています。";
  if (status === 422) {
    const fields = Array.isArray(error.detail)
      ? [...new Set(error.detail.map((item) => {
          const loc = (item as { loc?: unknown[] }).loc;
          const key = Array.isArray(loc) ? String(loc[loc.length - 1]) : "";
          return FIELD_LABELS[key];
        }).filter(Boolean))]
      : [];
    return fields.length ? `入力内容を確認してください（${fields.join("、")}）。` : "入力内容を確認してください。";
  }
  if (status === 503) {
    if (context === "estimate") return "価格予測モデルを現在利用できません。";
    if (context === "generate") return "Geminiの設定または呼び出しに問題があります。Vertex AIの設定を確認してください。";
    if (context === "create" || context === "purchase") return "サーバー側の認証またはデータベースの設定に問題があり、処理できませんでした。";
    return "サーバー側のデータベース設定に問題があり、読み込めませんでした。";
  }
  if (status >= 500) return "サーバーでエラーが発生しました。時間をおいて再度お試しください。";
  return `処理に失敗しました（エラー ${status}）。`;
}
