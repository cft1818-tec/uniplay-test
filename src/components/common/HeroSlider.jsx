
import { useCallback, useEffect, useRef, useState } from "react";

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

const SLIDE_INTERVAL = 6000;
const TRANSITION_DURATION = 1300;

// Shared image cache prevents repeated downloads.
const imageCache = new Map();

function preloadImage(url) {
  if (!url) return Promise.resolve(false);

  const cached = imageCache.get(url);

  if (cached) return cached;

  const promise = new Promise(resolve => {
    const image = new Image();
    let settled = false;

    const finish = result => {
      if (settled) return;
      settled = true;
      resolve(result);
    };

    image.onload = async () => {
      try {
        if (typeof image.decode === "function") {
          await image.decode();
        }

        finish(image.naturalWidth > 0);
      } catch {
        // Some browsers reject decode even after a successful load.
        finish(image.naturalWidth > 0);
      }
    };

    image.onerror = () => finish(false);

    image.src = url;

    if (image.complete) {
      if (image.naturalWidth > 0) {
        if (typeof image.decode === "function") {
          image.decode()
            .then(() => finish(true))
            .catch(() => finish(image.naturalWidth > 0));
        } else {
          finish(true);
        }
      } else {
        finish(false);
      }
    }
  });

  imageCache.set(url, promise);

  // Remove failed entries so a later attempt can retry.
  promise.then(success => {
    if (!success && imageCache.get(url) === promise) {
      imageCache.delete(url);
    }
  });

  return promise;
}

function preloadSlide(item) {
  if (!item) {
    return Promise.resolve({
      backdropReady: false,
      logoReady: false
    });
  }

  return Promise.all([
    item.backdrop
      ? preloadImage(item.backdrop)
      : Promise.resolve(false),

    item.logo
      ? preloadImage(item.logo)
      : Promise.resolve(false)
  ]).then(([backdropReady, logoReady]) => ({
    backdropReady,
    logoReady
  }));
}

export default function HeroSlider() {
  const [items, setItems] = useState([]);
  const [activeIndex, setActiveIndex] = useState(0);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [logoFailed, setLogoFailed] = useState(false);

  const [currentBackdrop, setCurrentBackdrop] = useState("");
  const [previousBackdrop, setPreviousBackdrop] = useState("");

  const currentBackdropRef = useRef("");
  const transitionLock = useRef(false);
  const cleanupTimer = useRef(null);

  // Fetch Hero API and prepare the first slide.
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

        if (!Array.isArray(data) || data.length === 0) {
          setItems([]);
          return;
        }

        const firstSlide = await preloadSlide(data[0]);

        if (controller.signal.aborted) return;

        const firstBackdrop = firstSlide.backdropReady
          ? data[0]?.backdrop || ""
          : "";

        currentBackdropRef.current = firstBackdrop;

        setCurrentBackdrop(firstBackdrop);
        setPreviousBackdrop("");
        setItems(data);
        setActiveIndex(0);
        setLogoFailed(
          Boolean(data[0]?.logo && !firstSlide.logoReady)
        );

        // Prepare the next slide without blocking the current one.
        if (data.length > 1) {
          preloadSlide(data[1]);
        }
      } catch (err) {
        if (
          err.name !== "AbortError" &&
          !controller.signal.aborted
        ) {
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

    return () => {
      controller.abort();

      if (cleanupTimer.current) {
        clearTimeout(cleanupTimer.current);
      }
    };
  }, []);

  // Change slide after its images are ready.
  const changeSlide = useCallback(async index => {
    if (
      transitionLock.current ||
      !items.length ||
      index < 0 ||
      index >= items.length ||
      index === activeIndex
    ) {
      return;
    }

    const target = items[index];

    if (!target) return;

    transitionLock.current = true;

    try {
      const prepared = await preloadSlide(target);

      // Do not update the slide if its requested backdrop failed.
      if (target.backdrop && !prepared.backdropReady) {
        return;
      }

      const nextBackdrop = prepared.backdropReady
        ? target.backdrop || ""
        : "";

      if (cleanupTimer.current) {
        clearTimeout(cleanupTimer.current);
      }

      const outgoingBackdrop = currentBackdropRef.current;

      setPreviousBackdrop(outgoingBackdrop);
      setCurrentBackdrop(nextBackdrop);

      currentBackdropRef.current = nextBackdrop;

      setLogoFailed(
        Boolean(target.logo && !prepared.logoReady)
      );

      setActiveIndex(index);

      // Keep the outgoing image until the crossfade is complete.
      cleanupTimer.current = setTimeout(() => {
        setPreviousBackdrop("");
        cleanupTimer.current = null;
      }, TRANSITION_DURATION);

      // Prevent another transition from interrupting this animation.
      await new Promise(resolve => {
        setTimeout(resolve, TRANSITION_DURATION);
      });
    } finally {
      transitionLock.current = false;
    }
  }, [items, activeIndex]);

  // Preload the upcoming slide's backdrop and logo.
  useEffect(() => {
    if (items.length <= 1) return;

    const nextIndex = (activeIndex + 1) % items.length;

    preloadSlide(items[nextIndex]);
  }, [activeIndex, items]);

  // Automatic slide interval: 6 seconds.
  useEffect(() => {
    if (items.length <= 1) return;

    const timer = setTimeout(() => {
      const nextIndex = (activeIndex + 1) % items.length;
      changeSlide(nextIndex);
    }, SLIDE_INTERVAL);

    return () => clearTimeout(timer);
  }, [activeIndex, items.length, changeSlide]);

  function showNext() {
    if (items.length <= 1) return;

    const nextIndex = (activeIndex + 1) % items.length;
    changeSlide(nextIndex);
  }

  function showPrevious() {
    if (items.length <= 1) return;

    const previousIndex =
      (activeIndex - 1 + items.length) % items.length;

    changeSlide(previousIndex);
  }

  function showSlide(index) {
    changeSlide(index);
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

      {/* Cinematic dual-layer background */}
      <div className="hero-slider-background">

        {previousBackdrop && (
          <img
            key={`previous-${previousBackdrop}`}
            className="hero-backdrop hero-backdrop-out"
            src={previousBackdrop}
            alt=""
            aria-hidden="true"
            draggable="false"
          />
        )}

        {currentBackdrop && (
          <img
            key={`current-${currentBackdrop}`}
            className="hero-backdrop hero-backdrop-in"
            src={currentBackdrop}
            alt=""
            aria-hidden="true"
            fetchPriority="high"
            decoding="async"
            draggable="false"
          />
        )}

        <div className="hero-backdrop-overlay" />
        <div className="hero-bottom-gradient" />

      </div>

      {/* Animated slide content */}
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
              decoding="async"
              onError={() => setLogoFailed(true)}
              draggable="false"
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

      {/* Navigation */}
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

          {/* Indicators */}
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

          {/* Slide counter */}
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
