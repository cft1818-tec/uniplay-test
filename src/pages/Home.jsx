
import { useEffect, useMemo, useState } from "react";

import {
  ArrowRight,
  Database,
  Layers3
} from "lucide-react";

import { Link } from "react-router-dom";

import { getManifest } from "../services/aio/client.js";

import HeroSlider from "../components/common/HeroSlider.jsx";
import ContentRow from "../components/common/ContentRow.jsx";
import FeaturedItems from "../components/common/FeaturedItems.jsx";
import SearchBar from "../components/search/SearchBar.jsx";

export default function Home() {
  const [manifest, setManifest] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();

    async function loadManifest() {
      try {
        const data = await getManifest({
          signal: controller.signal
        });

        if (controller.signal.aborted) return;

        setManifest(data);
        setError("");
      } catch (err) {
        if (
          controller.signal.aborted ||
          err.name === "AbortError"
        ) {
          return;
        }

        setError(
          err.message || "Could not load AIO manifest."
        );
      }
    }

    loadManifest();

    return () => {
      controller.abort();
    };
  }, []);

  const catalogs = useMemo(() => {
    if (!Array.isArray(manifest?.catalogs)) {
      return [];
    }

    return manifest.catalogs.filter(
      item => item?.showInHome === true
    );
  }, [manifest]);

  return (
    <div className="home-page">

      {/* Welcome Section */}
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

        <Link to="/testing" className="quiet-link">
          <Database size={15} />
          Provider status
          <ArrowRight size={14} />
        </Link>
      </section>

      {/* Mobile Search */}
      <div className="mobile-search">
        <SearchBar />
      </div>

      {/* Manifest Error */}
      {error && (
        <div className="error-banner">
          Could not load AIO manifest: {error}.
          Check the Pages Function configuration.
        </div>
      )}

      {/* Hero Section */}
      <HeroSlider />

      {/* Featured Items - Always Below Hero */}
      <FeaturedItems />

      {/* Catalogue Loading */}
      {!manifest && !error && (
        <div className="catalog-loading">
          <div className="loading-pulse" />
          Loading AIO catalogs…
        </div>
      )}

      {/* Existing AIO Catalogues */}
      {catalogs.map(catalog => (
        <ContentRow
          key={`${catalog.type}-${catalog.id}`}
          catalog={catalog}
        />
      ))}

      {/* Empty Catalogue Message */}
      {manifest && catalogs.length === 0 && (
        <div className="error-banner">
          No Home Catalogs were declared by the AIO manifest.
        </div>
      )}

      {/* Home Footer Information */}
      {manifest && (
        <div className="home-footnote">
          <Layers3 size={16} />
          Showing {catalogs.length} Home Catalogs · AIO v
          {manifest.version || "Unknown"}
        </div>
      )}

    </div>
  );
}
