// 取引（モノの模擬購入依頼）の詳細。金額はすべて API が返した値だけを表示する。
import type { Fees, MockShippingStatus, Trade, TradeRole } from "../../api/trades";
import { DELIVERY_METHOD_LABELS, SHIPPING_STATUS_LABELS, yen } from "../marketplace/display";

const SHIPPING_STEPS: MockShippingStatus[] = ["mock_label_created", "mock_in_transit", "mock_delivered"];

export const SIMULATION_NOTE = "模擬取引です。実際の決済・配送・送金は行われません。";

/**
 * 1つの受け取り方法の金額内訳。閲覧者の立場の行だけを表示する。
 * 購入者: 商品代金・購入者の追加料金・支払額（販売手数料や出品者の受取額は表示しない）
 * 出品者: 商品代金・販売手数料・ボックス利用料・模擬送料・受取額（購入者の追加料金は表示しない）
 */
function FeeTable({ fees, role, settled }: { fees: Fees; role: TradeRole; settled: boolean }) {
  const price = fees.buyer_total_yen - fees.buyer_delivery_fee_yen;
  if (role === "buyer") {
    return (
      <div className="fee-table">
        <h4>{DELIVERY_METHOD_LABELS[fees.method]}</h4>
        <dl>
          <div><dt>商品代金</dt><dd>¥{yen(price)}</dd></div>
          <div><dt>{fees.method === "shipping" ? "配送手数料" : fees.method === "campus_box" ? "ボックス利用料" : "追加料金"}</dt><dd>{fees.buyer_delivery_fee_yen === 0 ? "なし" : `¥${yen(fees.buyer_delivery_fee_yen)}`}</dd></div>
          <div className="fee-total"><dt>{settled ? "模擬支払額" : "支払い見込み"}</dt><dd>¥{yen(fees.buyer_total_yen)}</dd></div>
        </dl>
      </div>
    );
  }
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

export default function TradeDetail({ trade, role }: { trade: Trade; role: TradeRole }) {
  // 購入者には送料（出品者側の差し引き）を見せないため、配送が関わるかは受け取り方法で判断する
  const shippingInvolved = trade.selected_method === "shipping"
    || (trade.status === "pending" && trade.requested_methods.includes("shipping") && trade.shipping_destination !== null);
  return (
    <div className="trade-detail">
      <p className="sim-note">{SIMULATION_NOTE}</p>
      <dl className="trade-facts">
        <div><dt>希望した受け取り方法</dt><dd>{trade.requested_methods.map((m) => DELIVERY_METHOD_LABELS[m]).join("・")}</dd></div>
        <div><dt>確定した受け取り方法</dt><dd>{trade.selected_method ? DELIVERY_METHOD_LABELS[trade.selected_method] : trade.status === "pending" ? "出品者の承認時に決まります" : "—"}</dd></div>
        {trade.purchase_id !== null && <div><dt>購入番号</dt><dd>#{trade.purchase_id}</dd></div>}
      </dl>

      {trade.settlement_status === "estimated" && <>
        <h3 className="trade-sub">見込額 <small>出品者の承認前のため確定していません</small></h3>
        <div className="fee-grid">{trade.estimates.map((f) => <FeeTable key={f.method} fees={f} role={role} settled={false} />)}</div>
      </>}
      {trade.settlement_status === "mock_settled" && trade.settlement && <>
        <h3 className="trade-sub">模擬精算額 <small>承認により確定（実際の請求・送金はありません）</small></h3>
        <div className="fee-grid"><FeeTable fees={trade.settlement} role={role} settled /></div>
      </>}
      {trade.settlement_status === "none" && <p className="trade-muted">拒否・取消された依頼のため、精算はありません。</p>}

      {shippingInvolved && (
        <section className="mock-shipping" aria-label="模擬配送">
          <h3 className="trade-sub">模擬配送 <small>MockShippingProvider による模擬連携</small></h3>
          <dl className="trade-facts">
            {role === "seller" && trade.quoted_shipping_yen !== null && <div><dt>模擬送料の見積</dt><dd>¥{yen(trade.quoted_shipping_yen)}</dd></div>}
            {role === "seller" && trade.confirmed_shipping_yen !== null && <div><dt>模擬送料（確定）</dt><dd>¥{yen(trade.confirmed_shipping_yen)}</dd></div>}
            {trade.mock_tracking_number && <div><dt>模擬追跡番号</dt><dd className="mono">{trade.mock_tracking_number}</dd></div>}
            {trade.shipping_destination && <div><dt>{role === "seller" ? "発送先" : "お届け先"}</dt><dd>〒{trade.shipping_destination.postal_code} {trade.shipping_destination.address_line}</dd></div>}
          </dl>
          {role === "seller" && <small className="trade-muted">模擬送料は出品者の受取額から差し引かれます。</small>}
          {trade.shipping_status && (
            <ol className="ship-steps" aria-label="模擬配送の状態">
              {SHIPPING_STEPS.map((s, i) => {
                const current = SHIPPING_STEPS.indexOf(trade.shipping_status!);
                return <li key={s} className={i < current ? "done" : i === current ? "current" : ""} aria-current={i === current ? "step" : undefined}>{SHIPPING_STATUS_LABELS[s]}</li>;
              })}
            </ol>
          )}
        </section>
      )}
    </div>
  );
}
