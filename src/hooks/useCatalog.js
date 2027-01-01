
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

// Fill only missing posters using Fallback AIO.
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
      if (signal?.aborted) {
        return;
      }

      const index = nextIndex++;

      if (index >= metas.length) {
        return;
      }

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

        if (signal?.aborted) {
          return;
        }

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
  const controllerRef = useRef(null);
  const requestIdRef = useRef(0);
  const activeExtrasRef = useRef(selectedExtras);

  const extrasKey = useMemo(
    () => JSON.stringify(selectedExtras),
    [selectedExtras]
  );

  const load = useCallback(async (reset = false) => {
    if (!catalog?.id || !catalog?.type) return;

    if (busyRef.current && !reset) return;
    if (!hasMoreRef.current && !reset) return;

    if (reset) {
      controllerRef.current?.abort();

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
    controllerRef.current = controller;

    const requestId = ++requestIdRef.current;
    const requestedSkip = reset ? 0 : skipRef.current;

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
        requestId !== requestIdRef.current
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
              requestId !== requestIdRef.current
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
              requestId !== requestIdRef.current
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
        requestId !== requestIdRef.current
      ) {
        return;
      }

      // Enrich missing catalog posters only.
      metas = await enrichCatalogPosters(
        metas,
        catalog.type,
        controller.signal
      );

      if (
        controller.signal.aborted ||
        requestId !== requestIdRef.current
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

      const nextItems = reset
        ? uniqueMetas
        : [...itemsRef.current, ...uniqueMetas];

      itemsRef.current = nextItems;
      setItems(nextItems);

      // Advance by the actual number returned by AIO.
      skipRef.current = requestedSkip + metas.length;

      // AIO does not provide a reliable total count.
      // Continue while the API returns new content.
      const moreAvailable =
        metas.length > 0 &&
        uniqueMetas.length > 0;

      hasMoreRef.current = moreAvailable;
      setHasMore(moreAvailable);

    } catch (err) {
      if (
        err.name !== "AbortError" &&
        requestId === requestIdRef.current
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
      controllerRef.current?.abort();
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
