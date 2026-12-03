export interface ChainStage {
  id: string;
  index: string;
  name: string;
  en: string;
  role: string;
  actions: string[];
  metrics: string[];
  pitfall: string;
  tag: string;
  tagTone: "brand" | "warn" | "ok" | "muted";
}

export const CHAIN_STAGES: ChainStage[] = [
  {
    id: "research",
    index: "01",
    name: "市场调研",
    en: "Research",
    role: "决定做什么、卖给谁、卖多少钱——后面 80% 的成本在这里被写死。",
    actions: [
      "抓取目标市场的搜索词与评论，找未被满足的需求",
      "拆解竞品 listing：价格带、卖点、差评归因",
      "估算市场容量与竞争密度，排除红海伪需求",
      "用打分卡给候选品排序，而不是凭感觉",
    ],
    metrics: ["预估月搜索量", "竞品均价带", "差评集中度"],
    pitfall: "只看销量不看差评结构，容易选中「卖得动但退货高」的品。",
    tag: "成本起点",
    tagTone: "brand",
  },
  {
    id: "sourcing",
    index: "02",
    name: "选品采购",
    en: "Sourcing",
    role: "把需求翻译成一张能稳定交付的订单：价格、质量、交期。",
    actions: [
      "对比 3 家以上供应商，先打样再谈价",
      "确认 MOQ、生产周期、验货标准",
      "核算采购价 + 包装 + 头程的单件成本",
      "小批量试单，验证质量与退货率",
    ],
    metrics: ["单件采购成本", "验货合格率", "生产周期"],
    pitfall: "为压价换低价供应商，验货合格率下降 3%，退货成本远超省下的钱。",
    tag: "质量与成本",
    tagTone: "muted",
  },
  {
    id: "logistics",
    index: "03",
    name: "跨境物流",
    en: "Logistics",
    role: "跨境生意真正的分水岭：头程决定成本，尾程决定体验。",
    actions: [
      "头程比价：海运 / 铁路 / 空运 / 快递的时效与单价",
      "选择履约方式：平台仓、海外仓还是国内直发",
      "确认清关资料与关税、进口 VAT 处理",
      "计算尾程与逆向退货成本",
    ],
    metrics: ["头程单件成本", "在途天数", "尾程时效"],
    pitfall: "只算海运单价便宜，忽略 18 天在途——第一批货到仓时旺季已经过了。",
    tag: "成本命门",
    tagTone: "brand",
  },
  {
    id: "operations",
    index: "04",
    name: "店铺运营",
    en: "Operations",
    role: "同样的货，运营决定它能不能被看见、被点开、被下单。",
    actions: [
      "写 listing：标题关键词、主图、五点描述、A+ 页面",
      "投放广告：控制 ACOS，先跑精准词再放量",
      "策划促销与秒杀，管理评价与问答",
      "盯汇率与平台费率变化，动态调价",
    ],
    metrics: ["ACOS", "转化率", "自然流量占比"],
    pitfall: "广告预算一次性打满，ACOS 失控但转化没跟上，钱烧在无效词上。",
    tag: "增长杠杆",
    tagTone: "muted",
  },
  {
    id: "aftersales",
    index: "05",
    name: "售后服务",
    en: "After-sales",
    role: "售后不是成本中心，它决定账号能不能活下去、复购能不能发生。",
    actions: [
      "设定退货与退款策略，区分「可挽回」与「必退」",
      "处理纠纷与差评，控制平台绩效指标",
      "分析退货原因，反向推动选品与包装改进",
      "沉淀客服话术与 SLA，降低响应时长",
    ],
    metrics: ["退货率", "ODR 订单缺陷率", "平均响应时长"],
    pitfall: "为省退款和买家硬刚，ODR 超标导致账号受限，前期投入全部归零。",
    tag: "生死线",
    tagTone: "warn",
  },
];
