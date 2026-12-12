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
  method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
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

  // 204 No Content など本文がない応答は null として扱う
  const data = response.status === 204 ? null : await response.json().catch(() => null);
  if (!response.ok) {
    const detail = data && typeof data === "object" && "detail" in data ? (data as { detail: unknown }).detail : null;
    throw new ApiError("http", response.status, detail);
  }
  return data as T;
}

/** FastAPI はルートが存在しないとき detail を "Not Found" にする */
function isRouteMissing(error: ApiError) {
  return error.detail === "Not Found";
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
  message: "依頼内容",
  delivery_mode: "提供方法",
  price_type: "料金の種類",
  duration_minutes: "所要時間",
  status: "状態",
  image_path: "写真",
  delivery_methods: "受け取り方法",
  requested_methods: "希望する受け取り方法",
  selected_method: "受け取り方法",
  shipping_destination: "配送先",
  postal_code: "郵便番号",
  address_line: "住所",
  shipping_parcel: "荷物のサイズ",
  weight_grams: "重さ",
  length_cm: "縦",
  width_cm: "横",
  height_cm: "高さ",
};

export type ApiContext =
  | "load" | "detail" | "similar" | "estimate" | "create" | "generate"
  | "update" | "favorite" | "skills" | "skill" | "skillCreate" | "request" | "requests" | "requestUpdate"
  | "skillUpdate" | "myProducts" | "mySkills" | "purchases" | "withdraw" | "skillWithdraw"
  | "purchaseRequest" | "trades" | "trade" | "tradeUpdate" | "shippingUpdate" | "notifications"
  | "university" | "meetup" | "messages" | "messageSend";

/** 404 のとき「対象が見つからない」と言える場面（それ以外の 404 は API 未実装・接続先違いの可能性） */
const NOT_FOUND_TEXT: Partial<Record<ApiContext, string>> = {
  detail: "この商品は見つかりませんでした。削除された可能性があります。",
  similar: "この商品は見つかりませんでした。削除された可能性があります。",
  update: "この商品は見つかりませんでした。削除された可能性があります。",
  withdraw: "この商品はすでに取り下げられたか、見つかりません。",
  skill: "このスキルは見つかりませんでした。削除された可能性があります。",
  request: "このスキルは見つかりませんでした。削除された可能性があります。",
  requestUpdate: "この依頼は見つかりませんでした。",
  skillUpdate: "このスキルは見つかりませんでした。削除された可能性があります。",
  skillWithdraw: "このスキルはすでに取り下げられたか、見つかりません。",
  purchaseRequest: "この商品は見つかりませんでした。取り下げられた可能性があります。",
  tradeUpdate: "この取引は見つかりませんでした。",
  trade: "この取引は見つかりませんでした。取引の当事者だけが開けます。",
  favorite: "この出品は見つかりませんでした。取り下げられた可能性があります。",
  shippingUpdate: "この取引は見つかりませんでした。",
  meetup: "この取引の地点が見つかりませんでした。画面を読み込み直してください。",
  messages: "このDMは表示できません。取引の参加者だけが利用できます。",
  messageSend: "このDMには送信できません。取引の参加者だけが利用できます。",
};

