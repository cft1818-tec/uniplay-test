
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

/*
 * Image preload cache.
 * Once an image is loaded, it can be reused without
 * downloading it again during slide navigation.
 */
const imageCache = new Map();

function preloadImage(url) {
  if (!url) return Promise.resolve(false);

  if (imageCache.has(url)) {
    return imageCache.get(url);
  }

  const promise = new Promise(resolve => {
    const image = new Image();

    image.onload = () => resolve(true);
    image.onerror = () => resolve(false);

    image.src = url;

    if (image.complete) {
      resolve(image.naturalWidth > 0);
    }
  });

  imageCache.set(url, promise);

  return promise;
}

export default function HeroSlider() {
  const [items, setItems] = useState([]);
  const [activeIndex, setActiveIndex] = useState(0);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [logoFailed, setLogoFailed] = useState(false);

  // Background image layers.
  const [currentBackdrop, setCurrentBackdrop] = useState("");
  const [previousBackdrop, setPreviousBackdrop] = useState("");

  const currentBackdropRef = useRef("");
  const transitionLock = useRef(false);
  const cleanupTimer = useRef(null);

  // Fetch Hero API and preload first backdrop.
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

        if (!data.length) {
          setItems([]);
          return;
        }

        const firstBackdrop = data[0]?.backdrop || "";

        if (firstBackdrop) {
          await preloadImage(firstBackdrop);
        }

        if (controller.signal.aborted) return;

        currentBackdropRef.current = firstBackdrop;

        setCurrentBackdrop(firstBackdrop);
        setPreviousBackdrop("");
        setItems(data);
        setActiveIndex(0);

        // Start preloading the next slide in the background.
        const nextBackdrop = data[1]?.backdrop;

        if (nextBackdrop) {
          preloadImage(nextBackdrop);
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

  // Change slide only after the target backdrop is preloaded.
  const changeSlide = useCallback(async index => {
    if (
      transitionLock.current ||
      !items.length ||
      index === activeIndex
    ) {
      return;
    }

    const target = items[index];

    if (!target) return;

    transitionLock.current = true;

    try {
      const nextBackdrop = target.backdrop || "";

      // Wait for the next image before changing the slide.
      const imageReady = nextBackdrop
        ? await preloadImage(nextBackdrop)
        : true;

      // Avoid replacing a working background with a broken image.
      if (nextBackdrop && !imageReady) {
        setActiveIndex(index);
        setLogoFailed(false);
        return;
      }

      // Save the outgoing background for crossfade.
      const outgoingBackdrop = currentBackdropRef.current;

      if (cleanupTimer.current) {
        clearTimeout(cleanupTimer.current);
      }

      setPreviousBackdrop(outgoingBackdrop);
      setCurrentBackdrop(nextBackdrop);

      currentBackdropRef.current = nextBackdrop;

      // Update slide content after image preload.
      setActiveIndex(index);
      setLogoFailed(false);

      // Remove the outgoing image after the animation.
      cleanupTimer.current = setTimeout(() => {
        setPreviousBackdrop("");
      }, 3000);
    } finally {
      transitionLock.current = false;
    }
  }, [items, activeIndex]);

  // Automatically preload the upcoming slide.
  useEffect(() => {
    if (items.length <= 1) return;

    const nextIndex = (activeIndex + 1) % items.length;
    const nextBackdrop = items[nextIndex]?.backdrop;

    if (nextBackdrop) {
      preloadImage(nextBackdrop);
    }
  }, [activeIndex, items]);

  // Automatic slide duration: 8 seconds.
  useEffect(() => {
    if (items.length <= 1) return;

    const timer = setTimeout(() => {
      const nextIndex = (activeIndex + 1) % items.length;
      changeSlide(nextIndex);
    }, 8000);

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
          />
        )}

        {currentBackdrop && (
          <img
            key={`current-${currentBackdrop}`}
            className="hero-backdrop hero-backdrop-in"
            src={currentBackdrop}
            alt=""
            fetchPriority="high"
            decoding="async"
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
