import { useCallback, useEffect, useRef, useState } from "react";
import { getCatalogPage } from "../services/aio/catalog.js";

export default function useCatalog(catalog) {
const [items, setItems] = useState([]);
const [loading, setLoading] = useState(false);
const [error, setError] = useState("");
const [hasMore, setHasMore] = useState(true);
const skipRef = useRef(0);
const busyRef = useRef(false);
const controllerRef = useRef(null);
const pageSize = Number(catalog?.pageSize) || 25;

const load = useCallback(async (reset = false) => {
if (!catalog || busyRef.current) return;
busyRef.current = true;
setLoading(true);
setError("");
if (reset) {
controllerRef.current?.abort();
controllerRef.current = new AbortController();
skipRef.current = 0;
setItems([]);
setHasMore(true);
} else if (!controllerRef.current || controllerRef.current.signal.aborted) {
controllerRef.current = new AbortController();
}
const requestedSkip = reset ? 0 : skipRef.current;
try {
const result = await getCatalogPage(catalog, requestedSkip, controllerRef.current.signal);
const metas = Array.isArray(result?.metas) ? result.metas : [];
setItems(prev => reset ? metas : [...prev, ...metas]);
skipRef.current = requestedSkip + metas.length;
setHasMore(metas.length >= pageSize && metas.length > 0);
} catch (err) {
if (err.name !== "AbortError") setError(err.message || "Could not load catalog.");
} finally {
busyRef.current = false;
setLoading(false);
}
}, [catalog, pageSize]);

useEffect(() => {
load(true);
return () => controllerRef.current?.abort();
}, [load]);

return { items, loading, error, hasMore, loadMore: () => load(false), retry: () => load(items.length === 0) };
}
