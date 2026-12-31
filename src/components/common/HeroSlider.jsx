
import { useEffect, useState } from "react";

import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Play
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
  const [logoFailed, setLogoFailed] = useState(false);

  // Fetch Hero API.
  useEffect(() => {
    const controller = new AbortController();

    async function loadHero() {
      try {
        setLoading(true);
        setError("");

        const data = await getHeroItems({
          signal: controller.signal
        });

        if (controller.signal.aborted) return;

        setItems(data);
        setActiveIndex(0);
      } catch (err) {
        if (err.name !== "AbortError") {
          setError(
            err.message || "Could not load Hero items."
          );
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

  // Automatic slide change: exactly every 5 seconds.
  // Six items complete one round in 30 seconds.
  useEffect(() => {
    if (items.length <= 1) return;

    const interval = setInterval(() => {
      setActiveIndex(current =>
        (current + 1) % items.length
      );
    }, 5000);

    return () => clearInterval(interval);
  }, [items.length]);

  // Reset logo fallback whenever the active slide changes.
  useEffect(() => {
    setLogoFailed(false);
  }, [activeIndex]);

  function showNext() {
    if (items.length <= 1) return;

    setActiveIndex(current =>
      (current + 1) % items.length
    );
  }

  function showPrevious() {
    if (items.length <= 1) return;

    setActiveIndex(current =>
      (current - 1 + items.length) % items.length
    );
  }

  function showSlide(index) {
    setActiveIndex(index);
  }

  if (loading) {
    return (
      <section className="hero-slider hero-slider-loading">
        <div className="hero-slider-loader">
          <div className="loading-pulse" />
          Loading featured content...
        </div>
      </section>
    );
  }

  if (error || items.length === 0) {
    return (
      <section className="hero-slider hero-slider-error">
        <div className="hero-slider-error-content">
          <AlertCircle size={22} />

          <div>
            <strong>Featured content unavailable</strong>
            <p>
              {error || "No Hero items are currently available."}
            </p>
          </div>
        </div>
      </section>
    );
  }

  const item = items[activeIndex];
  const detailsUrl = getHeroDetailsUrl(item);

  return (
    <section className="hero-slider">
      {/* Background */}
      <div className="hero-slider-background">
        {item.backdrop && (
          <img
            key={`${activeIndex}-${item.backdrop}`}
            className="hero-backdrop hero-backdrop-enter"
            src={item.backdrop}
            alt=""
            fetchPriority="high"
          />
        )}

        <div className="hero-backdrop-overlay" />
        <div className="hero-bottom-gradient" />
      </div>

      {/* Slide content */}
      <div
        className="hero-slider-content"
        key={`content-${activeIndex}`}
      >
        <div className="hero-content-inner">
          <div className="hero-eyebrow">
            <span className="hero-live-dot" />
            FEATURED ON UNIPLAY
          </div>

          {item.logo && !logoFailed ? (
            <img
              className="hero-title-logo"
              src={item.logo}
              alt={item.title || "Featured title"}
              onError={() => setLogoFailed(true)}
            />
          ) : (
            <h1 className="hero-title">
              {item.title || "Featured Content"}
            </h1>
          )}

          {item.synopsis && (
            <p className="hero-synopsis">
              {item.synopsis}
            </p>
          )}

          {detailsUrl && (
            <a
              href={detailsUrl}
              className="hero-watch-button"
            >
              <Play size={17} fill="currentColor" />
              Explore Details
            </a>
          )}
        </div>
      </div>

      {/* Previous / Next */}
      {items.length > 1 && (
        <>
          <div className="hero-slider-controls">
            <button
              type="button"
              className="hero-arrow"
              onClick={showPrevious}
              aria-label="Previous slide"
            >
              <ChevronLeft size={21} />
            </button>

            <button
              type="button"
              className="hero-arrow"
              onClick={showNext}
              aria-label="Next slide"
            >
              <ChevronRight size={21} />
            </button>
          </div>

          {/* Slide indicators */}
          <div className="hero-indicators">
            {items.map((_, index) => (
              <button
                key={index}
                type="button"
                className={
                  `hero-indicator ${
                    index === activeIndex ? "active" : ""
                  }`
                }
                onClick={() => showSlide(index)}
                aria-label={`Go to slide ${index + 1}`}
                aria-current={
                  index === activeIndex ? "true" : undefined
                }
              />
            ))}
          </div>

          {/* Counter */}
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
