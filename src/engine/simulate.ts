import { getMarket } from "../data/markets";
import { getSku, getSupplier } from "../data/catalog";
import { computeCost, SHIPPING_LABEL, TRANSIT_DAYS } from "./calc";
import type { Decisions, Report, TimelineEntry } from "./types";

const CASH_START = 100000;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function payoutRatio(days: number): number {
  if (days <= 7) return 0.9;
  if (days <= 14) return 0.6;
  return 0.25;
}

export function runSimulation(decisions: Decisions): Report | null {
  const market = getMarket(decisions.marketId);
  const sku = getSku(decisions.skuId);
  const supplier = getSupplier(decisions.supplierId);
  const cost = computeCost(decisions);
  if (!market || !sku || !supplier || !cost) return null;

  const transit = TRANSIT_DAYS[decisions.shippingMode];
  const arrivalDay = supplier.leadTimeDays + transit;
  const sellingDays = Math.max(0, 30 - arrivalDay);
  const spendRatio = sellingDays / 30;

  const adLift = 1 + 0.35 * Math.log1p(decisions.adBudgetCNY / 500);
  const promoBoost = decisions.promo ? 1.25 : 1;
  const policyDemand =
    decisions.returnPolicy === "generous"
      ? 1.05
      : decisions.returnPolicy === "strict"
        ? 0.95
        : 1;
  const priceRatio =
    cost.suggestedPriceLocal / Math.max(0.01, cost.priceLocal);
  const demandFull =
    sku.baseDemand *
    market.demandFactor *
    Math.pow(priceRatio, 1.6) *
    adLift *
    promoBoost *
    policyDemand;
  const demandWindow = demandFull * spendRatio;

  const sold = Math.min(Math.round(demandWindow), decisions.orderQty);
  const stockoutDays =
    demandWindow > decisions.orderQty && demandWindow > 0
      ? Math.round(
          sellingDays * (1 - decisions.orderQty / demandWindow),
        )
      : 0;

  const policyFactor =
    decisions.returnPolicy === "generous"
      ? 1.4
      : decisions.returnPolicy === "strict"
        ? 0.75
        : 1;
  const effectiveReturn = Math.min(0.6, market.returnRate * policyFactor);
  const returned = Math.round(sold * effectiveReturn);
  const leftover = decisions.orderQty - sold;

  const revenue = sold * cost.priceCNY;
  const refund = returned * cost.priceCNY;
  const cogs = sold * cost.landedPerUnitCNY;
  const platformFee = sold * cost.platformFeePerUnitCNY;
  const lastMile = (sold + returned) * cost.lastMilePerUnitCNY;
  const ad = decisions.adBudgetCNY * spendRatio;
  const storage = leftover * 0.5 + 200;
  const compliance = market.complianceCostCNY;

  const netProfit =
    revenue - refund - cogs - platformFee - lastMile - ad - storage - compliance;
  const netMargin = revenue > 0 ? netProfit / revenue : 0;
  const acos = sold > 0 ? ad / revenue : 0;

  const outflow =
    decisions.orderQty * (cost.unitCostCNY + cost.packagingCNY) +
    decisions.orderQty * cost.freightPerUnitCNY +
    ad +
    storage +
    compliance;
  const inflow = revenue - refund - platformFee - lastMile;
  const received = inflow * payoutRatio(market.payoutDays);
  const cashEnd = CASH_START - outflow + received;
  const cashLow = CASH_START - outflow;
  const receivable = inflow - received;

  const avgInventory = (decisions.orderQty + leftover) / 2;
  const dailySold = sold / 30;
  const turnoverDays =
    dailySold > 0 ? Math.round(avgInventory / dailySold) : 999;

  const profitScore = clamp((netMargin / 0.22) * 100, 0, 100);
  const cashScore = clamp((cashEnd / CASH_START) * 100, 0, 100);
  const inventoryScore = clamp(
    100 -
      Math.abs(turnoverDays - 40) * 1.5 -
      (leftover / Math.max(1, decisions.orderQty)) * 40,
    0,
    100,
  );
  const total = Math.round(
    profitScore * 0.45 + cashScore * 0.3 + inventoryScore * 0.25,
  );

  const costBuckets = [
    { key: "采购与头程", value: cogs },
    { key: "平台佣金", value: platformFee },
    { key: "尾程物流", value: lastMile },
    { key: "广告投放", value: ad },
    { key: "合规成本", value: compliance },
    { key: "仓储", value: storage },
  ].sort((a, b) => b.value - a.value);

  const suggestions: string[] = [];
  if (arrivalDay >= 28) {
    suggestions.push(
      `本周期几乎无法销售：采购 ${supplier.leadTimeDays} 天 + 在途 ${transit} 天，到仓已是第 ${arrivalDay} 天。下批建议改空运，或提前一个周期备货。`,
    );
  }
  if (stockoutDays >= 3) {
    suggestions.push(
      `断货约 ${stockoutDays} 天，备货量低于实际需求。可以上调下单量，或缩短头程时效。`,
    );
  }
  if (decisions.orderQty > 0 && leftover / decisions.orderQty > 0.35) {
    suggestions.push(
      `滞销率 ${((leftover / decisions.orderQty) * 100).toFixed(0)}%，库存要 ${turnoverDays} 天才周转完。下单调减 20–30%，先小批量验证需求。`,
    );
  }
  if (revenue > 0 && netMargin < 0.1) {
    suggestions.push(
      `净利率只有 ${(netMargin * 100).toFixed(1)}%，最大成本项是「${costBuckets[0].key}」。先压这一项，再谈放量。`,
    );
  }
  if (acos > market.adAcos + 0.02 && sold > 0) {
    suggestions.push(
      `ACOS ${(acos * 100).toFixed(1)}%，高于该市场目标 ${(market.adAcos * 100).toFixed(0)}%。建议收窄关键词、先做精准词再放量。`,
    );
  }
  if (cashEnd < CASH_START * 0.5) {
    suggestions.push(
      `期末现金 ¥${Math.round(cashEnd).toLocaleString("zh-CN")}，而回款账期是 ${market.payoutDays} 天。下一批备货前要留足现金缓冲。`,
    );
  }
  if (suggestions.length === 0) {
    suggestions.push(
      "这一局结构健康：毛利、现金、库存都在合理区间，可以放大下单量做一次规模测试。",
    );
  }

  const timeline: TimelineEntry[] = [
    {
      day: "D0",
      title: "下单采购",
      detail: `${supplier.name} · ${decisions.orderQty} 件，采购与头程开始占用现金`,
    },
    {
      day: `D${supplier.leadTimeDays}`,
      title: "生产完成",
      detail: `验货合格率约 ${(supplier.qcPassRate * 100).toFixed(1)}%`,
    },
    {
      day: `D${arrivalDay}`,
      title: "到仓上架",
      detail:
        arrivalDay > 30
          ? `${SHIPPING_LABEL[decisions.shippingMode]}在途 ${transit} 天，已超出本周期`
          : `${SHIPPING_LABEL[decisions.shippingMode]}在途 ${transit} 天，开始销售`,
    },
    {
      day: "D30",
      title: "本周期结算",
      detail: `售出 ${sold} 件，净利 ¥${Math.round(netProfit).toLocaleString("zh-CN")}`,
    },
    {
      day: `D${30 + market.payoutDays}`,
      title: "平台回款",
      detail: `待回款约 ¥${Math.round(receivable).toLocaleString("zh-CN")}`,
    },
  ];

  return {
    decision: decisions,
    cost,
    orderQty: decisions.orderQty,
    sold,
    leftover,
    arrivalDay,
    sellingDays,
    stockoutDays,
    revenueCNY: revenue,
    refundCNY: refund,
    cogsCNY: cogs,
    platformFeeCNY: platformFee,
    lastMileCNY: lastMile,
    adCNY: ad,
    storageCNY: storage,
    complianceCNY: compliance,
    netProfitCNY: netProfit,
    netMargin,
    grossMargin: cost.grossMarginRate,
    acos,
    cashStartCNY: CASH_START,
    cashEndCNY: cashEnd,
    cashLowCNY: cashLow,
    receivableCNY: receivable,
    turnoverDays,
    score: {
      profit: Math.round(profitScore),
      cash: Math.round(cashScore),
      inventory: Math.round(inventoryScore),
      total,
    },
    suggestions: suggestions.slice(0, 4),
    timeline,
  };
}
