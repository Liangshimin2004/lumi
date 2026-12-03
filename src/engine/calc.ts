import { getMarket } from "../data/markets";
import { getSku, getSupplier } from "../data/catalog";
import type { CostModel, Decisions, Market, ShippingMode } from "./types";

/** 目标净利率（用于反推建议售价） */
export const TARGET_MARGIN = 0.25;

/** 头程单价：人民币 / kg */
export const FREIGHT_RATE: Record<ShippingMode, number> = {
  sea: 4,
  rail: 9,
  air: 22,
  express: 38,
};

/** 头程在途天数 */
export const TRANSIT_DAYS: Record<ShippingMode, number> = {
  sea: 18,
  rail: 13,
  air: 6,
  express: 3,
};

export const SHIPPING_LABEL: Record<ShippingMode, string> = {
  sea: "海运",
  rail: "铁路",
  air: "空运",
  express: "国际快递",
};

export const PER_UNIT_HANDLING = 3;
export const EXPRESS_HANDLING = 4.5;

export function roundLocalPrice(value: number, currency: string): number {
  if (currency === "JPY") return Math.max(1, Math.round(value));
  return Math.max(0.99, Math.round(value) - 0.01);
}

export function computeCost(decisions: Decisions): CostModel | null {
  const market = getMarket(decisions.marketId);
  const sku = getSku(decisions.skuId);
  const supplier = getSupplier(decisions.supplierId);
  if (!market || !sku || !supplier) return null;

  const unitCost = sku.costCNY * supplier.priceFactor;
  const packaging = sku.packagingCNY;
  const chargeableKg = Math.max(sku.weightKg, sku.volumetricKg);
  const handling =
    decisions.shippingMode === "express" ? EXPRESS_HANDLING : PER_UNIT_HANDLING;
  const freight = Math.max(8, chargeableKg * FREIGHT_RATE[decisions.shippingMode] + handling);
  const duty = (unitCost + packaging) * market.dutyRate;

  const landed = unitCost + packaging + freight + duty;
  const lastMile = market.lastMileCNY;
  const returnRate = market.returnRate;

  // 建议售价需同时覆盖：到仓成本 + 尾程 + 平台费 + 退货（退款 + 回寄）+ 目标净利
  const fixedBase = landed + lastMile * (1 + returnRate);
  const denominator =
    1 -
    TARGET_MARGIN -
    market.commissionRate -
    market.paymentFeeRate -
    returnRate;
  const suggestedPriceCNY =
    denominator > 0.05 ? fixedBase / denominator : fixedBase * 3;
  const suggestedPriceLocal = roundLocalPrice(
    suggestedPriceCNY / market.fxToCNY,
    market.currency,
  );

  const priceLocal = decisions.priceLocal ?? suggestedPriceLocal;
  const priceCNY = priceLocal * market.fxToCNY;
  const platformFee = priceCNY * (market.commissionRate + market.paymentFeeRate);
  const returnPerUnit = priceCNY * returnRate + lastMile * returnRate * 1.3;
  const fullyLoaded = landed + lastMile + platformFee + returnPerUnit;
  const grossMarginRate = priceCNY > 0 ? (priceCNY - fullyLoaded) / priceCNY : 0;

  return {
    skuName: sku.name,
    unitCostCNY: unitCost,
    packagingCNY: packaging,
    freightPerUnitCNY: freight,
    dutyPerUnitCNY: duty,
    landedPerUnitCNY: landed,
    lastMilePerUnitCNY: lastMile,
    returnPerUnitCNY: returnPerUnit,
    priceLocal,
    priceCNY,
    platformFeePerUnitCNY: platformFee,
    fullyLoadedPerUnitCNY: fullyLoaded,
    grossMarginRate,
    suggestedPriceLocal,
    suggestedPriceCNY,
  };
}

/** 同一 SKU 在四个市场的成本对比（统一用海运、首个供应商） */
export function compareMarkets(
  market: Market,
  decisions: Decisions,
): CostModel | null {
  return computeCost({ ...decisions, marketId: market.id });
}
