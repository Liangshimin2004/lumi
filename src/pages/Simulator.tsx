import { useEffect } from "react";
import { Link } from "react-router-dom";
import { MARKETS, getMarket } from "../data/markets";
import { SKUS, SUPPLIERS, getSku, getSupplier } from "../data/catalog";
import {
  FREIGHT_RATE,
  SHIPPING_LABEL,
  TRANSIT_DAYS,
  computeCost,
} from "../engine/calc";
import {
  formatCNY,
  formatLocal,
  formatNumber,
  formatPct,
} from "../engine/format";
import { useSimulation } from "../store/simulation";
import type { ReturnPolicy, ShippingMode } from "../engine/types";

const STEP_LABELS = [
  { n: 1, title: "选市场与商品", sub: "决定成本起点" },
  { n: 2, title: "采购与头程", sub: "决定到仓时间" },
  { n: 3, title: "定价与投放", sub: "决定卖得动吗" },
  { n: 4, title: "结算与复盘", sub: "决定还能不能继续" },
];

const SHIP_MODES: ShippingMode[] = ["sea", "rail", "air", "express"];

const RETURN_OPTIONS: { id: ReturnPolicy; title: string; desc: string }[] = [
  { id: "strict", title: "严格退货", desc: "退货率 ×0.75，但转化会降 5%" },
  { id: "standard", title: "标准策略", desc: "按市场基准退货率处理" },
  { id: "generous", title: "宽松退货", desc: "退货率 ×1.4，转化 +5%，评分更稳" },
];

