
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
  RELATED_MAX_REQUESTS,
  RELATED_PAGE_SIZE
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

  const itemsRef = useRef([]);
  const seenRef = useRef(new Set());

  const candidatesRef = useRef([]);
  const candidateCursorRef = useRef(0);

  const requestCountRef = useRef(0);
  const busyRef = useRef(false);

  const controllerRef = useRef(null);
  const requestVersionRef = useRef(0);

  const pendingCandidateRef = useRef("");
  const initialFailedRef = useRef(false);

  const canLoadMore = useCallback(() => {
    return (
      requestCountRef.current < RELATED_MAX_REQUESTS &&
      (
        pendingCandidateRef.current ||
        candidateCursorRef.current < candidatesRef.current.length
      )
    );
  }, []);

  const updateHasMore = useCallback(() => {
    setHasMore(Boolean(canLoadMore()));
  }, [canLoadMore]);

  /**
   * First request: Original content ID.
   */
  useEffect(() => {
    if (!catalogType || !contentId) return;

    const controller = new AbortController();
    controllerRef.current = controller;

    const version = ++requestVersionRef.current;

    itemsRef.current = [];
    seenRef.current = new Set();

    candidatesRef.current = [];
    candidateCursorRef.current = 0;

    requestCountRef.current = 0;
    pendingCandidateRef.current = "";
    initialFailedRef.current = false;

    setItems([]);
    setError("");
    setHasMore(false);
    setLoading(true);

    busyRef.current = true;

    async function loadInitial() {
      try {
        requestCountRef.current += 1;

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

        const uniqueItems = [];
        const candidateIds = [];
        const candidateSet = new Set();

        for (const item of metas) {
          const key = getRelatedItemKey(item, catalogType);

          if (!key) continue;

          if (!seenRef.current.has(key)) {
            seenRef.current.add(key);

            uniqueItems.push({
              ...item,
              type: item.type || catalogType
            });
          }

          const candidateId = getRelatedCandidateId(item);

          if (
            candidateId &&
            candidateId !== contentId &&
            !candidateSet.has(candidateId)
          ) {
            candidateSet.add(candidateId);
            candidateIds.push(candidateId);
          }
        }

        itemsRef.current = uniqueItems;
        candidatesRef.current = candidateIds;

        setItems(uniqueItems);
        updateHasMore();
      } catch (err) {
        if (
          err.name !== "AbortError" &&
          version === requestVersionRef.current
        ) {
          initialFailedRef.current = true;
          setError(err.message || "Could not load related items.");
        }
      } finally {
        if (version === requestVersionRef.current) {
          busyRef.current = false;
          setLoading(false);
        }
      }
    }

    loadInitial();

    return () => {
      controller.abort();

      requestVersionRef.current += 1;
      busyRef.current = false;
    };
  }, [catalogType, contentId, updateHasMore]);

  /**
   * Load more:
   *
   * Use candidates from the original 20 results only.
   * Continue requesting candidates until:
   * - 20 new unique items are collected, or
   * - the 5-request limit is reached, or
   * - no candidates remain.
   */
  const loadMore = useCallback(async () => {
    if (busyRef.current || !canLoadMore()) return;

    const version = requestVersionRef.current;

    const controller = new AbortController();
    controllerRef.current = controller;

    busyRef.current = true;
    setLoading(true);
    setError("");

    let addedItems = [];

    try {
      while (
        addedItems.length < RELATED_PAGE_SIZE &&
        requestCountRef.current < RELATED_MAX_REQUESTS
      ) {
        let candidateId = pendingCandidateRef.current;

        if (!candidateId) {
          if (
            candidateCursorRef.current >=
            candidatesRef.current.length
          ) {
            break;
          }

          candidateId =
            candidatesRef.current[candidateCursorRef.current];

          pendingCandidateRef.current = candidateId;
        }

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

        // This candidate has now been processed successfully.
        pendingCandidateRef.current = "";
        candidateCursorRef.current += 1;

        for (const item of metas) {
          const key = getRelatedItemKey(item, catalogType);

          if (!key || seenRef.current.has(key)) {
            continue;
          }

          seenRef.current.add(key);

          addedItems.push({
            ...item,
            type: item.type || catalogType
          });

          if (addedItems.length >= RELATED_PAGE_SIZE) {
            break;
          }
        }
      }

      if (
        controller.signal.aborted ||
        version !== requestVersionRef.current
      ) {
        return;
      }

      if (addedItems.length > 0) {
        const nextItems = [
          ...itemsRef.current,
          ...addedItems
        ];

        itemsRef.current = nextItems;
        setItems(nextItems);
      }

      updateHasMore();
    } catch (err) {
      if (
        err.name !== "AbortError" &&
        version === requestVersionRef.current
      ) {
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
  }, [catalogType, canLoadMore, updateHasMore]);

  /**
   * Retry:
   * - Retry the original request if it failed.
   * - Otherwise retry the failed candidate.
   */
  const retry = useCallback(async () => {
    if (busyRef.current) return;

    if (initialFailedRef.current) {
      const controller = new AbortController();
      controllerRef.current = controller;

      const version = requestVersionRef.current;

      busyRef.current = true;
      setLoading(true);
      setError("");

      try {
        if (
          requestCountRef.current >= RELATED_MAX_REQUESTS
        ) {
          throw new Error("Related Items request limit reached.");
        }

        requestCountRef.current += 1;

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

        const uniqueItems = [];
        const candidateIds = [];
        const candidateSet = new Set();

        for (const item of metas) {
          const key = getRelatedItemKey(item, catalogType);

          if (!key) continue;

          if (!seenRef.current.has(key)) {
            seenRef.current.add(key);

            uniqueItems.push({
              ...item,
              type: item.type || catalogType
            });
          }

          const candidateId = getRelatedCandidateId(item);

          if (
            candidateId &&
            candidateId !== contentId &&
            !candidateSet.has(candidateId)
          ) {
            candidateSet.add(candidateId);
            candidateIds.push(candidateId);
          }
        }

        itemsRef.current = uniqueItems;
        candidatesRef.current = candidateIds;

        candidateCursorRef.current = 0;
        pendingCandidateRef.current = "";

        initialFailedRef.current = false;

        setItems(uniqueItems);
        setError("");
        updateHasMore();
      } catch (err) {
        if (
          err.name !== "AbortError" &&
          version === requestVersionRef.current
        ) {
          setError(err.message || "Could not load related items.");
        }
      } finally {
        if (version === requestVersionRef.current) {
          busyRef.current = false;
          setLoading(false);
        }
      }

      return;
    }

    await loadMore();
  }, [
    catalogType,
    contentId,
    loadMore,
    updateHasMore
  ]);

  useInfiniteScroll(
    sentinelRef,
    loadMore,
    Boolean(hasMore && !loading && !error)
  );

  /**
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
          <button type="button" onClick={retry}>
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
          <button type="button" onClick={retry}>
            Retry
          </button>
        </p>
      )}

      {!hasMore && items.length > 0 && (
        <p className="muted-note">
          You have reached the end of related items.
        </p>
      )}
    </section>
  );
}
