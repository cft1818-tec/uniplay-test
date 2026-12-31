
import {
  useEffect,
  useMemo,
  useRef,
  useState
} from "react";

import {
  ChevronRight,
  LoaderCircle,
  SlidersHorizontal
} from "lucide-react";

import ContentCard from "./ContentCard.jsx";

import useCatalog from "../../hooks/useCatalog.js";
import useInfiniteScroll from "../../hooks/useInfiniteScroll.js";

function getFilterLabel(catalog, extra) {
  const id = catalog.id || "";
  const options = extra.options || [];

  if (extra.name === "search") return "Search";
  if (extra.name === "skip") return "Page";

  if (id === "tmdb.airing_today_series") {
    return "Country";
  }

  if (id.includes("trending")) {
    return "Period";
  }

  if (id === "mal.seasons_anime") {
    return "Season";
  }

  if (id === "mal.schedule_anime") {
    return "Weekday";
  }

  if (extra.name === "genre") {
    if (
      options.includes("Fall 2026") ||
      options.some(value =>
        /^(Fall|Winter|Spring|Summer) \d{4}$/.test(value)
      )
    ) {
      return "Season";
    }

    if (
      options.includes("Monday") ||
      options.includes("Sunday")
    ) {
      return "Weekday";
    }

    if (
      options.length > 0 &&
      options.every(value => /^[A-Z]{2}$/.test(value))
    ) {
      return "Country";
    }

    if (
      options.includes("Day") &&
      options.includes("Week")
    ) {
      return "Period";
    }

    return "Genre";
  }

  return extra.name.charAt(0).toUpperCase() +
    extra.name.slice(1);
}

