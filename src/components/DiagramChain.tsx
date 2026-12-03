function Node({
  x,
  y = 8,
  title,
  sub,
  brand = false,
}: {
  x: number;
  y?: number;
  title: string;
  sub: string;
  brand?: boolean;
}) {
  return (
    <g className={brand ? "dg-node is-brand" : "dg-node"}>
      <rect x={x} y={y} width={168} height={64} rx={8} />
      <text className="t" x={x + 84} y={y + 28} textAnchor="middle">
        {title}
      </text>
      <text className="s" x={x + 84} y={y + 50} textAnchor="middle">
        {sub}
      </text>
    </g>
  );
}

export default function DiagramChain() {
  return (
    <div className="diagram-card">
      <svg
        viewBox="0 0 720 208"
        role="img"
        aria-label="跨境电商经营闭环：市场调研、选品采购、跨境物流、店铺运营、售后服务，再回到复盘迭代"
      >
        <defs>
          <marker
            id="chain-arw"
            viewBox="0 0 8 8"
            refX="7"
            refY="4"
            markerWidth="8"
            markerHeight="8"
            markerUnits="userSpaceOnUse"
            orient="auto"
          >
            <path d="M1 1 L7 4 L1 7 Z" fill="var(--text-faint)" />
          </marker>
        </defs>

        <Node x={40} title="市场调研" sub="需求 · 竞品 · 定价" />
        <Node x={268} title="选品采购" sub="打样 · 验货 · 起订量" />
        <Node x={496} title="跨境物流" sub="头程 · 清关 · 尾程" brand />
        <Node x={496} y={136} title="店铺运营" sub="上架 · 广告 · 评价" />
        <Node x={268} y={136} title="售后服务" sub="退货 · 退款 · 纠纷" />

        <path className="dg-arrow" d="M208 40 H268" markerEnd="url(#chain-arw)" />
        <path className="dg-arrow" d="M436 40 H496" markerEnd="url(#chain-arw)" />
        <path className="dg-arrow" d="M580 72 V136" markerEnd="url(#chain-arw)" />
        <path className="dg-arrow" d="M496 168 H436" markerEnd="url(#chain-arw)" />
        <path
          className="dg-arrow"
          d="M268 168 H136 Q124 168 124 156 V72"
          markerEnd="url(#chain-arw)"
        />

        <rect className="dg-cap" x={144} y={96} width={96} height={24} rx={12} />
        <text className="dg-cap-text" x={192} y={112} textAnchor="middle">
          复购 · 迭代
        </text>
      </svg>
      <div className="diagram-foot">
        一次完整的经营周期，五个环节首尾相接；跨境物流是成本与体验的命门。
      </div>
    </div>
  );
}
