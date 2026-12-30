import { useEffect, useState } from "react";
import useDebounce from "./useDebounce.js";
import { fetchImdbSuggestions } from "../services/imdb/suggestions.js";

export default function useSearch(query) {
const debounced = useDebounce(query.trim(), 220);
const [suggestions, setSuggestions] = useState([]);
const [loading, setLoading] = useState(false);

useEffect(() => {
if (debounced.length < 2) { setSuggestions([]); return; }
const controller = new AbortController();
setLoading(true);
fetchImdbSuggestions(debounced, controller.signal)
.then(data => setSuggestions(Array.isArray(data?.d) ? data.d.slice(0, 8) : []))
.catch(error => { if (error.name !== "AbortError") setSuggestions([]); })
.finally(() => { if (!controller.signal.aborted) setLoading(false); });
return () => controller.abort();
}, [debounced]);

return { suggestions, loading };
}
