import {
  useEffect,
  useMemo,
  useRef
} from "react";

import {
  ChevronRight,
  LoaderCircle
} from "lucide-react";

import ContentCard from "./ContentCard.jsx";

import useCatalog from "../../hooks/useCatalog.js";
import useInfiniteScroll from "../../hooks/useInfiniteScroll.js";

/*
 * aiom.similar is declared for movie and series.
 * Anime catalogue types are mapped to the corresponding
 * movie/series catalogue type.
 *
 * Unknown types are intentionally not guessed.
 */
function getSimilarType(routeType, metaType) {
  const values = [routeType, metaType];

  for (const value of values) {
    const type = String(value || "")
      .trim()
      .toLowerCase()
      .replace(/[\s_-]+/g, ".");

    if (
      type === "movie" ||
      type === "anime.movie"
    ) {
      return "movie";
    }

    if (
      type === "series" ||
      type === "anime.series" ||
      type === "tv" ||
      type === "show"
    ) {
      return "series";
    }
  }

  return "";
}

/*
 * Prefer the ID returned by AIO metadata.
 * Fall back to the ID used by the Details route.
 */
function getRelatedContentId(metaId, routeId) {
  const candidates = [metaId, routeId];

  for (const value of candidates) {
    if (typeof value === "string") {
      const clean = value.trim();

      if (clean) return clean;
    }

    if (
      typeof value === "number" &&
      Number.isFinite(value)
    ) {
      return String(value);
    }
  }

  return "";
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function smoothStep(value) {
  const x = clamp(value, 0, 1);
  return x * x * (3 - 2 * x);
}

export default function RelatedItems({
  type,
  id,
  meta
}) {
  const stripRef = useRef(null);
  const sentinelRef = useRef(null);

  const catalogType = useMemo(
    () => getSimilarType(type, meta?.type),
    [type, meta?.type]
  );

  const contentId = useMemo(
    () => getRelatedContentId(meta?.id, id),
    [meta?.id, id]
  );

  /*
   * The current AIO manifest declares "similar" as
   * required, but does not declare "skip".
   *
   * We include skip as a best-effort pagination parameter.
   * If AIO ignores it, useCatalog's duplicate detection
   * stops further requests instead of repeating one page.
   */
  const catalog = useMemo(() => ({
    id: "aiom.similar",
    type: catalogType,
    name: "More Like This",
    extra: [
      {
        name: "similar",
        isRequired: true
      },
      {
        name: "skip"
      }
    ]
  }), [catalogType]);

  const selectedExtras = useMemo(
    () => contentId
      ? { similar: contentId }
      : {},
    [contentId]
  );

  const {
    items,
    loading,
    error,
    hasMore,
    loadMore,
    retry
  } = useCatalog(
    catalog,
    selectedExtras
  );

  useInfiniteScroll(
    sentinelRef,
    loadMore,
    Boolean(
      catalogType &&
      contentId &&
      hasMore &&
      !loading &&
      !error
    )
  );

  /*
   * Match ContentRow's edge fade, Y displacement,
   * scroll velocity blur and easing behaviour.
   */
  useEffect(() => {
    const strip = stripRef.current;

    if (!strip) return;

    const reduceMotion = window.matchMedia?.(
      "(prefers-reduced-motion: reduce)"
    )?.matches;

    if (reduceMotion) return;

    let frameId = null;
    let disposed = false;
    let lastFrameTime = 0;

    let previousScrollLeft = strip.scrollLeft;
    let previousScrollTime = performance.now();

    let scrollVelocity = 0;
    let currentVelocity = 0;

    const cardStates = new WeakMap();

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

      // Smooth velocity decay.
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

        if (
          Math.abs(
            targetIntensity - state.intensity
          ) > 0.001
        ) {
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
        frameId = requestAnimationFrame(
          updateCardMotion
        );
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

  /*
   * Do not display a broken or empty section for
   * unsupported types or missing identifiers.
   */
  if (!catalogType || !contentId) {
    return null;
  }

  /*
   * Hide the section when AIO returns no related items.
   */
  if (
    !loading &&
    !error &&
    items.length === 0
  ) {
    return null;
  }

  return (
    <section
      className="catalog-section related-items-section"
      aria-label="Related items"
    >
      <div className="section-heading">
        <div>
          <span className="eyebrow">
            DISCOVER MORE
          </span>

          <h2>More Like This</h2>
        </div>

        <span className="section-arrow">
          <ChevronRight size={18} />
        </span>
      </div>

      {loading && items.length === 0 && (
        <div className="card-strip related-items-skeleton-strip">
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
          <button
            type="button"
            onClick={retry}
          >
            Retry
          </button>
        </p>
      )}

      {items.length > 0 && (
        <div
          className="card-strip related-items-strip"
          ref={stripRef}
        >
          {items.map((item, index) => {
            const normalizedItem = {
              ...item,
              type: item.type || catalogType
            };

            const itemKey = [
              normalizedItem.type,
              normalizedItem.id || normalizedItem.name || index
            ].join("-");

            return (
              <ContentCard
                key={itemKey}
                item={normalizedItem}
              />
            );
          })}

          {hasMore && (
            <div
              ref={sentinelRef}
              className="scroll-sentinel"
              aria-label="Loading more related items"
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
          <button
            type="button"
            onClick={retry}
          >
            Retry
          </button>
        </p>
      )}
    </section>
  );
}
