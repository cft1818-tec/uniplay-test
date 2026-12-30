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
  const hasMoreRef = useRef(true);
  const controllerRef = useRef(null);
  const requestIdRef = useRef(0);

  const load = useCallback(async (reset = false) => {
    if (!catalog) return;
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
        controller.signal
      );

      if (requestId !== requestIdRef.current) return;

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

      skipRef.current = requestedSkip + metas.length;

      const moreAvailable = metas.length > 0;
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
  }, [catalog]);

  const loadMore = useCallback(() => {
    load(false);
  }, [load]);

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
