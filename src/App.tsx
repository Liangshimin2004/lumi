import { HashRouter, Route, Routes } from "react-router-dom";
import Layout from "./components/Layout";
import Home from "./pages/Home";
import Chain from "./pages/Chain";
import Markets from "./pages/Markets";
import Simulator from "./pages/Simulator";
import About from "./pages/About";

export default function App() {
  return (
    <HashRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Home />} />
          <Route path="chain" element={<Chain />} />
          <Route path="markets" element={<Markets />} />
          <Route path="simulator" element={<Simulator />} />
          <Route path="about" element={<About />} />
          <Route path="*" element={<Home />} />
        </Route>
      </Routes>
    </HashRouter>
  );
}
