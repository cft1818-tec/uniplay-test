
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState
} from "react";

import { getCatalogPage } from "../services/aio/catalog.js";
import { getFallbackMeta } from "../services/aio/fallback.js";

function getCountryFilter(catalog) {
  if (catalog?.id !== "tmdb.airing_today_series") {
    return null;
  }

  const extras = Array.isArray(catalog.extra)
    ? catalog.extra
    : [];

  return extras.find(extra => {
    if (
      !extra ||
      !Array.isArray(extra.options) ||
      extra.options.length === 0
    ) {
      return false;
    }

    return (
      extra.name === "country" ||
      (
        extra.name === "genre" &&
        extra.options.every(value =>
          /^[A-Z]{2}$/.test(value)
        )
      )
    );
  }) || null;
}

function getItemKey(item, fallbackType) {
  return `${item.type || fallbackType}:${item.id}`;
}

function isMissingPoster(poster) {
  return (
    poster === undefined ||
    poster === null ||
    (
      typeof poster === "string" &&
      poster.trim() === ""
    )
  );
}

// Enrich missing posters in the background.
async function enrichCatalogPosters(
  metas,
  fallbackType,
  signal
) {
  if (!Array.isArray(metas) || metas.length === 0) {
    return metas;
  }

  const enrichedMetas = [...metas];

  let nextIndex = 0;

  const workerCount = Math.min(3, metas.length);

  async function worker() {
    while (true) {
      if (signal?.aborted) return;

      const index = nextIndex++;

      if (index >= metas.length) return;

      const item = metas[index];

      if (
        !item ||
        item.id === undefined ||
        item.id === null ||
        item.id === "" ||
        !isMissingPoster(item.poster)
      ) {
        continue;
      }

      const itemType = item.type || fallbackType;

      try {
        const response = await getFallbackMeta(
          itemType,
          item.id,
          { signal }
        );

        if (signal?.aborted) return;

        const fallbackMeta = response?.meta;

        if (
          fallbackMeta &&
          !isMissingPoster(fallbackMeta.poster)
        ) {
          enrichedMetas[index] = {
            ...item,
            poster: fallbackMeta.poster
          };
        }

      } catch (error) {
        if (error?.name === "AbortError") {
          return;
        }

        console.warn(
          `[UNIPLAY] Fallback poster failed for ${itemType}:${item.id}:`,
          error.message
        );
      }
    }
  }

  await Promise.all(
    Array.from(
      { length: workerCount },
      () => worker()
    )
  );

  return enrichedMetas;
}

