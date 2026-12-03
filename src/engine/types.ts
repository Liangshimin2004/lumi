export type MarketId = "na" | "eu" | "jp" | "sea";

export type ShippingMode = "sea" | "rail" | "air" | "express";

export type ReturnPolicy = "strict" | "standard" | "generous";

export type RiskLevel = "low" | "mid" | "high";

export interface Market {
  id: MarketId;
  name: string;
  region: string;
  currency: string;
  symbol: string;
  /** 1 单位当地货币 = 多少人民币（示意汇率） */
  fxToCNY: number;
  commissionRate: number;
  paymentFeeRate: number;
  dutyRate: number;
  /** 进口增值税，可抵扣时只影响现金流 */
  vatRate: number;
  vatDeductible: boolean;
  lastMileCNY: number;
  returnRate: number;
  /** 平台回款账期（天） */
  payoutDays: number;
  adAcos: number;
  /** 需求基准系数 */
  demandFactor: number;
  /** 一次性合规成本（人民币） */
  complianceCostCNY: number;
  platforms: string[];
  constraint: string;
  suitable: string;
  blurb: string;
}

export interface Sku {
  id: string;
  name: string;
  categoryId: string;
  categoryName: string;
  costCNY: number;
  packagingCNY: number;
  weightKg: number;
  /** 体积重（kg），头程按 max(实重, 体积重) 计费 */
  volumetricKg: number;
  moq: number;
  /** 按建议价、30 天窗口的基准需求量 */
  baseDemand: number;
  certs: string[];
  riskLevel: RiskLevel;
  note: string;
}

export interface Supplier {
  id: string;
  name: string;
  region: string;
  leadTimeDays: number;
  /** 采购价系数 */
  priceFactor: number;
  qcPassRate: number;
}

export interface Decisions {
  marketId: MarketId | null;
  skuId: string | null;
  supplierId: string | null;
  orderQty: number;
  shippingMode: ShippingMode;
  priceLocal: number | null;
  adBudgetCNY: number;
  promo: boolean;
  returnPolicy: ReturnPolicy;
}

export interface CostModel {
  skuName: string;
  unitCostCNY: number;
  packagingCNY: number;
  freightPerUnitCNY: number;
  dutyPerUnitCNY: number;
  /** 到仓成本：采购 + 包装 + 头程 + 关税 */
  landedPerUnitCNY: number;
  lastMilePerUnitCNY: number;
  returnPerUnitCNY: number;
  priceLocal: number;
  priceCNY: number;
  platformFeePerUnitCNY: number;
  /** 全包成本：到仓 + 平台费 + 尾程 + 退货摊销 */
  fullyLoadedPerUnitCNY: number;
  grossMarginRate: number;
  suggestedPriceLocal: number;
  suggestedPriceCNY: number;
}

export interface ScoreBreakdown {
  profit: number;
  cash: number;
  inventory: number;
  total: number;
}

export interface TimelineEntry {
  day: string;
  title: string;
  detail: string;
}

export interface Report {
  decision: Decisions;
  cost: CostModel;
  orderQty: number;
  sold: number;
  leftover: number;
  arrivalDay: number;
  sellingDays: number;
  stockoutDays: number;
  revenueCNY: number;
  refundCNY: number;
  cogsCNY: number;
  platformFeeCNY: number;
  lastMileCNY: number;
  adCNY: number;
  storageCNY: number;
  complianceCNY: number;
  netProfitCNY: number;
  netMargin: number;
  grossMargin: number;
  acos: number;
  cashStartCNY: number;
  cashEndCNY: number;
  cashLowCNY: number;
  receivableCNY: number;
  turnoverDays: number;
  score: ScoreBreakdown;
  suggestions: string[];
  timeline: TimelineEntry[];
}
