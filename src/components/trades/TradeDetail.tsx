// 取引（モノの模擬購入依頼）の内訳。金額は API が閲覧者別に返した値だけを表示する。
// 購入者には購入者負担分、出品者には出品者負担分だけが返るため、相手側の金額は計算・表示しない。
import type { BuyerFees, SellerFees, Trade } from "../../api/trades";
import { formatDate } from "../account/paging";
import { DELIVERY_METHOD_LABELS, yen } from "../marketplace/display";

export const SIMULATION_NOTE = "模擬取引です。実際の決済・配送・送金は行われません。";

function BuyerFeeTable({ fees, price, settled }: { fees: BuyerFees; price: number; settled: boolean }) {
  const extra = fees.method === "shipping" ? "配送手数料" : fees.method === "campus_box" ? "ボックス利用料" : "追加料金";
  return (
    <div className="fee-table">
      <h4>{DELIVERY_METHOD_LABELS[fees.method]}</h4>
      <dl>
        <div><dt>商品代金</dt><dd>¥{yen(price)}</dd></div>
        <div><dt>{extra}</dt><dd>{fees.buyer_delivery_fee_yen === 0 ? "なし" : `¥${yen(fees.buyer_delivery_fee_yen)}`}</dd></div>
        <div className="fee-total"><dt>{settled ? "模擬支払額" : "支払い見込み"}</dt><dd>¥{yen(fees.buyer_total_yen)}</dd></div>
      </dl>
    </div>
  );
}

function SellerFeeTable({ fees, price, settled }: { fees: SellerFees; price: number; settled: boolean }) {
  return (
    <div className="fee-table">
      <h4>{DELIVERY_METHOD_LABELS[fees.method]}</h4>
      <dl>
        <div><dt>商品代金</dt><dd>¥{yen(price)}</dd></div>
        <div><dt>販売手数料（10%）</dt><dd>−¥{yen(fees.sales_fee_yen)}</dd></div>
        {fees.seller_box_fee_yen > 0 && <div><dt>ボックス利用料</dt><dd>−¥{yen(fees.seller_box_fee_yen)}</dd></div>}
        {fees.method === "shipping" && <div><dt>{settled ? "模擬送料（確定）" : "模擬送料（見積）"}</dt><dd>−¥{yen(fees.seller_shipping_cost_yen)}</dd></div>}
        <div className="fee-total"><dt>{settled ? "模擬精算額（受取額）" : "受取見込額"}</dt><dd className={fees.seller_proceeds_yen < 0 ? "negative" : ""}>{fees.seller_proceeds_yen < 0 ? "−" : ""}¥{yen(Math.abs(fees.seller_proceeds_yen))}</dd></div>
      </dl>
    </div>
  );
}

function FeeTables({ trade, settled }: { trade: Trade; settled: boolean }) {
  if (trade.viewer_role === "buyer") {
    const list = settled ? (trade.settlement ? [trade.settlement] : []) : trade.estimates;
    return <div className="fee-grid">{list.map((f) => <BuyerFeeTable key={f.method} fees={f} price={trade.price_yen} settled={settled} />)}</div>;
  }
  const list = settled ? (trade.settlement ? [trade.settlement] : []) : trade.estimates;
  return <div className="fee-grid">{list.map((f) => <SellerFeeTable key={f.method} fees={f} price={trade.price_yen} settled={settled} />)}</div>;
}

export default function TradeDetail({ trade }: { trade: Trade }) {
  const seller = trade.viewer_role === "seller";
  const methodWord = seller ? "受け渡し方法" : "受け取り方法";
  // 配送先は配送の取引（承認前は配送を希望した依頼）だけで表示する
  const shippingInvolved = trade.selected_method === "shipping"
    || (trade.selected_method === null && trade.status === "pending" && trade.requested_methods.includes("shipping") && trade.shipping_destination !== null);
  const history = [
    { label: "依頼", at: trade.created_at },
    { label: "承認", at: trade.approved_at },
    { label: "模擬決済", at: trade.paid_at },
    { label: "ボックスへの投入", at: trade.box_deposited_at },
    { label: "取引完了", at: trade.completed_at },
  ].filter((h): h is { label: string; at: string } => !!h.at);

  return (
    <div className="trade-detail">
      <dl className="trade-facts">
        <div><dt>希望された{methodWord}</dt><dd>{trade.requested_methods.map((m) => DELIVERY_METHOD_LABELS[m]).join("・")}</dd></div>
        {trade.selected_method && <div><dt>決まった{methodWord}</dt><dd>{DELIVERY_METHOD_LABELS[trade.selected_method]}</dd></div>}
        {history.map((h) => <div key={h.label}><dt>{h.label}</dt><dd>{formatDate(h.at)}</dd></div>)}
      </dl>

      {trade.settlement_status === "estimated" && <>
        <h3 className="trade-sub">{seller ? "受取見込額" : "支払い見込み"} <small>確定前の見込みです</small></h3>
        <FeeTables trade={trade} settled={false} />
      </>}
      {trade.settlement_status === "mock_settled" && <>
        <h3 className="trade-sub">{seller ? "模擬精算額" : "模擬支払額"} <small>実際の請求・送金はありません</small></h3>
        <FeeTables trade={trade} settled />
      </>}
      {trade.settlement_status === "none" && (trade.status === "rejected" || trade.status === "cancelled") && <p className="trade-muted">成立しなかった取引のため、金額の精算はありません。</p>}

      {shippingInvolved && (
        <section className="mock-shipping" aria-label="配送">
          <h3 className="trade-sub">配送 <small>模擬配送です</small></h3>
          <dl className="trade-facts">
            {trade.mock_tracking_number && <div><dt>模擬追跡番号</dt><dd className="mono">{trade.mock_tracking_number}</dd></div>}
            {trade.shipping_destination && <div><dt>{seller ? "発送先" : "お届け先"}</dt><dd>〒{trade.shipping_destination.postal_code} {trade.shipping_destination.address_line}</dd></div>}
            {trade.viewer_role === "seller" && trade.quoted_shipping_yen !== null && <div><dt>模擬送料の見積</dt><dd>¥{yen(trade.quoted_shipping_yen)}</dd></div>}
            {trade.viewer_role === "seller" && trade.confirmed_shipping_yen !== null && <div><dt>模擬送料（確定）</dt><dd>¥{yen(trade.confirmed_shipping_yen)}</dd></div>}
          </dl>
          {seller && <small className="trade-muted">模擬送料はあなたの受取額から差し引かれます。</small>}
        </section>
      )}
    </div>
  );
}
