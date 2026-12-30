import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { LoaderCircle, Search, X } from "lucide-react";
import useSearch from "../../hooks/useSearch.js";

export default function SearchBar({ compact = false }) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);

  const { suggestions, loading } = useSearch(query);

  const navigate = useNavigate();
  const wrap = useRef(null);

  useEffect(() => {
    const close = (event) => {
      if (wrap.current && !wrap.current.contains(event.target)) {
        setOpen(false);
      }
    };

    document.addEventListener("pointerdown", close);

    return () => {
      document.removeEventListener("pointerdown", close);
    };
  }, []);

  const submit = (value) => {
    const term = (value || query).trim();

    if (!term) return;

    setQuery(term);
    setOpen(false);

    navigate(`/search?q=${encodeURIComponent(term)}`);
  };

  return (
    <div
      className={`search-wrap ${compact ? "search-compact" : ""}`}
      ref={wrap}
    >
      <form
        className="search-input-wrap"
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <Search size={18} />

        <input
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          placeholder="Search movies, series, anime..."
          aria-label="Search titles"
        />

        {loading && <LoaderCircle size={16} className="spin" />}

        {query && (
          <button
            type="button"
            className="clear-search"
            onClick={() => setQuery("")}
            aria-label="Clear search"
          >
            <X size={15} />
          </button>
        )}
      </form>

      {open && query.trim().length >= 2 && (
        <div className="suggestions-panel">
          <div className="suggestion-label">
            IMDb QUICK SUGGESTIONS
          </div>

          {suggestions.length ? (
            suggestions.map((item) => (
              <button
                className="suggestion-item"
                key={item.id}
                onClick={() => submit(item.l || item.q || query)}
              >
                {item.i?.imageUrl ? (
                  <img
                    src={item.i.imageUrl}
                    alt=""
                    loading="lazy"
                  />
                ) : (
                  <span className="suggestion-placeholder">
                    <Search size={15} />
                  </span>
                )}

                <span className="suggestion-copy">
                  <b>{item.l || item.q}</b>
                  <small>
                    {[item.y, item.s, item.qid]
                      .filter(Boolean)
                      .join(" · ")}
                  </small>
                </span>

                <span className="suggestion-source">
                  IMDb
                </span>
              </button>
            ))
          ) : (
            !loading && (
              <div className="suggestion-empty">
                No IMDb suggestions. Press Enter to search AIO directly.
              </div>
            )
          )}

          <button
            className="suggestion-all"
            onClick={() => submit()}
          >
            Search AIO for “{query}”
          </button>
        </div>
      )}
    </div>
  );
}
