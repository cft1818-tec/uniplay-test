import { useRef } from "react";
import { ChevronRight, LoaderCircle } from "lucide-react";

import ContentCard from "./ContentCard.jsx";
import useCatalog from "../../hooks/useCatalog.js";
import useInfiniteScroll from "../../hooks/useInfiniteScroll.js";

export default function ContentRow({ catalog }) {
  const {
    items,
    loading,
    error,
    hasMore,
    loadMore,
    retry
  } = useCatalog(catalog);

  const sentinel = useRef(null);

  useInfiniteScroll(
    sentinel,
    loadMore,
    hasMore && !loading && !error
  );

  if (!items.length && loading) {
    return (
      <section className="catalog-section">
        <div className="section-heading">
          <h2>{catalog.name}</h2>
        </div>

        <div className="card-strip">
          {Array.from({ length: 6 }, (_, index) => (
            <div
              className="card-skeleton"
              key={index}
            />
          ))}
        </div>
      </section>
    );
  }

  if (!items.length && error) {
    return (
      <section className="catalog-section">
        <div className="section-heading">
          <h2>{catalog.name}</h2>
        </div>

        <p className="inline-error">
          {error}{" "}
          <button onClick={retry}>Retry</button>
        </p>
      </section>
    );
  }

  if (!items.length) return null;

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

      <div className="card-strip">

        {items.map((item, index) => {
          const normalizedItem = {
            ...item,
            type: item.type || catalog.type
          };

          return (
            <ContentCard
              key={`${normalizedItem.type}-${normalizedItem.id || normalizedItem.name || index}-${index}`}
              item={normalizedItem}
            />
          );
        })}

        {hasMore && (
          <div
            ref={sentinel}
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

      {error && (
        <p className="inline-error">
          {error}{" "}
          <button onClick={retry}>Retry</button>
        </p>
      )}

    </section>
  );
}
