import { useMemo, useState } from "react";
import { MARKETS } from "../data/markets";
import { SKUS, SUPPLIERS } from "../data/catalog";
import { computeCost } from "../engine/calc";
import { formatCNY, formatLocal, formatPct } from "../engine/format";
import type { Decisions } from "../engine/types";

const SUPPLIER_ID = SUPPLIERS[0].id;

export default function Markets() {
  const [skuId, setSkuId] = useState(SKUS[0].id);

  const rows = useMemo(() => {
    const base: Decisions = {
      marketId: "na",
      skuId,
      supplierId: SUPPLIER_ID,
      orderQty: 500,
      shippingMode: "sea",
      priceLocal: null,
      adBudgetCNY: 5000,
      promo: false,
      returnPolicy: "standard",
    };
    return MARKETS.map((market) => {
      const cost = computeCost({ ...base, marketId: market.id, priceLocal: null });
      return { market, cost };
    }).filter((r) => r.cost !== null) as {
      market: (typeof MARKETS)[number];
      cost: NonNullable<ReturnType<typeof computeCost>>;
    }[];
  }, [skuId]);

  const sku = SKUS.find((s) => s.id === skuId)!;

  const bestMargin = rows.reduce((a, b) =>
    b.cost.grossMarginRate > a.cost.grossMarginRate ? b : a,
  );
  const bestLanded = rows.reduce((a, b) =>
    b.cost.landedPerUnitCNY < a.cost.landedPerUnitCNY ? b : a,
  );
  const heaviestCompliance = rows.reduce((a, b) =>
    b.market.complianceCostCNY > a.market.complianceCostCNY ? b : a,
  );

  return (
    <div className="page">
      <div className="container">
        <div className="section-head" style={{ maxWidth: 720 }}>
          <div className="eyebrow">Markets</div>
          <h1 className="h2">同一件货，四个市场的账</h1>
          <p className="lead">
            用同一个 SKU、同一家供应商、同样的海运方式，换四个市场算一遍。
            差异不在商品，而在佣金、关税、尾程、退货和账期。
          </p>
        </div>

        <div className="chip-row" role="tablist" aria-label="选择 SKU">
          {SKUS.map((s) => (
            <button
              key={s.id}
              role="tab"
              aria-selected={s.id === skuId}
              className={s.id === skuId ? "chip active" : "chip"}
              onClick={() => setSkuId(s.id)}
            >
              {s.name}
            </button>
          ))}
        </div>

        <div className="market-note" style={{ marginBottom: 16 }}>
          <span className="tag tag-brand">{sku.categoryName}</span>
          <span className="tag">采购 ¥{sku.costCNY} / 件</span>
          <span className="tag">实重 {sku.weightKg}kg</span>
          <span className="tag">体积重 {sku.volumetricKg}kg</span>
          <span className="tag tag-warn">{sku.certs.join(" · ") || "无强制认证"}</span>
        </div>

        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>指标</th>
                {rows.map((r) => (
                  <th key={r.market.id}>{r.market.name}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr className="group-row">
                <td colSpan={5}>市场约束</td>
              </tr>
              <tr>
                <td>平台佣金</td>
                {rows.map((r) => (
                  <td key={r.market.id}>{formatPct(r.market.commissionRate, 0)}</td>
                ))}
              </tr>
              <tr>
                <td>关税 / 进口税</td>
                {rows.map((r) => (
                  <td key={r.market.id}>{formatPct(r.market.dutyRate, 1)}</td>
                ))}
              </tr>
              <tr>
                <td>进口 VAT</td>
                {rows.map((r) => (
                  <td key={r.market.id}>
                    {r.market.vatRate === 0
                      ? "—"
                      : `${formatPct(r.market.vatRate, 0)}${
                          r.market.vatDeductible ? " 可抵扣" : ""
                        }`}
                  </td>
                ))}
              </tr>
              <tr>
                <td>尾程 / 件</td>
                {rows.map((r) => (
                  <td key={r.market.id}>{formatCNY(r.market.lastMileCNY)}</td>
                ))}
              </tr>
              <tr>
                <td>退货率</td>
                {rows.map((r) => (
                  <td key={r.market.id}>{formatPct(r.market.returnRate, 0)}</td>
                ))}
              </tr>
              <tr>
                <td>回款账期</td>
                {rows.map((r) => (
                  <td key={r.market.id}>{r.market.payoutDays} 天</td>
                ))}
              </tr>
              <tr>
                <td>一次性合规成本</td>
                {rows.map((r) => (
                  <td key={r.market.id}>{formatCNY(r.market.complianceCostCNY)}</td>
                ))}
              </tr>

              <tr className="group-row">
                <td colSpan={5}>单件成本结构（海运）</td>
              </tr>
              <tr>
                <td>到仓成本</td>
                {rows.map((r) => (
                  <td
                    key={r.market.id}
                    className={r === bestLanded ? "good" : undefined}
                  >
                    {formatCNY(r.cost.landedPerUnitCNY, 2)}
                  </td>
                ))}
              </tr>
              <tr>
                <td>平台费（佣金 + 支付）</td>
                {rows.map((r) => (
                  <td key={r.market.id}>
                    {formatCNY(r.cost.platformFeePerUnitCNY, 2)}
                  </td>
                ))}
              </tr>
              <tr>
                <td>尾程 + 退货摊销</td>
                {rows.map((r) => (
                  <td key={r.market.id}>
                    {formatCNY(
                      r.cost.lastMilePerUnitCNY + r.cost.returnPerUnitCNY,
                      2,
                    )}
                  </td>
                ))}
              </tr>
              <tr>
                <td>落地成本（全包）</td>
                {rows.map((r) => (
                  <td key={r.market.id}>
                    {formatCNY(r.cost.fullyLoadedPerUnitCNY, 2)}
                  </td>
                ))}
              </tr>

              <tr className="group-row">
                <td colSpan={5}>结果（按 25% 目标净利率反推售价）</td>
              </tr>
              <tr>
                <td>建议售价</td>
                {rows.map((r) => (
                  <td key={r.market.id}>
                    {formatLocal(r.cost.suggestedPriceLocal, r.market)}
                  </td>
                ))}
              </tr>
              <tr>
                <td>折人民币</td>
                {rows.map((r) => (
                  <td key={r.market.id}>{formatCNY(r.cost.suggestedPriceCNY, 2)}</td>
                ))}
              </tr>
              <tr>
                <td>毛利率</td>
                {rows.map((r) => (
                  <td
                    key={r.market.id}
                    className={r === bestMargin ? "accent" : undefined}
                  >
                    {formatPct(r.cost.grossMarginRate)}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>

        <p className="hero-note" style={{ marginTop: 12 }}>
          口径：同一供应商、海运、按 25% 目标净利率反推售价；汇率与费率均为示意值。
        </p>

        <div className="grid grid-3" style={{ marginTop: 32 }}>
          <div className="card">
            <div className="card-title">毛利率最高</div>
            <div className="stat-value" style={{ fontSize: 26, marginTop: 8 }}>
              {bestMargin.market.name}
            </div>
            <div className="stat-sub">
              {formatPct(bestMargin.cost.grossMarginRate)} · 建议售价{" "}
              {formatLocal(bestMargin.cost.suggestedPriceLocal, bestMargin.market)}
            </div>
          </div>
          <div className="card">
            <div className="card-title">到仓最便宜</div>
            <div className="stat-value" style={{ fontSize: 26, marginTop: 8 }}>
              {bestLanded.market.name}
            </div>
            <div className="stat-sub">
              到仓 {formatCNY(bestLanded.cost.landedPerUnitCNY, 2)} / 件
            </div>
          </div>
          <div className="card">
            <div className="card-title">合规成本最重</div>
            <div className="stat-value" style={{ fontSize: 26, marginTop: 8 }}>
              {heaviestCompliance.market.name}
            </div>
            <div className="stat-sub">
              一次性 {formatCNY(heaviestCompliance.market.complianceCostCNY)}，
              小批量很难摊平
            </div>
          </div>
        </div>

        <div className="grid grid-2" style={{ marginTop: 16 }}>
          {rows.map((r) => (
            <div className="card" key={r.market.id}>
              <div className="card-title">
                {r.market.name}
                <span className="tag">{r.market.currency}</span>
              </div>
              <p className="card-desc">{r.market.blurb}</p>
              <div className="market-note">
                <span className="tag tag-warn">{r.market.constraint}</span>
                <span className="tag">适合：{r.market.suitable}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
