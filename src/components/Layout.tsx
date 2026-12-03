import { Outlet, NavLink, Link, useLocation } from "react-router-dom";

const NAV = [
  { to: "/chain", label: "业务链路" },
  { to: "/markets", label: "市场对比" },
  { to: "/simulator", label: "模拟沙盒" },
  { to: "/about", label: "关于" },
];

function Header() {
  return (
    <header className="site-header">
      <div className="inner">
        <Link to="/" className="logo" aria-label="越洋 OVERSEAS 首页">
          <span className="logo-mark">越</span>
          <span>
            越洋
            <small>OVERSEAS</small>
          </span>
        </Link>
        <nav className="nav" aria-label="主导航">
          {NAV.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                isActive ? "nav-link active" : "nav-link"
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>
        <Link to="/simulator" className="btn btn-primary btn-sm header-cta">
          开始模拟
        </Link>
      </div>
    </header>
  );
}

function Footer() {
  return (
    <footer className="site-footer">
      <div className="container">
        <div className="footer-grid">
          <div className="footer-brand">
            <div className="logo">
              <span className="logo-mark">越</span>
              <span>
                越洋
                <small>OVERSEAS</small>
              </span>
            </div>
            <p>
              一个人的跨境公司，把调研、采购、物流、运营、售后跑成一条完整链路。
            </p>
          </div>
          <div className="footer-col">
            <h4>站点</h4>
            <Link to="/chain">业务链路</Link>
            <Link to="/markets">市场对比</Link>
            <Link to="/simulator">模拟沙盒</Link>
            <Link to="/about">关于与免责</Link>
          </div>
          <div className="footer-col">
            <h4>四个样板市场</h4>
            <span style={{ display: "block", fontSize: 13, color: "var(--text-muted)", padding: "3px 0" }}>
              北美 · 欧洲 · 日本 · 东南亚
            </span>
            <span style={{ display: "block", fontSize: 13, color: "var(--text-faint)", padding: "3px 0" }}>
              数据为示意值，非真实报价
            </span>
          </div>
          <div className="footer-col">
            <h4>说明</h4>
            <span style={{ display: "block", fontSize: 13, color: "var(--text-muted)", padding: "3px 0" }}>
              全站为教学演示
            </span>
            <span style={{ display: "block", fontSize: 13, color: "var(--text-muted)", padding: "3px 0" }}>
              不产生真实交易
            </span>
          </div>
        </div>
        <p className="footer-disclaimer">
          免责声明：本站为个人跨境电商经营的模拟演示，所有品牌名、供应商、订单、金额、汇率与费率均为虚构或示意值，不构成任何投资、经营或税务建议。页面中的平台名称使用代号，不对应任何真实企业。若需实际开展跨境业务，请以目标市场的官方法规与平台政策为准。
        </p>
      </div>
    </footer>
  );
}

export default function Layout() {
  const location = useLocation();
  return (
    <>
      <Header />
      <main key={location.pathname}>
        <Outlet />
      </main>
      <Footer />
    </>
  );
}
