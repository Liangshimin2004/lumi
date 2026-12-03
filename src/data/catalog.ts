import type { Sku, Supplier } from "../engine/types";

/** 品类与 SKU。成本单位：人民币；重量单位：kg。全部为示意数据。 */
export const SKUS: Sku[] = [
  {
    id: "fold-box",
    name: "折叠收纳箱",
    categoryId: "home",
    categoryName: "家居小件",
    costCNY: 28,
    packagingCNY: 4,
    weightKg: 0.9,
    volumetricKg: 1.8,
    moq: 200,
    baseDemand: 450,
    certs: [],
    riskLevel: "low",
    note: "体积偏大，按体积重计费更贵",
  },
  {
    id: "silicone-kit",
    name: "硅胶厨房三件套",
    categoryId: "home",
    categoryName: "家居小件",
    costCNY: 22,
    packagingCNY: 3,
    weightKg: 0.5,
    volumetricKg: 0.8,
    moq: 200,
    baseDemand: 380,
    certs: ["FDA 食品接触"],
    riskLevel: "low",
    note: "轻小件，物流友好，适合入门",
  },
  {
    id: "pet-bowl",
    name: "宠物慢食碗",
    categoryId: "pet",
    categoryName: "宠物用品",
    costCNY: 18,
    packagingCNY: 2,
    weightKg: 0.35,
    volumetricKg: 0.6,
    moq: 300,
    baseDemand: 540,
    certs: [],
    riskLevel: "low",
    note: "轻小、复购高，是典型现金牛",
  },
  {
    id: "cat-board",
    name: "瓦楞猫抓板",
    categoryId: "pet",
    categoryName: "宠物用品",
    costCNY: 12,
    packagingCNY: 3,
    weightKg: 0.7,
    volumetricKg: 2.2,
    moq: 300,
    baseDemand: 350,
    certs: [],
    riskLevel: "low",
    note: "抛货、低客单，头程成本占比很高",
  },
  {
    id: "camp-light",
    name: "便携露营灯",
    categoryId: "outdoor",
    categoryName: "户外配件",
    costCNY: 45,
    packagingCNY: 4,
    weightKg: 0.28,
    volumetricKg: 0.35,
    moq: 100,
    baseDemand: 300,
    certs: ["UN38.3", "MSDS"],
    riskLevel: "high",
    note: "含锂电池，空运受限，合规门槛高",
  },
  {
    id: "fold-bucket",
    name: "折叠水桶",
    categoryId: "outdoor",
    categoryName: "户外配件",
    costCNY: 15,
    packagingCNY: 2,
    weightKg: 0.4,
    volumetricKg: 0.9,
    moq: 200,
    baseDemand: 420,
    certs: [],
    riskLevel: "low",
    note: "轻、便宜，爆发力强但同质化严重",
  },
];

export const SUPPLIERS: Supplier[] = [
  {
    id: "sup-dg",
    name: "东莞恒佳日用制品",
    region: "广东 · 东莞",
    leadTimeDays: 12,
    priceFactor: 1,
    qcPassRate: 0.97,
  },
  {
    id: "sup-yw",
    name: "义乌卓远家居用品",
    region: "浙江 · 义乌",
    leadTimeDays: 10,
    priceFactor: 0.92,
    qcPassRate: 0.94,
  },
  {
    id: "sup-sz",
    name: "深圳启宸宠物用品",
    region: "广东 · 深圳",
    leadTimeDays: 15,
    priceFactor: 1.05,
    qcPassRate: 0.985,
  },
  {
    id: "sup-nb",
    name: "宁波海拓户外装备",
    region: "浙江 · 宁波",
    leadTimeDays: 18,
    priceFactor: 1.08,
    qcPassRate: 0.98,
  },
];

export function getSku(id: string | null): Sku | null {
  if (!id) return null;
  return SKUS.find((s) => s.id === id) ?? null;
}

export function getSupplier(id: string | null): Supplier | null {
  if (!id) return null;
  return SUPPLIERS.find((s) => s.id === id) ?? null;
}