/** バックエンドが返す detail の文言ごとの説明（API契約・実装の文言と完全一致したときだけ使う） */
const DETAIL_TEXT: Record<string, string> = {
  "Product is already sold": "この商品はすでに売り切れています。",
  "Product is no longer available": "この商品はすでに売り切れか、取り下げられています。",
  "Purchase request is no longer pending": "この依頼はすでに承認・拒否・取消されています。一覧を読み込み直してください。",
  "Invalid mock shipping status transition": "模擬配送の状態がすでに変わっています。一覧を読み込み直してください。",
  "Requested methods are not offered by this product": "出品者が対応していない受け取り方法が含まれています。商品の最新情報を確認してください。",
  "Select one of the buyer's requested methods": "購入者が希望した受け取り方法から選んでください。",
  "You cannot request your own product": "自分が出品した商品には購入依頼できません。",
  "This action is not allowed for your role": "この取引でその操作をする権限がありません。",
  "Mock shipping provider unavailable": "模擬配送の見積もり・手配を現在利用できません。時間をおいて再度お試しください。",
  "You cannot favorite your own listing": "自分の出品はお気に入りに登録できません。",
  "Purchase is not awaiting receipt": "この取引は、受け取りの確認ができる状態ではありません（購入が確定していないか、すでに完了しています）。画面を読み込み直してください。",
  "Mock shipment has not been delivered": "模擬配送がまだ配達完了になっていないため、受け取りを確認できません。",
  "Choose either active_only or completed_only": "一覧の絞り込みの指定が正しくありません。",
  "Notification not found": "このお知らせは見つかりませんでした。",
  "Direct purchase is disabled; create a purchase request": "即時購入は廃止されました。購入依頼から手続きしてください。",
  "Select a university first": "先に大学を選んでください。",
  "University already selected": "大学はすでに選択済みのため変更できません。",
  "University not found": "選んだ大学が見つかりませんでした。画面を読み込み直してください。",
  "Purchase is not open for meetup selection": "この取引では、今は地点・日時を選べません。画面を読み込み直してください。",
  "Meetup point not found": "選んだ地点はこの取引では使えません。地点を選び直してください。",
  "Select a future 30-minute slot within 14 days": "日時は、今から14日以内の将来の時間枠から選んでください。",
  "Invalid meetup slot": "日時の指定が正しくありません。時間枠を選び直してください。",
  "Only the buyer can pay": "模擬決済は購入者だけが行えます。",
  "Purchase is not awaiting payment": "この取引は、今は模擬決済できる状態ではありません。画面を読み込み直してください。",
  "Agree on a future meetup slot before paying": "手渡しの地点と日時が合意済みになってから模擬決済してください。",
  "Agree on a meetup point at the listing university before paying": "待ち合わせ地点が出品大学の地点になっていません。画面を読み込み直し、表示された地点から購入者・出品者とも選び直してください。",
  "Listing university is required for campus meetup": "この出品には大学が設定されていないため、手渡しでは承認できません。ほかの受け渡し方法で承認するか、拒否してください。",
  "Only the seller can record a deposit": "ボックスへの投入は出品者だけが記録できます。",
  "Purchase is not awaiting box deposit": "この取引は、今はボックスへの投入を記録できる状態ではありません。画面を読み込み直してください。",
  "Purchase is not paid for shipping": "模擬決済が済んでいないため、配送手続きはまだできません。",
  "Box deposit has not been recorded": "出品者がまだボックスに入れていないため、受け取りを確認できません。",
  "Meetup slot has not started": "待ち合わせの時刻になってから受け取りを確認してください。",
  "Trade conversation not found": "このDMは表示できません。取引の参加者だけが利用できます。",
  "Purchase request is no longer open for this action": "取引の状態が変わったため、この操作はできません。画面を読み込み直してください。",
  "Purchase request is already approved": "この依頼はすでに承認されています。画面を読み込み直してください。",
};