export default function ContentRow({ catalog }) {
  const filterExtras = useMemo(() => {
    return (catalog.extra || []).filter(
      extra =>
        extra.name !== "skip" &&
        Array.isArray(extra.options) &&
        extra.options.length > 0
    );
  }, [catalog]);

  const initialFilters = useMemo(() => {
    const values = {};

    for (const extra of filterExtras) {
      if (extra.default !== undefined) {
        values[extra.name] = extra.default;
      } else if (extra.options.length > 0) {
        values[extra.name] = extra.options[0];
      }
    }

    return values;
  }, [filterExtras]);

  const [selectedExtras, setSelectedExtras] = useState(
    initialFilters
  );

  const {
    items,
    loading,
    error,
    hasMore,
    loadMore,
    retry,
    activeExtras,
    fallbackNotice,
    fallbackExhausted
  } = useCatalog(catalog, selectedExtras);

  const stripRef = useRef(null);
  const sentinelRef = useRef(null);

  useEffect(() => {
    setSelectedExtras(initialFilters);
  }, [initialFilters]);

  useEffect(() => {
    if (!fallbackNotice) return;

    const activeCountry = activeExtras?.genre ??
      activeExtras?.country;

    if (!activeCountry) return;

    const countryKey = activeExtras?.genre !== undefined
      ? "genre"
      : "country";

    if (selectedExtras[countryKey] !== activeCountry) {
      setSelectedExtras(previous => ({
        ...previous,
        [countryKey]: activeCountry
      }));
    }
  }, [
    fallbackNotice,
    activeExtras,
    selectedExtras
  ]);

  useInfiniteScroll(
    sentinelRef,
    loadMore,
    hasMore && !loading && !error
  );

  // Premium edge motion and velocity-based blur.
  useEffect(() => {
    const strip = stripRef.current;

    if (!strip) return;

    const reduceMotion = window.matchMedia?.(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    if (reduceMotion) return;

    let frameId = null;
    let disposed = false;
    let lastFrameTime = 0;

    let previousScrollLeft = strip.scrollLeft;
    let previousScrollTime = performance.now();

    let scrollVelocity = 0;
    let currentVelocity = 0;

    const cardStates = new WeakMap();

    const clamp = (value, min, max) => {
      return Math.max(min, Math.min(max, value));
    };

    const smoothStep = value => {
      const x = clamp(value, 0, 1);
      return x * x * (3 - 2 * x);
    };

    const getCardState = card => {
      let state = cardStates.get(card);

      if (!state) {
        state = {
          intensity: 0,
          blur: 0
        };

        cardStates.set(card, state);
      }

      return state;
    };

    const updateCardMotion = timestamp => {
      frameId = null;

      if (disposed) return;

      const deltaTime = lastFrameTime
        ? clamp(timestamp - lastFrameTime, 1, 40)
        : 16.67;

      lastFrameTime = timestamp;

      const stripRect = strip.getBoundingClientRect();

      const edgeZone = clamp(
        stripRect.width * 0.16,
        65,
        120
      );

      const cards = strip.querySelectorAll(
        ".content-card"
      );

      const easing = 1 - Math.exp(-deltaTime / 85);

      // Smoothly decay motion velocity.
      currentVelocity +=
        (scrollVelocity - currentVelocity) *
        (1 - Math.exp(-deltaTime / 45));

      scrollVelocity *= Math.exp(-deltaTime / 95);

      const velocityBlur = clamp(
        Math.abs(currentVelocity) * 0.38,
        0,
        0.65
      );

      let needsAnotherFrame = false;

      cards.forEach(card => {
        const rect = card.getBoundingClientRect();

        const visible =
          rect.right > stripRect.left &&
          rect.left < stripRect.right;

        const state = getCardState(card);

        let targetIntensity = 0;

        if (visible) {
          const leftDistance = Math.max(
            0,
            rect.left - stripRect.left
          );

          const rightDistance = Math.max(
            0,
            stripRect.right - rect.right
          );

          const leftProgress = clamp(
            1 - leftDistance / edgeZone,
            0,
            1
          );

          const rightProgress = clamp(
            1 - rightDistance / edgeZone,
            0,
            1
          );

          const edgeProgress = Math.max(
            leftProgress,
            rightProgress
          );

          // Smooth edge falloff without a sudden visual step.
          targetIntensity = smoothStep(edgeProgress);
        }

        const targetBlur = visible
          ? velocityBlur
          : 0;

        state.intensity +=
          (targetIntensity - state.intensity) * easing;

        state.blur +=
          (targetBlur - state.blur) *
          (1 - Math.exp(-deltaTime / 38));

        if (Math.abs(
          targetIntensity - state.intensity
        ) > 0.001) {
          needsAnotherFrame = true;
        }

        if (state.blur > 0.01) {
          needsAnotherFrame = true;
        }

        card.style.setProperty(
          "--edge-intensity",
          state.intensity.toFixed(4)
        );

        card.style.setProperty(
          "--motion-blur",
          `${state.blur.toFixed(3)}px`
        );
      });

      if (
        Math.abs(currentVelocity) > 0.01 ||
        Math.abs(scrollVelocity) > 0.01
      ) {
        needsAnotherFrame = true;
      }

      if (needsAnotherFrame) {
        frameId = requestAnimationFrame(updateCardMotion);
      }
    };

    const scheduleUpdate = () => {
      if (disposed) return;

      const now = performance.now();
      const currentScrollLeft = strip.scrollLeft;

      const elapsed = Math.max(
        1,
        now - previousScrollTime
      );

      const movement =
        currentScrollLeft - previousScrollLeft;

      // Filter tiny scroll noise.
      const measuredVelocity =
        Math.abs(movement) < 0.15
          ? 0
          : movement / elapsed;

      scrollVelocity = clamp(
        measuredVelocity,
        -2.5,
        2.5
      );

      previousScrollLeft = currentScrollLeft;
      previousScrollTime = now;

      if (frameId === null) {
        frameId = requestAnimationFrame(
          updateCardMotion
        );
      }
    };

    strip.addEventListener(
      "scroll",
      scheduleUpdate,
      { passive: true }
    );

    window.addEventListener(
      "resize",
      scheduleUpdate,
      { passive: true }
    );

    let resizeObserver;

    if (typeof ResizeObserver !== "undefined") {
      resizeObserver = new ResizeObserver(
        scheduleUpdate
      );

      resizeObserver.observe(strip);
    }

    // Initial edge calculation.
    frameId = requestAnimationFrame(
      updateCardMotion
    );

    return () => {
      disposed = true;

      strip.removeEventListener(
        "scroll",
        scheduleUpdate
      );

      window.removeEventListener(
        "resize",
        scheduleUpdate
      );

      resizeObserver?.disconnect();

      if (frameId !== null) {
        cancelAnimationFrame(frameId);
      }
    };
  }, [items.length]);

  function updateFilter(name, value) {
    setSelectedExtras(previous => ({
      ...previous,
      [name]: value
    }));
  }

  return (
    <section className="catalog-section">
      <div className="section-heading">
        <div>
          <span className="eyebrow">
            {(catalog.type || "").toUpperCase()}
          </span>

          <h2>{catalog.name}</h2>
        </div>

        <span className="section-arrow">
          <ChevronRight size={18} />
        </span>
      </div>

      {filterExtras.length > 0 && (
        <div className="catalog-filters">
          <div className="catalog-filter-label">
            <SlidersHorizontal size={15} />
            <span>Filter</span>
          </div>

          {filterExtras.map(extra => (
            <label
              className="catalog-filter"
              key={extra.name}
            >
              <span>
                {getFilterLabel(catalog, extra)}
              </span>

              <select
                value={
                  activeExtras?.[extra.name] ??
                  selectedExtras[extra.name] ??
                  extra.default ??
                  extra.options[0]
                }
                onChange={event =>
                  updateFilter(
                    extra.name,
                    event.target.value
                  )
                }
                aria-label={getFilterLabel(catalog, extra)}
              >
                {extra.options.map(option => (
                  <option
                    key={option}
                    value={option}
                  >
                    {option}
                  </option>
                ))}
              </select>
            </label>
          ))}
        </div>
      )}

      {fallbackNotice && (
        <p className="catalog-fallback-notice">
          <span>Automatic country selection:</span>{" "}
          {fallbackNotice}
        </p>
      )}

      {loading && items.length === 0 && (
        <div className="card-strip">
          {Array.from({ length: 6 }, (_, index) => (
            <div
              className="card-skeleton"
              key={index}
            />
          ))}
        </div>
      )}

      {error && items.length === 0 && (
        <p className="inline-error">
          {error}{" "}
          <button onClick={retry}>
            Retry
          </button>
        </p>
      )}

      {!loading && !error && items.length === 0 && (
        <p className="inline-error">
          {fallbackExhausted
            ? "No content is available in any of the available countries today."
            : "No content available for this selection."}
        </p>
      )}

      {items.length > 0 && (
        <div
          className="card-strip"
          ref={stripRef}
        >
          {items.map((item, index) => {
            const normalizedItem = {
              ...item,
              type: item.type || catalog.type
            };

            return (
              <ContentCard
                key={`${normalizedItem.type}-${normalizedItem.id || normalizedItem.name || index}`}
                item={normalizedItem}
              />
            );
          })}

          {hasMore && (
            <div
              ref={sentinelRef}
              className="scroll-sentinel"
            >
              {loading && (
                <LoaderCircle
                  className="spin"
                  size={20}
                />
              )}
            </div>
          )}
        </div>
      )}

      {error && items.length > 0 && (
        <p className="inline-error">
          {error}{" "}
          <button onClick={retry}>
            Retry
          </button>
        </p>
      )}
    </section>
  );
}
