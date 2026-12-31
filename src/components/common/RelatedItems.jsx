
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState
} from "react";

import {
  ChevronRight,
  LoaderCircle
} from "lucide-react";

import ContentCard from "./ContentCard.jsx";
import useInfiniteScroll from "../../hooks/useInfiniteScroll.js";

import {
  getRelatedBatch,
  getRelatedItemKey,
  getRelatedCandidateId,
  selectRandomRelatedCandidates,
  RELATED_MAX_REQUESTS
} from "../../services/aio/related.js";

function getSimilarType(routeType, metaType) {
  const values = [routeType, metaType];

  for (const value of values) {
    const type = String(value || "")
      .trim()
      .toLowerCase()
      .replace(/[\s_-]+/g, ".");

    if (type === "movie" || type === "anime.movie") {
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

function getRelatedContentId(metaId, routeId) {
  for (const value of [metaId, routeId]) {
    if (typeof value === "string" && value.trim()) {
      return value.trim();
    }

    if (typeof value === "number" && Number.isFinite(value)) {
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

export default function RelatedItems({ type, id, meta }) {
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

  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [hasMore, setHasMore] = useState(false);

  // Current displayed items.
  const itemsRef = useRef([]);
  const seenRef = useRef(new Set());

  // Exactly two random candidates from original response.
  const candidatesRef = useRef([]);
  const candidateCursorRef = useRef(0);

  // Counts ALL attempts, including failed requests.
  const requestCountRef = useRef(0);

  const busyRef = useRef(false);
  const requestVersionRef = useRef(0);

  // Failed candidate remains available for retry.
  const pendingCandidateRef = useRef("");

  const initialFailedRef = useRef(false);

  const canLoadMore = useCallback(() => {
    return (
      requestCountRef.current < RELATED_MAX_REQUESTS &&
      (
        Boolean(pendingCandidateRef.current) ||
        candidateCursorRef.current < candidatesRef.current.length
      )
    );
  }, []);

  const updateHasMore = useCallback(() => {
    setHasMore(canLoadMore());
  }, [canLoadMore]);

  /**
   * Add unique items.
   * Original content itself is never added.
   */
  const addUniqueItems = useCallback((metas, originalId) => {
    const added = [];

    for (const item of metas) {
      const candidateId = getRelatedCandidateId(item);

      if (!candidateId || candidateId === originalId) {
        continue;
      }

      const key = getRelatedItemKey(item, catalogType);

      if (!key || seenRef.current.has(key)) {
        continue;
      }

      seenRef.current.add(key);

      added.push({
        ...item,
        type: item.type || catalogType
      });
    }

    if (added.length > 0) {
      const nextItems = [
        ...itemsRef.current,
        ...added
      ];

      itemsRef.current = nextItems;
      setItems(nextItems);
    }

    return added.length;
  }, [catalogType]);

  /**
   * Initial request:
   * Original content ID -> first 20 results.
   */
  const loadInitial = useCallback(async (
    controller,
    version
  ) => {
    requestCountRef.current += 1;

    try {
      const metas = await getRelatedBatch(
        catalogType,
        contentId,
        controller.signal
      );

      if (
        controller.signal.aborted ||
        version !== requestVersionRef.current
      ) {
        return;
      }

      itemsRef.current = [];
      seenRef.current = new Set();

      addUniqueItems(metas, contentId);

      // Select two random candidates from original response only.
      candidatesRef.current = selectRandomRelatedCandidates(
        metas,
        contentId,
        2
      );

      candidateCursorRef.current = 0;
      pendingCandidateRef.current = "";

      initialFailedRef.current = false;

      setError("");
      updateHasMore();
    } catch (err) {
      if (
        err.name !== "AbortError" &&
        version === requestVersionRef.current
      ) {
        initialFailedRef.current = true;

        setError(
          err.message || "Could not load related items."
        );

        updateHasMore();
      }
    }
  }, [
    catalogType,
    contentId,
    addUniqueItems,
    updateHasMore
  ]);

  /**
   * Reset and load original batch when Details content changes.
   */
  useEffect(() => {
    if (!catalogType || !contentId) return;

    const controller = new AbortController();
    const version = ++requestVersionRef.current;

    itemsRef.current = [];
    seenRef.current = new Set();

    candidatesRef.current = [];
    candidateCursorRef.current = 0;

    requestCountRef.current = 0;
    pendingCandidateRef.current = "";

    initialFailedRef.current = false;

    busyRef.current = true;

    setItems([]);
    setError("");
    setHasMore(false);
    setLoading(true);

    async function start() {
      try {
        await loadInitial(controller, version);
      } finally {
        if (version === requestVersionRef.current) {
          busyRef.current = false;
          setLoading(false);
        }
      }
    }

    start();

    return () => {
      controller.abort();

      requestVersionRef.current += 1;
      busyRef.current = false;
    };
  }, [catalogType, contentId, loadInitial]);

  /**
   * Related requests:
   *
   * Request 2 -> random candidate 1
   * Request 3 -> random candidate 2
   *
   * Only one successful batch is processed per scroll load.
   * If a batch contains zero new items, the next candidate
   * is attempted automatically.
   */
  const loadMore = useCallback(async () => {
    if (
      busyRef.current ||
      !canLoadMore() ||
      initialFailedRef.current
    ) {
      return;
    }

    const version = requestVersionRef.current;
    const controller = new AbortController();

    busyRef.current = true;

    setLoading(true);
    setError("");

    try {
      while (
        requestCountRef.current < RELATED_MAX_REQUESTS &&
        canLoadMore()
      ) {
        let candidateId = pendingCandidateRef.current;

        if (!candidateId) {
          candidateId =
            candidatesRef.current[candidateCursorRef.current];

          if (!candidateId) break;

          pendingCandidateRef.current = candidateId;
        }

        // Every network attempt counts toward the hard limit.
        requestCountRef.current += 1;

        const metas = await getRelatedBatch(
          catalogType,
          candidateId,
          controller.signal
        );

        if (
          controller.signal.aborted ||
          version !== requestVersionRef.current
        ) {
          return;
        }

        // Successful candidate: mark it as processed.
        pendingCandidateRef.current = "";
        candidateCursorRef.current += 1;

        const addedCount = addUniqueItems(
          metas,
          contentId
        );

        // If this batch added something, wait for next scroll.
        // If it added nothing, immediately try the next candidate.
        if (addedCount > 0) {
          break;
        }
      }

      if (
        controller.signal.aborted ||
        version !== requestVersionRef.current
      ) {
        return;
      }

      updateHasMore();
    } catch (err) {
      if (
        err.name !== "AbortError" &&
        version === requestVersionRef.current
      ) {
        // pendingCandidateRef is intentionally preserved.
        // Retry will use the same failed candidate.
        setError(
          err.message || "Could not load more related items."
        );
      }

      updateHasMore();
    } finally {
      if (version === requestVersionRef.current) {
        busyRef.current = false;
        setLoading(false);
      }
    }
  }, [
    catalogType,
    contentId,
    canLoadMore,
    addUniqueItems,
    updateHasMore
  ]);

  /**
   * Retry:
   * - Retry original request if it failed.
   * - Otherwise retry the pending related candidate.
   */
  const retry = useCallback(async () => {
    if (busyRef.current) return;

    if (
      requestCountRef.current >= RELATED_MAX_REQUESTS
    ) {
      setError(
        "Related Items request limit reached. Please try again later."
      );
      updateHasMore();
      return;
    }

    if (initialFailedRef.current) {
      const controller = new AbortController();
      const version = requestVersionRef.current;

      busyRef.current = true;
      setLoading(true);
      setError("");

      try {
        await loadInitial(controller, version);
      } finally {
        if (version === requestVersionRef.current) {
          busyRef.current = false;
          setLoading(false);
        }
      }

      return;
    }

    await loadMore();
  }, [loadInitial, loadMore, updateHasMore]);

  useInfiniteScroll(
    sentinelRef,
    loadMore,
    Boolean(hasMore && !loading && !error)
  );

  /**
   * Edge fade, Y displacement and scroll velocity blur.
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

          targetIntensity = smoothStep(
            Math.max(leftProgress, rightProgress)
          );
        }

        const targetBlur = visible ? velocityBlur : 0;

        state.intensity +=
          (targetIntensity - state.intensity) * easing;

        state.blur +=
          (targetBlur - state.blur) *
          (1 - Math.exp(-deltaTime / 38));

        if (
          Math.abs(targetIntensity - state.intensity) > 0.001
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
        frameId = requestAnimationFrame(updateCardMotion);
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
      resizeObserver = new ResizeObserver(scheduleUpdate);
      resizeObserver.observe(strip);
    }

    frameId = requestAnimationFrame(updateCardMotion);

    return () => {
      disposed = true;

      strip.removeEventListener("scroll", scheduleUpdate);
      window.removeEventListener("resize", scheduleUpdate);

      resizeObserver?.disconnect();

      if (frameId !== null) {
        cancelAnimationFrame(frameId);
      }
    };
  }, [items.length]);

  if (!catalogType || !contentId) {
    return null;
  }

  if (!loading && !error && items.length === 0) {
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
          {requestCountRef.current < RELATED_MAX_REQUESTS && (
            <button type="button" onClick={retry}>
              Retry
            </button>
          )}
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
          {requestCountRef.current < RELATED_MAX_REQUESTS && (
            <button type="button" onClick={retry}>
              Retry
            </button>
          )}
        </p>
      )}

      {!hasMore && !error && items.length > 0 && (
        <p className="muted-note">
          You have reached the end of related items.
        </p>
      )}
    </section>
  );
}
