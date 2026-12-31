import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

import {
  ChevronLeft,
  ChevronRight,
  Play,
  AlertCircle
} from "lucide-react";

import {
  getHeroItems,
  getHeroDetailsUrl
} from "../../services/hero.js";

export default function HeroSlider() {
  const [items, setItems] = useState([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [paused, setPaused] = useState(false);
  const [imageLoaded, setImageLoaded] = useState(false);

  useEffect(() => {
    const controller = new AbortController();

    async function loadHero() {
      try {
        setLoading(true);
        setError("");

        const result = await getHeroItems({
          signal: controller.signal
        });

        if (controller.signal.aborted) return;

        setItems(result);
        setActiveIndex(0);
      } catch (err) {
        if (err.name !== "AbortError") {
          console.error("[UNIPLAY] Hero API error:", err);
          setError(err.message || "Could not load hero content.");
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    loadHero();

    return () => controller.abort();
  }, []);

  const activeItem = items[activeIndex] || null;

  useEffect(() => {
    setImageLoaded(false);
  }, [activeIndex]);

  useEffect(() => {
    if (items.length <= 1 || paused) return;

    const timer = window.setTimeout(() => {
      setActiveIndex(current => (current + 1) % items.length);
    }, 6000);

    return () => window.clearTimeout(timer);
  }, [activeIndex, items.length, paused]);

  function showPrevious() {
    if (!items.length) return;

    setActiveIndex(current =>
      (current - 1 + items.length) % items.length
    );
  }

  function showNext() {
    if (!items.length) return;

    setActiveIndex(current =>
      (current + 1) % items.length
    );
  }

  if (loading) {
    return (
      <section className="hero-slider hero-slider-loading">
        <div className="hero-slider-loader">
          <span className="loading-pulse" />
          <p>Preparing your cinematic experience...</p>
        </div>
      </section>
    );
  }

  if (error || !activeItem) {
    return (
      <section className="hero-slider hero-slider-error">
        <div className="hero-slider-error-content">
          <AlertCircle size={22} />

          <div>
            <strong>Hero content unavailable</strong>
            <p>
              {error || "No hero items were returned by the API."}
            </p>
          </div>
        </div>
      </section>
    );
  }

  const detailsUrl = getHeroDetailsUrl(activeItem);

  return (
    <section
      className="hero-slider"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={event => {
        if (!event.currentTarget.contains(event.relatedTarget)) {
          setPaused(false);
        }
      }}
    >
      <div className="hero-slider-background">
        <img
          key={activeItem.backdrop}
          src={activeItem.backdrop}
          alt=""
          className={`hero-backdrop ${imageLoaded ? "loaded" : ""}`}
          onLoad={() => setImageLoaded(true)}
        />

        <div className="hero-backdrop-overlay" />
        <div className="hero-bottom-gradient" />
      </div>

      <div className="hero-slider-content" key={activeIndex}>
        <div className="hero-content-inner">
          <span className="hero-eyebrow">
            <span className="hero-live-dot" />
            FEATURED ON UNIPLAY
          </span>

          {activeItem.logo ? (
            <img
              className="hero-title-logo"
              src={activeItem.logo}
              alt={activeItem.title || "Featured title"}
              onError={event => {
                event.currentTarget.style.display = "none";
              }}
            />
          ) : (
            <h1 className="hero-title">
              {activeItem.title || "Untitled"}
            </h1>
          )}

          <p className="hero-synopsis">
            {activeItem.synopsis ||
              "Discover this title on UNIPLAY."}
          </p>

          {detailsUrl && (
            <Link
              to={detailsUrl}
              className="hero-watch-button"
            >
              <Play size={17} fill="currentColor" />
              Explore Details
            </Link>
          )}
        </div>
      </div>

      {items.length > 1 && (
        <>
          <div className="hero-slider-controls">
            <button
              type="button"
              className="hero-arrow"
              onClick={showPrevious}
              aria-label="Previous slide"
            >
              <ChevronLeft size={22} />
            </button>

            <button
              type="button"
              className="hero-arrow"
              onClick={showNext}
              aria-label="Next slide"
            >
              <ChevronRight size={22} />
            </button>
          </div>

          <div className="hero-indicators">
            {items.map((item, index) => (
              <button
                key={`${item.title || "hero"}-${index}`}
                type="button"
                className={`hero-indicator ${
                  index === activeIndex ? "active" : ""
                }`}
                onClick={() => setActiveIndex(index)}
                aria-label={`Go to slide ${index + 1}`}
                aria-current={
                  index === activeIndex ? "true" : undefined
                }
              />
            ))}
          </div>

          <div className="hero-slide-counter">
            <span>
              {String(activeIndex + 1).padStart(2, "0")}
            </span>
            <i />
            <span>
              {String(items.length).padStart(2, "0")}
            </span>
          </div>
        </>
      )}
    </section>
  );
}