export default function useCatalog(catalog, selectedExtras = {}) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [hasMore, setHasMore] = useState(true);

  const [activeExtras, setActiveExtras] = useState(selectedExtras);
  const [fallbackNotice, setFallbackNotice] = useState("");
  const [fallbackExhausted, setFallbackExhausted] = useState(false);

  const itemsRef = useRef([]);
  const skipRef = useRef(0);
  const busyRef = useRef(false);
  const hasMoreRef = useRef(true);

  const requestIdRef = useRef(0);
  const generationRef = useRef(0);

  const activeExtrasRef = useRef(selectedExtras);
  const activeControllersRef = useRef(new Set());

  const extrasKey = useMemo(
    () => JSON.stringify(selectedExtras),
    [selectedExtras]
  );

  const load = useCallback(async (reset = false) => {
    if (!catalog?.id || !catalog?.type) return;

    if (busyRef.current && !reset) return;
    if (!hasMoreRef.current && !reset) return;

    if (reset) {
      // Cancel previous page and background enrichment requests.
      for (const activeController of activeControllersRef.current) {
        activeController.abort();
      }

      activeControllersRef.current.clear();

      generationRef.current++;

      skipRef.current = 0;
      hasMoreRef.current = true;
      itemsRef.current = [];

      setItems([]);
      setHasMore(true);
      setError("");
      setFallbackNotice("");
      setFallbackExhausted(false);

      const initialExtras = JSON.parse(extrasKey);

      activeExtrasRef.current = initialExtras;
      setActiveExtras(initialExtras);
    }

    const controller = new AbortController();

    activeControllersRef.current.add(controller);

    const generation = generationRef.current;
    const requestId = ++requestIdRef.current;

    const requestedSkip = reset ? 0 : skipRef.current;

    let enrichmentPending = false;

    busyRef.current = true;
    setLoading(true);
    setError("");

    try {
      let requestExtras = reset
        ? JSON.parse(extrasKey)
        : { ...activeExtrasRef.current };

      let result = await getCatalogPage(
        catalog,
        requestedSkip,
        controller.signal,
        requestExtras
      );

      if (
        controller.signal.aborted ||
        requestId !== requestIdRef.current ||
        generation !== generationRef.current
      ) {
        return;
      }

      if (result?.error) {
        throw new Error(String(result.error));
      }

      let metas = Array.isArray(result?.metas)
        ? result.metas
        : [];

      // Automatic country fallback.
      if (reset && metas.length === 0) {
        const countryFilter = getCountryFilter(catalog);

        if (countryFilter) {
          const countryName = countryFilter.name;
          const originalCountry = requestExtras[countryName];

          const otherCountries = countryFilter.options.filter(
            country => country !== originalCountry
          );

          let foundCountry = false;

          for (const country of otherCountries) {
            if (
              controller.signal.aborted ||
              requestId !== requestIdRef.current ||
              generation !== generationRef.current
            ) {
              return;
            }

            const fallbackExtras = {
              ...requestExtras,
              [countryName]: country
            };

            const fallbackResult = await getCatalogPage(
              catalog,
              0,
              controller.signal,
              fallbackExtras
            );

            if (
              controller.signal.aborted ||
              requestId !== requestIdRef.current ||
              generation !== generationRef.current
            ) {
              return;
            }

            if (fallbackResult?.error) {
              throw new Error(String(fallbackResult.error));
            }

            const fallbackMetas = Array.isArray(
              fallbackResult?.metas
            )
              ? fallbackResult.metas
              : [];

            if (fallbackMetas.length > 0) {
              metas = fallbackMetas;
              requestExtras = fallbackExtras;
              foundCountry = true;

              setFallbackNotice(
                `No results for ${originalCountry}. Automatically showing ${country} results.`
              );

              break;
            }
          }

          if (!foundCountry) {
            setFallbackExhausted(true);
          }
        }
      }

      if (
        controller.signal.aborted ||
        requestId !== requestIdRef.current ||
        generation !== generationRef.current
      ) {
        return;
      }

      activeExtrasRef.current = requestExtras;
      setActiveExtras({ ...requestExtras });

      // Remove invalid entries and duplicate IDs.
      const existing = new Set(
        reset
          ? []
          : itemsRef.current.map(item =>
              getItemKey(item, catalog.type)
            )
      );

      const uniqueMetas = [];

      for (const item of metas) {
        if (
          !item ||
          item.id === undefined ||
          item.id === null ||
          item.id === ""
        ) {
          continue;
        }

        const key = getItemKey(item, catalog.type);

        if (existing.has(key)) continue;

        existing.add(key);
        uniqueMetas.push(item);
      }

      // Render Main AIO items immediately.
      const nextItems = reset
        ? uniqueMetas
        : [...itemsRef.current, ...uniqueMetas];

      itemsRef.current = nextItems;
      setItems(nextItems);

      // Advance using the catalogue's configured page size.
      // Returned item count may be smaller than pageSize.
      const configuredPageSize = Number(catalog.pageSize);

      const pageStep =
        Number.isFinite(configuredPageSize) &&
        configuredPageSize > 0
          ? configuredPageSize
          : metas.length;

      skipRef.current = requestedSkip + pageStep;

      // Continue if AIO returned content.
      // Duplicate entries alone should not stop pagination.
      const moreAvailable = metas.length > 0;

      hasMoreRef.current = moreAvailable;
      setHasMore(moreAvailable);

      // Start poster enrichment without blocking the catalogue.
      const hasMissingPosters = uniqueMetas.some(
        item =>
          isMissingPoster(item.poster) &&
          item.id !== undefined &&
          item.id !== null &&
          item.id !== ""
      );

      if (hasMissingPosters) {
        enrichmentPending = true;

        enrichCatalogPosters(
          uniqueMetas,
          catalog.type,
          controller.signal
        )
          .then(enrichedMetas => {
            if (
              controller.signal.aborted ||
              generation !== generationRef.current
            ) {
              return;
            }

            const enrichedByKey = new Map();

            for (const item of enrichedMetas) {
              if (
                item &&
                !isMissingPoster(item.poster)
              ) {
                enrichedByKey.set(
                  getItemKey(item, catalog.type),
                  item.poster
                );
              }
            }

            if (enrichedByKey.size === 0) return;

            const updatedItems = itemsRef.current.map(item => {
              const key = getItemKey(item, catalog.type);
              const fallbackPoster = enrichedByKey.get(key);

              if (
                fallbackPoster &&
                isMissingPoster(item.poster)
              ) {
                return {
                  ...item,
                  poster: fallbackPoster
                };
              }

              return item;
            });

            itemsRef.current = updatedItems;
            setItems(updatedItems);
          })
          .catch(error => {
            if (error?.name !== "AbortError") {
              console.warn(
                "[UNIPLAY] Background poster enrichment failed:",
                error.message
              );
            }
          })
          .finally(() => {
            activeControllersRef.current.delete(controller);
          });
      }

    } catch (err) {
      if (
        err.name !== "AbortError" &&
        requestId === requestIdRef.current &&
        generation === generationRef.current
      ) {
        setError(
          err.message || "Could not load catalog."
        );
      }
    } finally {
      if (requestId === requestIdRef.current) {
        busyRef.current = false;
        setLoading(false);
      }

      if (!enrichmentPending) {
        activeControllersRef.current.delete(controller);
      }
    }
  }, [catalog, extrasKey]);

  const loadMore = useCallback(() => {
    if (
      !busyRef.current &&
      hasMoreRef.current
    ) {
      load(false);
    }
  }, [load]);

  const retry = useCallback(() => {
    if (itemsRef.current.length === 0) {
      load(true);
    } else {
      load(false);
    }
  }, [load]);

  useEffect(() => {
    load(true);

    return () => {
      requestIdRef.current++;
      generationRef.current++;

      for (const controller of activeControllersRef.current) {
        controller.abort();
      }

      activeControllersRef.current.clear();

      busyRef.current = false;
    };
  }, [load]);

  return {
    items,
    loading,
    error,
    hasMore,
    loadMore,
    retry,
    activeExtras,
    fallbackNotice,
    fallbackExhausted
  };
}
