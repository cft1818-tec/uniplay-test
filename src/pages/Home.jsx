import { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  Database,
  Layers3
} from "lucide-react";
import { Link } from "react-router-dom";

import { getManifest } from "../services/aio/client.js";
import { getCatalogPage } from "../services/aio/catalog.js";

import HeroBanner from "../components/common/HeroBanner.jsx";
import ContentRow from "../components/common/ContentRow.jsx";
import SearchBar from "../components/search/SearchBar.jsx";

export default function Home() {
  const [manifest, setManifest] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();

    getManifest({ signal: controller.signal })
      .then(data => {
        setManifest(data);
        setError("");
      })
      .catch(err => {
        if (err.name !== "AbortError") {
          setError(err.message || "Could not load AIO manifest.");
        }
      });

    return () => controller.abort();
  }, []);

  const catalogs = useMemo(() => {
    return (manifest?.catalogs || []).filter(
      item => item.showInHome === true
    );
  }, [manifest]);

  const featured = useMemo(() => {
    return (
      catalogs.find(item => item.id === "tmdb.trending_movie") ||
      catalogs[0] ||
      null
    );
  }, [catalogs]);

  return (
    <div className="home-page">
      <section className="welcome-line">
        <div>
          <span className="eyebrow">YOUR CONTENT UNIVERSE</span>

          <h2>
            Discover something <em>great.</em>
          </h2>

          <p>
            One metadata source. Thousands of stories to explore.
          </p>
        </div>

        <Link to="/testing" className="quiet-link">
          <Database size={15} />
          Provider status
          <ArrowRight size={14} />
        </Link>
      </section>

      <div className="mobile-search">
        <SearchBar />
      </div>

      {error && (
        <div className="error-banner">
          Could not load AIO manifest: {error}.
          Check the Pages Function configuration.
        </div>
      )}

      {!manifest && !error && (
        <div className="hero hero-loading">
          <div className="loading-pulse" />
          Loading AIO catalogs…
        </div>
      )}

      {featured && (
        <HeroFromCatalog catalog={featured} />
      )}

      {catalogs.map(catalog => (
        <ContentRow
          key={`${catalog.type}-${catalog.id}`}
          catalog={catalog}
        />
      ))}

      {manifest && catalogs.length === 0 && (
        <div className="error-banner">
          No Home Catalogs were declared by the AIO manifest.
        </div>
      )}

      {manifest && (
        <div className="home-footnote">
          <Layers3 size={16} />
          Showing {catalogs.length} Home Catalogs · AIO v{manifest.version}
        </div>
      )}
    </div>
  );
}

function HeroFromCatalog({ catalog }) {
  const [item, setItem] = useState(null);

  useEffect(() => {
    const controller = new AbortController();

    setItem(null);

    getCatalogPage(catalog, 0, controller.signal)
      .then(data => {
        if (!controller.signal.aborted) {
          setItem(data?.metas?.[0] || null);
        }
      })
      .catch(err => {
        if (err.name !== "AbortError") {
          console.error("[UNIPLAY] Hero catalog error:", err);
        }
      });

    return () => controller.abort();
  }, [catalog]);

  return <HeroBanner item={item} />;
}
