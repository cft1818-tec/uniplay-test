import { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  Database,
  Layers3,
  Search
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
      .then(setManifest)
      .catch(err => {
        if (err.name !== "AbortError") {
          setError(err.message);
        }
      });

    return () => controller.abort();
  }, []);

  const catalogs = useMemo(
    () =>
      (manifest?.catalogs || [])
        .filter(item => item.showInHome)
        .slice(0, 9),
    [manifest]
  );

  const featured =
    catalogs.find(item => item.id === "tmdb.trending_movie") ||
    catalogs[0];

  return (
    <div className="home-page">

      <section className="welcome-line">
        <div>
          <span className="eyebrow">
            YOUR CONTENT UNIVERSE
          </span>

          <h2>
            Discover something <em>great.</em>
          </h2>

          <p>
            One metadata source. Thousands of stories to explore.
          </p>
        </div>

        <Link
          to="/testing"
          className="quiet-link"
        >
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

      {featured && (
        <HeroFromCatalog catalog={featured} />
      )}

      {!manifest && !error && (
        <div className="hero hero-loading">
          <div className="loading-pulse" />
          Loading AIO catalogs…
        </div>
      )}

      {catalogs.map(catalog => (
        <ContentRow
          key={`${catalog.type}-${catalog.id}`}
          catalog={catalog}
        />
      ))}

      {manifest && (
        <div className="home-footnote">
          <Layers3 size={16} />
          Showing catalogs declared by AIO manifest v{manifest.version}
        </div>
      )}

    </div>
  );
}

function HeroFromCatalog({ catalog }) {
  const [item, setItem] = useState(null);

  useEffect(() => {
    const controller = new AbortController();

    getCatalogPage(catalog, 0, controller.signal)
      .then(data => {
        setItem(data?.metas?.[0] || null);
      })
      .catch(err => {
        if (err.name !== "AbortError") {
          console.error(
            "[UNIPLAY] Hero catalog error:",
            err
          );
        }
      });

    return () => controller.abort();
  }, [catalog]);

  return <HeroBanner item={item} />;
}