/** API エラーを利用者向けの日本語にする。成功と誤解される文言は返さない。 */
export function apiErrorMessage(error: unknown, context: ApiContext): string {
  if (!(error instanceof ApiError)) return "予期しないエラーが発生しました。時間をおいて再度お試しください。";
  switch (error.kind) {
    case "config":
      return "APIの接続先（VITE_API_BASE_URL）が設定されていません。";
    case "network":
      return "サーバーに接続できませんでした。APIが起動しているか、通信環境を確認してください。";
    case "timeout":
      // 送信済みの出品・購入は、応答が届かなくてもサーバー側で完了している可能性がある
      if (context === "create" || context === "skillCreate") return "サーバーの応答がなく、出品が完了したか確認できませんでした。一覧を確認してから、必要なら再度お試しください。";
      if (context === "update") return "サーバーの応答がなく、変更が保存されたか確認できませんでした。商品を開き直して確認してください。";
      if (context === "skillUpdate") return "サーバーの応答がなく、変更が保存されたか確認できませんでした。スキルを開き直して確認してください。";
      if (context === "request") return "サーバーの応答がなく、依頼が送信されたか確認できませんでした。「取引中」画面で確認してから、必要なら再度お試しください。";
      if (context === "purchaseRequest") return "サーバーの応答がなく、購入依頼が送信されたか確認できませんでした。「取引中」画面で確認してから、必要なら再度お試しください。";
      if (context === "tradeUpdate" || context === "shippingUpdate") return "サーバーの応答がなく、取引の状態が変わったか確認できませんでした。一覧を読み込み直して確認してください。";
      if (context === "requestUpdate") return "サーバーの応答がなく、依頼の状態が変わったか確認できませんでした。一覧を読み込み直して確認してください。";
      if (context === "messageSend") return "サーバーの応答がなく、メッセージが送信されたか確認できませんでした。DMを読み込み直して確認してください。";
      if (context === "meetup") return "サーバーの応答がなく、地点・日時が保存されたか確認できませんでした。画面を読み込み直して確認してください。";
      if (context === "generate") return "Geminiから応答がありませんでした。時間をおいてもう一度お試しください。";
      return "サーバーの応答がありません（タイムアウト）。時間をおいて再度お試しください。";
    case "auth":
      return "ログインが必要です。ログインしてから再度お試しください。";
  }

  const status = error.status ?? 0;
  if (error.detail === "Product has a pending purchase request") {
    return context === "purchaseRequest"
      ? "この商品には、出品者の返答待ちの購入依頼がすでにあります。今は購入依頼できません。"
      : "この商品には返答待ちの購入依頼があるため、今は編集・取り下げできません。「取引中」で承認または拒否してください。";
  }
  // 地点の取得で大学が見つからない＝この取引の出品大学の地点を取得できない（取引の当事者でない・手渡しでない等）
  if (context === "meetup" && error.detail === "University not found") return "この取引の待ち合わせ地点を取得できませんでした。画面を読み込み直してください。解決しない場合は、取引の状態が変わっていないか取引一覧で確認してください。";
  if (typeof error.detail === "string" && DETAIL_TEXT[error.detail]) return DETAIL_TEXT[error.detail];
  if (status === 401) return "ログインの確認に失敗しました。もう一度ログインしてからお試しください。";
  if (status === 404) {
    const notFound = NOT_FOUND_TEXT[context];
    if (notFound && !isRouteMissing(error)) return notFound;
    return "この機能のAPIが見つかりません。バックエンドが未対応か、VITE_API_BASE_URL が違う可能性があります。";
  }
  if (status === 405) return "この機能のAPIはバックエンドでまだ利用できません。";
  if (context === "update" && status === 403) return "自分が出品した商品だけ編集できます。";
  if (context === "withdraw" && status === 403) return "自分が出品した商品だけ取り下げできます。";
  if (context === "withdraw" && status === 409) return "売り切れた商品は取り下げできません。";
  if (context === "update" && status === 409) return "売り切れた商品は編集できません。";
  if (context === "skillUpdate" && status === 403) return "自分が出品したスキルだけ編集できます。";
  if (context === "skillWithdraw" && status === 403) return "自分が出品したスキルだけ取り下げできます。";
  if (context === "skillWithdraw" && status === 409) return "進行中の依頼があるスキルは取り下げできません。";
  if (context === "skillUpdate" && status === 409) return "進行中の依頼（返答待ち・承諾済み）があるため、このスキルは今は編集できません。依頼が完了・辞退・取消になってから編集してください。";
  if (context === "skillUpdate" && status === 422 && error.detail === "Skill image must belong to the seller") return "この写真は使えません。写真を選び直してください。";
  if (context === "request" && status === 403) return "自分が出品したスキルには依頼できません。";
  if (context === "requestUpdate" && status === 403) return "この依頼を操作する権限がありません。";
  if ((context === "request" || context === "requestUpdate") && status === 409) return "依頼の状態が変わったため、この操作はできません。一覧を読み込み直してください。";
  if (context === "tradeUpdate" && status === 409) return "取引の状態が変わったため、この操作はできません。一覧を読み込み直してください。";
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
    if (context === "create" || context === "update" || context === "favorite" || context === "skillCreate" || context === "request" || context === "requestUpdate" || context === "requests" || context === "skillUpdate" || context === "myProducts" || context === "mySkills" || context === "purchases" || context === "withdraw" || context === "skillWithdraw" || context === "purchaseRequest" || context === "trades" || context === "trade" || context === "notifications" || context === "tradeUpdate" || context === "shippingUpdate" || context === "university" || context === "meetup" || context === "messages" || context === "messageSend") return "サーバー側の認証またはデータベースの設定に問題があり、処理できませんでした。";
    return "サーバー側のデータベース設定に問題があり、読み込めませんでした。";
  }
  if (status >= 500) return "サーバーでエラーが発生しました。時間をおいて再度お試しください。";
  return `処理に失敗しました（エラー ${status}）。`;
}
