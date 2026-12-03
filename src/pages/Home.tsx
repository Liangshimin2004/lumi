import { Link } from "react-router-dom";
import DiagramChain from "../components/DiagramChain";
import { MARKETS } from "../data/markets";
import { SKUS } from "../data/catalog";

const STATS = [
  { value: "4", label: "样板市场", sub: "北美 · 欧洲 · 日本 · 东南亚" },
  { value: String(SKUS.length), label: "模拟 SKU", sub: "家居 · 宠物 · 户外" },
  { value: "5", label: "业务环节", sub: "调研到售后完整闭环" },
  { value: "30", label: "天一个周期", sub: "4 个阶段，每步都有代价" },
];

export default function Home() {
  return (
    <>
      <section className="hero">
        <div className="container hero-grid">
          <div>
            <span className="badge-sim">Simulated · 模拟演示</span>
            <h1>
              一个人的
              <br />
              跨境公司
            </h1>
            <p className="lead">
              把市场调研、选品采购、跨境物流、店铺运营、售后服务，
              跑成一条能算清成本和现金流的完整链路。
            </p>
            <div className="hero-actions">
              <Link to="/simulator" className="btn btn-primary">
                开始一次 30 天经营 <span className="arrow">→</span>
              </Link>
              <Link to="/chain" className="btn btn-ghost">
                先看业务链路
              </Link>
            </div>
            <p className="hero-note">
              全站数据为示意值 · 不产生真实交易 · 不构成经营建议
            </p>
          </div>

          <div className="hero-panel" aria-label="经营结算示意">
            <div className="hero-panel-head">
              <span>30 天经营结算 · 示意</span>
              <span className="tag tag-warn">SIMULATED</span>
            </div>
            <div className="hero-metric">
              <span>周期净利</span>
              <strong>¥ 18,420</strong>
            </div>
            <div className="hero-rows">
              <div>
                <span>营业收入</span>
                <b>¥ 86,400</b>
              </div>
              <div>
                <span>到岸成本</span>
                <b className="neg">−¥ 41,200</b>
              </div>
              <div>
                <span>平台与物流</span>
                <b className="neg">−¥ 16,780</b>
              </div>
              <div>
                <span>广告与合规</span>
                <b className="neg">−¥ 10,000</b>
              </div>
            </div>
            <div className="hero-panel-foot">
              <span>净利率 21.3%</span>
              <span>期末现金 ¥ 62,100</span>
            </div>
          </div>
        </div>
      </section>

      <section className="section tight">
        <div className="container">
          <div className="grid grid-4">
            {STATS.map((s) => (
              <div className="stat" key={s.label}>
                <div className="stat-value">{s.value}</div>
                <div className="stat-label">{s.label}</div>
                <div className="stat-sub">{s.sub}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="section-head">
            <div className="eyebrow">Operating loop</div>
            <h2 className="h2">五个环节，首尾相接</h2>
            <p className="lead">
              每个环节都有输入、决策和指标。把它串起来看，才知道钱是在哪一步被吃掉的。
            </p>
          </div>
          <DiagramChain />
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="section-head">
            <div className="eyebrow">Markets</div>
            <h2 className="h2">四个样板市场，而不是“全球”</h2>
            <p className="lead">
              同一件货放进不同市场，成本结构完全不同。与其画一张世界地图，不如把四个市场的账算透。
            </p>
          </div>
          <div className="grid grid-4">
            {MARKETS.map((m) => (
              <Link
                to="/markets"
                className="card card-hover"
                key={m.id}
                style={{ display: "block" }}
              >
                <div className="card-title">{m.name}</div>
                <div className="card-desc">{m.region}</div>
                <div className="card-desc" style={{ color: "var(--text-faint)" }}>
                  {m.constraint}
                </div>
                <div className="market-note">
                  <span className="tag">{m.platforms.length} 个渠道</span>
                  <span className="tag">
                    退货 {(m.returnRate * 100).toFixed(0)}%
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="card cta-grid">
            <div>
              <div className="eyebrow">Sandbox</div>
              <h2 className="h2">亲手跑一局，比看流程图有用</h2>
              <p className="lead">
                选市场、选品、定采购量、选物流、定价、投广告——每一步都会改变最后的损益和现金流。
              </p>
              <div className="hero-actions">
                <Link to="/simulator" className="btn btn-primary">
                  进入模拟沙盒 <span className="arrow">→</span>
                </Link>
              </div>
            </div>
            <div className="preview">
              <div className="preview-row">
                <span>1 · 选市场与商品</span>
                <b>决定成本起点</b>
              </div>
              <div className="preview-row">
                <span>2 · 采购与头程</span>
                <b>决定到仓时间</b>
              </div>
              <div className="preview-row">
                <span>3 · 定价与投放</span>
                <b>决定卖得动吗</b>
              </div>
              <div className="preview-row">
                <span>4 · 结算与复盘</span>
                <b>决定还能不能继续</b>
              </div>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
