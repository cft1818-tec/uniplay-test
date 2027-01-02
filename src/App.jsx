
import { useEffect, useState } from "react";
import {
  NavLink,
  Route,
  Routes,
  useLocation
} from "react-router-dom";

import {
  Clapperboard,
  Compass,
  Database,
  Search,
  Menu,
  X
} from "lucide-react";

import Home from "./pages/Home.jsx";
import SearchPage from "./pages/Search.jsx";
import Details from "./pages/Details.jsx";
import ProviderTest from "./pages/ProviderTest.jsx";
import NotFound from "./pages/NotFound.jsx";
import SearchBar from "./components/search/SearchBar.jsx";

const ADSTERRA_SCRIPT_URL =
  "https://aarems.org/1/05077d41159b882a4c0c5d263dfe3b4d";

function Shell() {
  const [menuOpen, setMenuOpen] = useState(false);
  const location = useLocation();

  // Global Adsterra Popunder
  useEffect(() => {
    const existingScript = document.querySelector(
      'script[data-uniplay-adsterra="true"]'
    );

    if (existingScript) return;

    const script = document.createElement("script");

    script.src = ADSTERRA_SCRIPT_URL;
    script.setAttribute("data-cfasync", "false");
    script.setAttribute("data-uniplay-adsterra", "true");

    document.body.appendChild(script);
  }, []);

  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname]);

  const links = [
    { to: "/", label: "Discover", icon: Compass, end: true },
    { to: "/search", label: "Search", icon: Search },
    { to: "/testing", label: "API Lab", icon: Database }
  ];

  return (
    <div className="app-shell">
      <aside className={`sidebar ${menuOpen ? "sidebar-open" : ""}`}>
        <div className="brand">
          <span className="brand-mark">
            <Clapperboard size={19} />
          </span>
          <span>
            UNIPLAY<span className="brand-light"> TEST</span>
          </span>
        </div>

        <div className="side-caption">WORKSPACE</div>

        <nav className="side-nav">
          {links.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `nav-link ${isActive ? "active" : ""}`
              }
            >
              <Icon size={18} />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div className="status-dot" />
          <div>
            <b>AIO metadata</b>
            <small>Primary provider</small>
          </div>
        </div>
      </aside>

      {menuOpen && (
        <button
          className="mobile-scrim"
          aria-label="Close menu"
          onClick={() => setMenuOpen(false)}
        />
      )}

      <main className="main-area">
        <header className="topbar">
          <button
            className="icon-button mobile-menu"
            onClick={() => setMenuOpen(value => !value)}
            aria-label="Toggle menu"
          >
            {menuOpen ? <X size={20} /> : <Menu size={20} />}
          </button>

          <div className="topbar-title">
            <span className="eyebrow">METADATA EXPLORER</span>
            <b>Discover content</b>
          </div>

          <div className="top-search">
            <SearchBar compact />
          </div>

          <div className="topbar-chip">
            <span className="live-dot" />
            API online
          </div>
        </header>

        <div className="page-wrap">
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/search" element={<SearchPage />} />
            <Route path="/details/:type/:id" element={<Details />} />
            <Route path="/testing" element={<ProviderTest />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </div>

        <footer className="footer">
          <span>UNIPLAY TEST</span>
          <span>
            Metadata powered by AIO · Suggestions powered by IMDb
          </span>
        </footer>
      </main>

      <nav className="mobile-bottom-nav">
        {links.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              isActive ? "mobile-nav-item active" : "mobile-nav-item"
            }
          >
            <Icon size={19} />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}

export default function App() {
  return <Shell />;
}
