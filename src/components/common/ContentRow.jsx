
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

  // Lightweight horizontal edge effect.
  // No continuous animation loop or per-frame layout measurements.
  useEffect(() => {
    const strip = stripRef.current;

    if (!strip) return;

    const cards = Array.from(
      strip.querySelectorAll(".content-card")
    );

    if (cards.length === 0) return;

    const motionPreference = window.matchMedia?.(
      "(prefers-reduced-motion: reduce)"
    );

    if (motionPreference?.matches) {
      return;
    }

    let frameId = null;
    let disposed = false;

    let cardPositions = [];

    const clamp = (value, min, max) =>
      Math.max(min, Math.min(max, value));

    // Measure card positions only during initial setup or resize.
    const refreshPositions = () => {
      if (disposed) return;

      const stripRect = strip.getBoundingClientRect();

      cardPositions = cards.map(card => {
        const rect = card.getBoundingClientRect();

        return {
          card,
          left:
            rect.left -
            stripRect.left +
            strip.scrollLeft,
          width: rect.width
        };
      });

      scheduleUpdate();
    };

    // Update only when the horizontal strip actually scrolls.
    const updateEdgeEffect = () => {
      frameId = null;

      if (disposed) return;

      const scrollLeft = strip.scrollLeft;
      const viewportWidth = strip.clientWidth;

      const edgeZone = clamp(
        viewportWidth * 0.16,
        65,
        120
      );

      const viewportLeft = scrollLeft;
      const viewportRight = scrollLeft + viewportWidth;

      for (const position of cardPositions) {
        const { card, left, width } = position;

        const right = left + width;

        const visible =
          right > viewportLeft &&
          left < viewportRight;

        let intensity = 0;

        if (visible) {
          const leftDistance = Math.max(
            0,
            left - viewportLeft
          );

          const rightDistance = Math.max(
            0,
            viewportRight - right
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

          const progress = Math.max(
            leftProgress,
            rightProgress
          );

          intensity =
            progress * progress * (3 - 2 * progress);
        }

        card.style.setProperty(
          "--edge-intensity",
          intensity.toFixed(3)
        );
      }
    };

    function scheduleUpdate() {
      if (disposed || frameId !== null) return;

      frameId = requestAnimationFrame(
        updateEdgeEffect
      );
    }

    strip.addEventListener(
      "scroll",
      scheduleUpdate,
      { passive: true }
    );

    window.addEventListener(
      "resize",
      refreshPositions,
      { passive: true }
    );

    let resizeObserver;

    if (typeof ResizeObserver !== "undefined") {
      resizeObserver = new ResizeObserver(
        refreshPositions
      );

      resizeObserver.observe(strip);
    }

    refreshPositions();

    return () => {
      disposed = true;

      strip.removeEventListener(
        "scroll",
        scheduleUpdate
      );

      window.removeEventListener(
        "resize",
        refreshPositions
      );

      resizeObserver?.disconnect();

      if (frameId !== null) {
        cancelAnimationFrame(frameId);
      }

      // Reset card styles when this effect is removed.
      for (const card of cards) {
        card.style.removeProperty("--edge-intensity");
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
