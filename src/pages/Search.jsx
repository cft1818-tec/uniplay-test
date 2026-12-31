import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Search as SearchIcon } from "lucide-react";

import { getSearchCatalog } from "../services/aio/catalog.js";
import ContentCard from "../components/common/ContentCard.jsx";
import SearchBar from "../components/search/SearchBar.jsx";

const SEARCH_TYPES = ["movie", "series", "anime movie", "anime series"];

function getGroupTitle(type) {
  const titles = {
    movie: "Movies",
    series: "Series",
    "anime movie": "Anime movies",
    "anime series": "Anime series"
  };

  return titles[type] || type;
}

export default function SearchPage() {
  const [params] = useSearchParams();
  const query = params.get("q") || "";

  const [groups, setGroups] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!query.trim()) {
      setGroups([]);
      return;
    }

    const controller = new AbortController();

    setLoading(true);
    setError("");
    setGroups([]);

    Promise.all(
      SEARCH_TYPES.map(async (type) => {
        try {
          const result = await getSearchCatalog(
            type,
            query,
            controller.signal
          );

          return {
            type,
            items: result?.metas || []
          };
        } catch (err) {
          if (err.name === "AbortError") throw err;

          return {
            type,
            items: [],
            error: err.message
          };
        }
      })
    )
      .then(setGroups)
      .catch((err) => {
        if (err.name !== "AbortError") {
          setError(err.message);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [query]);

  const total = groups.reduce(
    (sum, group) => sum + group.items.length,
    0
  );

  return (
    <div className="inner-page">
      <div className="page-heading">
        <span className="eyebrow">AIO FINAL SEARCH</span>
        <h1>Search results</h1>
        <p>
          IMDb helps with suggestions. All results below come from AIO.
        </p>
      </div>

      <div className="search-page-bar">
        <SearchBar />
      </div>

      {query && (
        <div className="result-summary">
          <SearchIcon size={16} />
          Results for <b>“{query}”</b>
          {!loading && <span>{total} results</span>}
        </div>
      )}

      {loading && (
        <div className="search-loading">
          <div className="loading-pulse" />
          Searching AIO catalogs…
        </div>
      )}

      {error && <div className="error-banner">{error}</div>}

      {!loading && query && total === 0 && !error && (
        <div className="empty-state">
          <SearchIcon size={30} />
          <h3>No results found</h3>
          <p>Try another title or spelling.</p>
        </div>
      )}

      {groups.map(
        (group) =>
          group.items.length > 0 && (
            <section className="search-group" key={group.type}>
              <div className="section-heading">
                <h2>{getGroupTitle(group.type)}</h2>
                <span>{group.items.length} items</span>
              </div>

              <div className="result-grid">
                {group.items.map((item, index) => (
                  <ContentCard
                    key={`${item.id}-${index}`}
                    item={item}
                  />
                ))}
              </div>
            </section>
          )
      )}
    </div>
  );
}
