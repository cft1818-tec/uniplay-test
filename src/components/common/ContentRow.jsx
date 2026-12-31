
import {
  useEffect,
  useMemo,
  useState
} from "react";

import {
  ChevronRight,
  LoaderCircle,
  SlidersHorizontal
} from "lucide-react";

import ContentCard from "./ContentCard.jsx";

import useCatalog from "../../hooks/useCatalog.js";
import useInfiniteScroll from "../../hooks/useInfiniteScroll.js";

function getFilterLabel(catalog, extra) {
  const id = catalog.id || "";
  const options = extra.options || [];

  if (extra.name === "search") return "Search";
  if (extra.name === "skip") return "Page";

  if (id === "tmdb.airing_today_series") {
    return "Country";
  }

  if (id.includes("trending")) {
    return "Period";
  }

  if (id === "mal.seasons_anime") {
    return "Season";
  }

  if (id === "mal.schedule_anime") {
    return "Weekday";
  }

  if (extra.name === "genre") {
    if (
      options.includes("Fall 2026") ||
      options.some(value =>
        /^(Fall|Winter|Spring|Summer) \d{4}$/.test(value)
      )
    ) {
      return "Season";
    }

    if (
      options.includes("Monday") ||
      options.includes("Sunday")
    ) {
      return "Weekday";
    }

    if (
      options.length > 0 &&
      options.every(value => /^[A-Z]{2}$/.test(value))
    ) {
      return "Country";
    }

    if (
      options.includes("Day") &&
      options.includes("Week")
    ) {
      return "Period";
    }

    return "Genre";
  }

  return extra.name.charAt(0).toUpperCase() +
    extra.name.slice(1);
}

export default function ContentRow({ catalog }) {
  const filterExtras = useMemo(() => {
    return (catalog.extra || []).filter(
      extra =>
        extra.name !== "skip" &&
        Array.isArray(extra.options) &&
        extra.options.length > 0
    );
  }, [catalog]);

  const initialFilters = useMemo(() => {
    const values = {};

    for (const extra of filterExtras) {
      if (extra.default !== undefined) {
        values[extra.name] = extra.default;
      } else if (extra.options.length > 0) {
        values[extra.name] = extra.options[0];
      }
    }

    return values;
  }, [filterExtras]);

  const [selectedExtras, setSelectedExtras] = useState(
    initialFilters
  );

  const {
    items,
    loading,
    error,
    hasMore,
    loadMore,
    retry,
    activeExtras,
    fallbackNotice,
    fallbackExhausted
  } = useCatalog(catalog, selectedExtras);

  // Keep selected filters in sync when the catalog changes.
  useEffect(() => {
    setSelectedExtras(initialFilters);
  }, [initialFilters]);

  // Sync automatically selected fallback Country
  // with the parent filter state.
  useEffect(() => {
    if (!fallbackNotice) return;

    const activeCountry = activeExtras?.genre ??
      activeExtras?.country;

    if (!activeCountry) return;

    const countryKey = activeExtras?.genre !== undefined
      ? "genre"
      : "country";

    if (selectedExtras[countryKey] !== activeCountry) {
      setSelectedExtras(previous => ({
        ...previous,
        [countryKey]: activeCountry
      }));
    }
  }, [
    fallbackNotice,
    activeExtras,
    selectedExtras
  ]);

  const sentinelRef = useMemo(
    () => ({ current: null }),
    []
  );

  useInfiniteScroll(
    sentinelRef,
    loadMore,
    hasMore && !loading && !error
  );

  function updateFilter(name, value) {
    setSelectedExtras(previous => ({
      ...previous,
      [name]: value
    }));
  }

  return (
    <section className="catalog-section">
      <div className="section-heading">
        <div>
          <span className="eyebrow">
            {(catalog.type || "").toUpperCase()}
          </span>

          <h2>{catalog.name}</h2>
        </div>

        <span className="section-arrow">
          <ChevronRight size={18} />
        </span>
      </div>

      {filterExtras.length > 0 && (
        <div className="catalog-filters">
          <div className="catalog-filter-label">
            <SlidersHorizontal size={15} />
            <span>Filter</span>
          </div>

          {filterExtras.map(extra => (
            <label
              className="catalog-filter"
              key={extra.name}
            >
              <span>
                {getFilterLabel(catalog, extra)}
              </span>

              <select
                value={
                  activeExtras?.[extra.name] ??
                  selectedExtras[extra.name] ??
                  extra.default ??
                  extra.options[0]
                }
                onChange={event =>
                  updateFilter(
                    extra.name,
                    event.target.value
                  )
                }
                aria-label={getFilterLabel(catalog, extra)}
              >
                {extra.options.map(option => (
                  <option
                    key={option}
                    value={option}
                  >
                    {option}
                  </option>
                ))}
              </select>
            </label>
          ))}
        </div>
      )}

      {fallbackNotice && (
        <p className="catalog-fallback-notice">
          <span>Automatic country selection:</span>{" "}
          {fallbackNotice}
        </p>
      )}

      {loading && items.length === 0 && (
        <div className="card-strip">
          {Array.from({ length: 6 }, (_, index) => (
            <div
              className="card-skeleton"
              key={index}
            />
          ))}
        </div>
      )}

      {error && items.length === 0 && (
        <p className="inline-error">
          {error}{" "}
          <button onClick={retry}>
            Retry
          </button>
        </p>
      )}

      {!loading && !error && items.length === 0 && (
        <p className="inline-error">
          {fallbackExhausted
            ? "No content is available in any of the available countries today."
            : "No content available for this selection."}
        </p>
      )}

      {items.length > 0 && (
        <div className="card-strip">
          {items.map((item, index) => {
            const normalizedItem = {
              ...item,
              type: item.type || catalog.type
            };

            return (
              <ContentCard
                key={`${normalizedItem.type}-${normalizedItem.id || normalizedItem.name || index}`}
                item={normalizedItem}
              />
            );
          })}

          {hasMore && (
            <div
              ref={node => {
                sentinelRef.current = node;
              }}
              className="scroll-sentinel"
            >
              {loading && (
                <LoaderCircle
                  className="spin"
                  size={20}
                />
              )}
            </div>
          )}
        </div>
      )}

      {error && items.length > 0 && (
        <p className="inline-error">
          {error}{" "}
          <button onClick={retry}>
            Retry
          </button>
        </p>
      )}
    </section>
  );
}
