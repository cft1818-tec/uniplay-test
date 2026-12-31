
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState
} from "react";

import { getCatalogPage } from "../services/aio/catalog.js";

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

export default function useCatalog(catalog, selectedExtras = {}) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [hasMore, setHasMore] = useState(true);

  const [activeExtras, setActiveExtras] = useState(selectedExtras);
  const [fallbackNotice, setFallbackNotice] = useState("");
  const [fallbackExhausted, setFallbackExhausted] = useState(false);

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

  const pageSize = Math.max(
    1,
    Number(catalog?.pageSize) || 25
  );

  const load = useCallback(async (reset = false) => {
    if (!catalog?.id || !catalog?.type) return;

    if (busyRef.current && !reset) return;
    if (!hasMoreRef.current && !reset) return;

    if (reset) {
      controllerRef.current?.abort();

      skipRef.current = 0;
      hasMoreRef.current = true;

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

      // Automatic Country fallback.
      // Only runs on the first page when no results are returned.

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
              throw new Error(
                String(fallbackResult.error)
              );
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

      // Keep the successful fallback Country active.
      activeExtrasRef.current = requestExtras;
      setActiveExtras({ ...requestExtras });

      setItems(previous => {
        if (reset) {
          return metas;
        }

        const existing = new Set(
          previous.map(item =>
            `${item.type || catalog.type}:${item.id}`
          )
        );

        const unique = metas.filter(item => {
          const key = `${item.type || catalog.type}:${item.id}`;

          if (existing.has(key)) {
            return false;
          }

          existing.add(key);
          return true;
        });

        return [...previous, ...unique];
      });

      skipRef.current = requestedSkip + metas.length;

      const moreAvailable = metas.length >= pageSize;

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
  }, [
    catalog,
    extrasKey,
    pageSize
  ]);

  const loadMore = useCallback(() => {
    if (
      !busyRef.current &&
      hasMoreRef.current
    ) {
      load(false);
    }
  }, [load]);

  const retry = useCallback(() => {
    if (items.length === 0) {
      load(true);
    } else {
      load(false);
    }
  }, [load, items.length]);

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
