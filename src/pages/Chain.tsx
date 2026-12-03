import { CHAIN_STAGES } from "../data/chain";

const TONE_CLASS: Record<string, string> = {
  brand: "tag tag-brand",
  warn: "tag tag-warn",
  ok: "tag tag-ok",
  muted: "tag",
};

export default function Chain() {
  return (
    <div className="page">
      <div className="container">
        <div className="section-head" style={{ maxWidth: 720 }}>
          <div className="eyebrow">Operating chain</div>
          <h1 className="h2">一条链路，五个环节</h1>
          <p className="lead">
            每个环节都写清楚三件事：要做什么、看什么指标、最容易踩什么坑。
            看懂这张表，再进模拟器，你会知道每一步在赌什么。
          </p>
        </div>

        <div>
          {CHAIN_STAGES.map((stage) => (
            <article className="chain-item" key={stage.id}>
              <div className="chain-index">{stage.index}</div>
              <div className="chain-body">
                <h3>
                  {stage.name}
                  <span className={TONE_CLASS[stage.tagTone]}>{stage.tag}</span>
                </h3>
                <p className="chain-role">{stage.role}</p>
                <div className="chain-cols">
                  <div className="chain-col">
                    <h4>关键动作</h4>
                    <ul>
                      {stage.actions.map((a) => (
                        <li key={a}>{a}</li>
                      ))}
                    </ul>
                  </div>
                  <div className="chain-col metrics">
                    <h4>核心指标</h4>
                    <ul>
                      {stage.metrics.map((m) => (
                        <li key={m}>{m}</li>
                      ))}
                    </ul>
                  </div>
                  <div className="chain-col">
                    <h4>常见坑</h4>
                    <div className="pitfall">{stage.pitfall}</div>
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>
      </div>
    </div>
  );
}