export default function Simulator() {
  const { decisions, step, report, update, goTo, prev, next, run, reset } =
    useSimulation();

  const market = getMarket(decisions.marketId);
  const sku = getSku(decisions.skuId);
  const supplier = getSupplier(decisions.supplierId);
  const cost = computeCost(decisions);

  const priceLocal = decisions.priceLocal ?? cost?.suggestedPriceLocal ?? 0;

  useEffect(() => {
    if (sku && decisions.orderQty < sku.moq) {
      update({ orderQty: sku.moq });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sku?.id]);

  useEffect(() => {
    if (step === 3 && cost && decisions.priceLocal === null) {
      update({ priceLocal: cost.suggestedPriceLocal });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, decisions.priceLocal]);

  const canLeaveStep1 = Boolean(decisions.marketId && decisions.skuId);
  const canLeaveStep2 = Boolean(decisions.supplierId);

  return (
    <div className="page">
      <div className="container">
        <div className="section-head" style={{ maxWidth: 720 }}>
          <div className="eyebrow">Sandbox</div>
          <h1 className="h2">30 天经营模拟</h1>
          <p className="lead">
            四个决策阶段，每一步都会改变结果。系统按同一套成本模型计算，
            不做隐藏加成。
          </p>
        </div>

        <div className="wizard">
          <aside className="steps" aria-label="模拟步骤">
            {STEP_LABELS.map((s) => (
              <div
                key={s.n}
                className={
                  step === s.n ? "step active" : step > s.n ? "step done" : "step"
                }
              >
                <span className="step-num">{step > s.n ? "✓" : s.n}</span>
                <span className="step-body">
                  {s.title}
                  <small>{s.sub}</small>
                </span>
              </div>
            ))}
          </aside>

          <section className="panel">
            {step === 1 && (
              <>
                <h2>先选市场和商品</h2>
                <p className="hint">
                  市场决定佣金、关税、尾程和回款账期；商品决定重量、认证和需求天花板。
                </p>

                <div className="field">
                  <div className="field-label">
                    <span>目标市场</span>
                    <span>{market ? market.currency : "未选择"}</span>
                  </div>
                  <div className="option-grid two">
                    {MARKETS.map((m) => (
                      <button
                        key={m.id}
                        className={
                          decisions.marketId === m.id ? "option active" : "option"
                        }
                        onClick={() => update({ marketId: m.id, priceLocal: null })}
                      >
                        <span className="option-title">{m.name}</span>
                        <span className="option-desc">{m.constraint}</span>
                        <span className="option-meta">
                          佣金 {formatPct(m.commissionRate, 0)} · 尾程 ¥
                          {m.lastMileCNY} · 账期 {m.payoutDays}d
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="field">
                  <div className="field-label">
                    <span>商品</span>
                    <span>{sku ? sku.categoryName : "未选择"}</span>
                  </div>
                  <div className="option-grid two">
                    {SKUS.map((s) => (
                      <button
                        key={s.id}
                        className={decisions.skuId === s.id ? "option active" : "option"}
                        onClick={() =>
                          update({ skuId: s.id, priceLocal: null, orderQty: s.moq })
                        }
                      >
                        <span className="option-title">
                          {s.name}
                          {s.riskLevel === "high" && (
                            <span className="tag tag-warn">高风险</span>
                          )}
                        </span>
                        <span className="option-desc">{s.note}</span>
                        <span className="option-meta">
                          采购 ¥{s.costCNY} · {s.weightKg}kg · MOQ {s.moq}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="panel-actions">
                  <span className="spacer" />
                  <button
                    className="btn btn-primary"
                    disabled={!canLeaveStep1}
                    onClick={next}
                  >
                    下一步：采购与头程 <span className="arrow">→</span>
                  </button>
                </div>
              </>
            )}

            {step === 2 && sku && (
              <>
                <h2>采购与头程</h2>
                <p className="hint">
                  供应商决定采购价和交期，物流方式决定在途时间。便宜和快，通常只能选一个。
                </p>

                <div className="field">
                  <div className="field-label">
                    <span>供应商</span>
                    <span>{supplier ? supplier.region : "未选择"}</span>
                  </div>
                  <div className="option-grid two">
                    {SUPPLIERS.map((s) => (
                      <button
                        key={s.id}
                        className={
                          decisions.supplierId === s.id ? "option active" : "option"
                        }
                        onClick={() => update({ supplierId: s.id })}
                      >
                        <span className="option-title">{s.name}</span>
                        <span className="option-desc">
                          验货合格率 {formatPct(s.qcPassRate, 1)} · 生产{" "}
                          {s.leadTimeDays} 天
                        </span>
                        <span className="option-meta">
                          采购价系数{" "}
                          <b>
                            {s.priceFactor === 1
                              ? "基准"
                              : `${s.priceFactor > 1 ? "+" : ""}${Math.round(
                                  (s.priceFactor - 1) * 100,
                                )}%`}
                          </b>
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="field">
                  <div className="field-label">
                    <span>下单数量</span>
                    <b>{formatNumber(decisions.orderQty)} 件</b>
                  </div>
                  <input
                    type="range"
                    min={sku.moq}
                    max={sku.moq * 4}
                    step={50}
                    value={decisions.orderQty}
                    onChange={(e) =>
                      update({ orderQty: Number(e.target.value) })
                    }
                  />
                  <div className="field-note">
                    MOQ {sku.moq} 件起订 · 下单越多，单件头程越便宜，但压的现金也越多
                  </div>
                </div>

                <div className="field">
                  <div className="field-label">
                    <span>头程方式</span>
                    <span>
                      在途{" "}
                      {supplier ? TRANSIT_DAYS[decisions.shippingMode] : 0} 天
                    </span>
                  </div>
                  <div className="option-grid two">
                    {SHIP_MODES.map((mode) => (
                      <button
                        key={mode}
                        className={
                          decisions.shippingMode === mode
                            ? "option active"
                            : "option"
                        }
                        onClick={() => update({ shippingMode: mode })}
                      >
                        <span className="option-title">
                          {SHIPPING_LABEL[mode]}
                        </span>
                        <span className="option-desc">
                          在途 {TRANSIT_DAYS[mode]} 天
                        </span>
                        <span className="option-meta">
                          ¥{FREIGHT_RATE[mode]}/kg 起
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                {cost && supplier && (
                  <div className="preview">
                    <div className="preview-row">
                      <span>到仓成本 / 件</span>
                      <b>{formatCNY(cost.landedPerUnitCNY, 2)}</b>
                    </div>
                    <div className="preview-row">
                      <span>预计到仓日</span>
                      <b>
                        D{supplier.leadTimeDays + TRANSIT_DAYS[decisions.shippingMode]}
                        {supplier.leadTimeDays +
                          TRANSIT_DAYS[decisions.shippingMode] >
                        30
                          ? "（超出本周期）"
                          : ""}
                      </b>
                    </div>
                    <div className="preview-row">
                      <span>采购 + 头程现金占用</span>
                      <b>
                        {formatCNY(
                          decisions.orderQty *
                            (cost.unitCostCNY +
                              cost.packagingCNY +
                              cost.freightPerUnitCNY),
                        )}
                      </b>
                    </div>
                  </div>
                )}

                <div className="panel-actions">
                  <button className="btn btn-ghost" onClick={prev}>
                    上一步
                  </button>
                  <button
                    className="btn btn-primary"
                    disabled={!canLeaveStep2}
                    onClick={next}
                  >
                    下一步：定价与投放 <span className="arrow">→</span>
                  </button>
                </div>
              </>
            )}

            {step === 3 && sku && market && cost && (
              <>
                <h2>定价与投放</h2>
                <p className="hint">
                  价格决定需求，也决定毛利；广告换曝光，但 ACOS 会吃掉利润。
                </p>

                <div className="field">
                  <div className="field-label">
                    <span>售价</span>
                    <b>{formatLocal(priceLocal, market)}</b>
                  </div>
                  <input
                    type="range"
                    min={Number((cost.suggestedPriceLocal * 0.7).toFixed(2))}
                    max={Number((cost.suggestedPriceLocal * 1.4).toFixed(2))}
                    step={market.currency === "JPY" ? 10 : 0.5}
                    value={priceLocal}
                    onChange={(e) =>
                      update({ priceLocal: Number(e.target.value) })
                    }
                  />
                  <div className="field-note">
                    建议售价 {formatLocal(cost.suggestedPriceLocal, market)} ·
                    当前毛利率 {formatPct(cost.grossMarginRate)}
                  </div>
                </div>

                <div className="field">
                  <div className="field-label">
                    <span>广告预算</span>
                    <b>{formatCNY(decisions.adBudgetCNY)}</b>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={20000}
                    step={500}
                    value={decisions.adBudgetCNY}
                    onChange={(e) =>
                      update({ adBudgetCNY: Number(e.target.value) })
                    }
                  />
                  <div className="field-note">
                    该市场目标 ACOS {formatPct(market.adAcos, 0)}；预算越多曝光越多，但边际递减
                  </div>
                </div>

                <div className="field">
                  <div className="field-label">
                    <span>促销</span>
                    <span>{decisions.promo ? "开启" : "关闭"}</span>
                  </div>
                  <button
                    className={decisions.promo ? "option active" : "option"}
                    onClick={() => update({ promo: !decisions.promo })}
                    style={{ width: "100%" }}
                  >
                    <span className="option-title">限时折扣</span>
                    <span className="option-desc">
                      需求 +25%，但直接压缩单件毛利
                    </span>
                  </button>
                </div>

                <div className="field">
                  <div className="field-label">
                    <span>售后策略</span>
                    <span>影响退货率与转化</span>
                  </div>
                  <div className="option-grid two">
                    {RETURN_OPTIONS.map((r) => (
                      <button
                        key={r.id}
                        className={
                          decisions.returnPolicy === r.id
                            ? "option active"
                            : "option"
                        }
                        onClick={() => update({ returnPolicy: r.id })}
                      >
                        <span className="option-title">{r.title}</span>
                        <span className="option-desc">{r.desc}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="preview">
                  <div className="preview-row">
                    <span>全包成本 / 件</span>
                    <b>{formatCNY(cost.fullyLoadedPerUnitCNY, 2)}</b>
                  </div>
                  <div className="preview-row">
                    <span>单件毛利</span>
                    <b>
                      {formatCNY(cost.priceCNY - cost.fullyLoadedPerUnitCNY, 2)}
                    </b>
                  </div>
                  <div className="preview-row">
                    <span>毛利率</span>
                    <b>{formatPct(cost.grossMarginRate)}</b>
                  </div>
                </div>

                <div className="panel-actions">
                  <button className="btn btn-ghost" onClick={prev}>
                    上一步
                  </button>
                  <button className="btn btn-primary" onClick={run}>
                    运行 30 天 <span className="arrow">→</span>
                  </button>
                </div>
              </>
            )}

            {step === 4 && report && market && sku && (
              <>
                <div className="report-head">
                  <div>
                    <div className="eyebrow">30 天经营结算</div>
                    <h2>
                      {market.name} · {sku.name}
                    </h2>
                    <p className="hint">
                      {SHIPPING_LABEL[report.decision.shippingMode]} · 到仓 D
                      {report.arrivalDay} · 售出 {report.sold} 件 · 剩余{" "}
                      {report.leftover} 件
                    </p>
                  </div>
                  <div className="score">
                    <strong>{report.score.total}</strong>
                    <span>综合得分 / 100</span>
                  </div>
                </div>

                <div className="kpi-row">
                  <div className="kpi">
                    <span>本周期净利</span>
                    <strong style={{ color: report.netProfitCNY >= 0 ? undefined : "var(--danger)" }}>
                      {formatCNY(report.netProfitCNY)}
                    </strong>
                    <small>净利率 {formatPct(report.netMargin)}</small>
                  </div>
                  <div className="kpi">
                    <span>售出 / 下单</span>
                    <strong>
                      {report.sold}
                      <span style={{ fontSize: 14, color: "var(--text-faint)" }}>
                        {" "}
                        / {report.orderQty}
                      </span>
                    </strong>
                    <small>断货 {report.stockoutDays} 天</small>
                  </div>
                  <div className="kpi">
                    <span>期末现金</span>
                    <strong style={{ color: report.cashEndCNY < 0 ? "var(--danger)" : undefined }}>
                      {formatCNY(report.cashEndCNY)}
                    </strong>
                    <small>期初 {formatCNY(report.cashStartCNY)}</small>
                  </div>
                  <div className="kpi">
                    <span>库存周转</span>
                    <strong>
                      {report.turnoverDays >= 999 ? "—" : report.turnoverDays}
                      <span style={{ fontSize: 14, color: "var(--text-faint)" }}>
                        {" "}
                        天
                      </span>
                    </strong>
                    <small>ACOS {formatPct(report.acos, 0)}</small>
                  </div>
                </div>

                <div className="report-grid">
                  <div className="report-block">
                    <h3>损益表</h3>
                    <div className="pl-row">
                      <span>营业收入</span>
                      <span className="pos">+{formatCNY(report.revenueCNY)}</span>
                    </div>
                    <div className="pl-row">
                      <span>退款</span>
                      <span className="neg">−{formatCNY(report.refundCNY)}</span>
                    </div>
                    <div className="pl-row">
                      <span>到岸成本</span>
                      <span className="neg">−{formatCNY(report.cogsCNY)}</span>
                    </div>
                    <div className="pl-row">
                      <span>平台佣金与支付</span>
                      <span className="neg">−{formatCNY(report.platformFeeCNY)}</span>
                    </div>
                    <div className="pl-row">
                      <span>尾程物流</span>
                      <span className="neg">−{formatCNY(report.lastMileCNY)}</span>
                    </div>
                    <div className="pl-row">
                      <span>广告投放</span>
                      <span className="neg">−{formatCNY(report.adCNY)}</span>
                    </div>
                    <div className="pl-row">
                      <span>仓储与合规</span>
                      <span className="neg">
                        −{formatCNY(report.storageCNY + report.complianceCNY)}
                      </span>
                    </div>
                    <div className="pl-row total">
                      <span>净利</span>
                      <span className={report.netProfitCNY >= 0 ? "pos" : "neg"}>
                        {formatCNY(report.netProfitCNY)}
                      </span>
                    </div>
                  </div>

                  <div className="report-block">
                    <h3>现金流</h3>
                    <div className="pl-row">
                      <span>期初现金</span>
                      <span>{formatCNY(report.cashStartCNY)}</span>
                    </div>
                    <div className="pl-row">
                      <span>本周期支出</span>
                      <span className="neg">
                        −{formatCNY(report.cashStartCNY - report.cashLowCNY)}
                      </span>
                    </div>
                    <div className="pl-row">
                      <span>已回款</span>
                      <span className="pos">
                        +
                        {formatCNY(
                          report.cashEndCNY -
                            report.cashStartCNY +
                            (report.cashStartCNY - report.cashLowCNY),
                        )}
                      </span>
                    </div>
                    <div className="pl-row total">
                      <span>期末现金</span>
                      <span className={report.cashEndCNY >= 0 ? "" : "neg"}>
                        {formatCNY(report.cashEndCNY)}
                      </span>
                    </div>
                    <div className="pl-row">
                      <span>待回款</span>
                      <span>{formatCNY(report.receivableCNY)}</span>
                    </div>

                    <h3 style={{ marginTop: 24 }}>评分拆解</h3>
                    <div className="bar-row">
                      <div className="bar-top">
                        <span>盈利</span>
                        <b>{report.score.profit}</b>
                      </div>
                      <div className="bar">
                        <i style={{ width: `${report.score.profit}%` }} />
                      </div>
                    </div>
                    <div className="bar-row">
                      <div className="bar-top">
                        <span>现金</span>
                        <b>{report.score.cash}</b>
                      </div>
                      <div className="bar">
                        <i style={{ width: `${report.score.cash}%` }} />
                      </div>
                    </div>
                    <div className="bar-row">
                      <div className="bar-top">
                        <span>库存</span>
                        <b>{report.score.inventory}</b>
                      </div>
                      <div className="bar">
                        <i
                          style={{ width: `${report.score.inventory}%` }}
                          className={
                            report.score.inventory < 40 ? "bad" : undefined
                          }
                        />
                      </div>
                    </div>
                  </div>
                </div>

                <div className="report-grid" style={{ marginTop: 24 }}>
                  <div className="report-block">
                    <h3>关键时间点</h3>
                    <div className="timeline">
                      {report.timeline.map((t) => (
                        <div className="tl-item" key={t.day + t.title}>
                          <span className="tl-dot" />
                          <span className="tl-day">{t.day}</span>
                          <span className="tl-text">
                            <b>{t.title}</b>
                            <span>{t.detail}</span>
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="report-block">
                    <h3>复盘建议</h3>
                    <div className="suggestions">
                      {report.suggestions.map((s) => (
                        <div className="suggestion" key={s}>
                          {s}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="panel-actions">
                  <button className="btn btn-ghost" onClick={reset}>
                    重新开一局
                  </button>
                  <button className="btn btn-primary" onClick={() => goTo(3)}>
                    调整决策再跑一次 <span className="arrow">→</span>
                  </button>
                </div>
              </>
            )}

            {step === 4 && !report && (
              <>
                <h2>还没有结算数据</h2>
                <p className="hint">请先完成前面的决策，再运行模拟。</p>
                <div className="panel-actions">
                  <button className="btn btn-primary" onClick={() => goTo(1)}>
                    回到第一步
                  </button>
                </div>
              </>
            )}
          </section>
        </div>

        <div className="card" style={{ marginTop: 32 }}>
          <div className="card-title">不想自己算？</div>
          <p className="card-desc">
            先在市场对比页把四个市场的账摊开看，再回来做决策会更有方向。
          </p>
          <p style={{ marginTop: 16 }}>
            <Link to="/markets" className="btn btn-ghost btn-sm">
              去看市场对比 <span className="arrow">→</span>
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
