
import { useEffect, useRef, useState } from "react";
import useDebounce from "./useDebounce.js";
import { fetchImdbSuggestions } from "../services/imdb/suggestions.js";

// Shared in-memory cache across SearchBar instances.
const suggestionCache = new Map();

const CACHE_TTL = 60_000;
const MAX_CACHE_ITEMS = 40;

function getCachedSuggestions(query) {
  const cached = suggestionCache.get(query);

  if (!cached) return null;

  if (Date.now() - cached.time > CACHE_TTL) {
    suggestionCache.delete(query);
    return null;
  }

  // Refresh insertion order for simple LRU behaviour.
  suggestionCache.delete(query);
  suggestionCache.set(query, cached);

  return cached.data;
}

function saveSuggestions(query, data) {
  suggestionCache.delete(query);

  suggestionCache.set(query, {
    data,
    time: Date.now()
  });

  while (suggestionCache.size > MAX_CACHE_ITEMS) {
    const oldestKey = suggestionCache.keys().next().value;
    suggestionCache.delete(oldestKey);
  }
}

export default function useSearch(query) {
  const debounced = useDebounce(query.trim(), 150);

  const [suggestions, setSuggestions] = useState([]);
  const [loading, setLoading] = useState(false);

  const requestId = useRef(0);

  useEffect(() => {
    const currentRequest = ++requestId.current;
    const cleanQuery = debounced.trim().toLowerCase();

    if (cleanQuery.length < 2) {
      setSuggestions([]);
      setLoading(false);
      return;
    }

    // Return cached results immediately.
    const cached = getCachedSuggestions(cleanQuery);

    if (cached) {
      setSuggestions(cached);
      setLoading(false);
      return;
    }

    const controller = new AbortController();

    setSuggestions([]);
    setLoading(true);

    fetchImdbSuggestions(cleanQuery, controller.signal)
      .then((data) => {
        if (controller.signal.aborted) return;
        if (currentRequest !== requestId.current) return;

        const results = Array.isArray(data?.d)
          ? data.d.slice(0, 8)
          : [];

        saveSuggestions(cleanQuery, results);
        setSuggestions(results);
      })
      .catch((error) => {
        if (error.name === "AbortError") return;
        if (currentRequest !== requestId.current) return;

        console.warn("[UNIPLAY] IMDb suggestions failed:", error);
        setSuggestions([]);
      })
      .finally(() => {
        if (currentRequest === requestId.current) {
          setLoading(false);
        }
      });

    return () => {
      controller.abort();
    };
  }, [debounced]);

  return { suggestions, loading };
}
