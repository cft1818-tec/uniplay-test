import {
  useCallback,
  useEffect,
  useRef,
  useState
} from "react";

import { getCatalogPage } from "../services/aio/catalog.js";

export default function useCatalog(catalog) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [hasMore, setHasMore] = useState(true);

  const skipRef = useRef(0);
  const busyRef = useRef(false);
  const controllerRef = useRef(null);
  const requestIdRef = useRef(0);

  const load = useCallback(async (reset = false) => {
    if (!catalog) return;

    // Prevent duplicate requests during normal scrolling.
    if (!reset && busyRef.current) return;

    // Cancel previous request when starting a fresh catalog load.
    if (reset) {
      controllerRef.current?.abort();
      busyRef.current = false;

      skipRef.current = 0;
      setItems([]);
      setHasMore(true);
    }

    if (!reset && !hasMore) return;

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
        controller.signal
      );

      // Ignore responses from outdated requests.
      if (requestId !== requestIdRef.current) return;

      const metas = Array.isArray(result?.metas)
        ? result.metas
        : [];

      setItems(previous => {
        if (reset) return metas;

        // Avoid duplicate IDs when pages overlap.
        const existingIds = new Set(
          previous.map(item => `${item.type || catalog.type}:${item.id}`)
        );

        const newItems = metas.filter(item => {
          const key = `${item.type || catalog.type}:${item.id}`;

          if (existingIds.has(key)) return false;

          existingIds.add(key);
          return true;
        });

        return [...previous, ...newItems];
      });

      // Advance by the actual number of returned metadata items.
      skipRef.current = requestedSkip + metas.length;

      // An empty response means pagination has ended.
      setHasMore(metas.length > 0);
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
  }, [catalog, hasMore]);

  const loadMore = useCallback(() => {
    if (!busyRef.current && hasMore) {
      load(false);
    }
  }, [load, hasMore]);

  const retry = useCallback(() => {
    load(items.length === 0);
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
