import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState
} from "react";

import { getCatalogPage } from "../services/aio/catalog.js";

export default function useCatalog(catalog, selectedExtras = {}) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [hasMore, setHasMore] = useState(true);

  const skipRef = useRef(0);
  const busyRef = useRef(false);
  const hasMoreRef = useRef(true);
  const controllerRef = useRef(null);
  const requestIdRef = useRef(0);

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
    }

    const controller = new AbortController();
    controllerRef.current = controller;

    const requestId = ++requestIdRef.current;
    const requestedSkip = reset ? 0 : skipRef.current;

    busyRef.current = true;
    setLoading(true);
    setError("");

    try {
      const result = await getCatalogPage(
        catalog,
        requestedSkip,
        controller.signal,
        JSON.parse(extrasKey)
      );

      if (requestId !== requestIdRef.current) return;

      if (result?.error) {
        throw new Error(String(result.error));
      }

      const metas = Array.isArray(result?.metas)
        ? result.metas
        : [];

      setItems(previous => {
        if (reset) return metas;

        const existing = new Set(
          previous.map(item =>
            `${item.type || catalog.type}:${item.id}`
          )
        );

        const unique = metas.filter(item => {
          const key = `${item.type || catalog.type}:${item.id}`;

          if (existing.has(key)) return false;

          existing.add(key);
          return true;
        });

        return [...previous, ...unique];
      });

      // AIO skip is based on the number of returned metadata items.
      skipRef.current = requestedSkip + metas.length;

      // Stop only when the returned page is shorter than pageSize.
      const moreAvailable = metas.length >= pageSize;

      hasMoreRef.current = moreAvailable;
      setHasMore(moreAvailable);

    } catch (err) {
      if (
        err.name !== "AbortError" &&
        requestId === requestIdRef.current
      ) {
        setError(err.message || "Could not load catalog.");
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
    if (!busyRef.current && hasMoreRef.current) {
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
    retry
  };
}
