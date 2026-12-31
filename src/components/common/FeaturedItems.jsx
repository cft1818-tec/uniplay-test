
import { useEffect, useState } from "react";

import { Star } from "lucide-react";

import ContentCard from "./ContentCard.jsx";

import featuredItems from "../../data/featuredItems.js";
import { fetchFeaturedItems } from "../../services/aio/featured.js";

const ITEM_COUNT = 6;

export default function FeaturedItems() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();

    let active = true;

    async function loadFeaturedItems() {
      setLoading(true);

      try {
        const results = await fetchFeaturedItems(
          featuredItems,
          controller.signal
        );

        if (!active || controller.signal.aborted) {
          return;
        }

        const orderedItems = Array.from(
          { length: ITEM_COUNT },
          (_, index) => {
            const result = results.find(
              entry => entry.index === index
            );

            return result?.item || null;
          }
        );

        setItems(orderedItems);
      } catch (error) {
        if (
          error.name !== "AbortError" &&
          active
        ) {
          console.error(
            "[UNIPLAY] Featured Items loading failed:",
            error
          );

          setItems(
            Array(ITEM_COUNT).fill(null)
          );
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    loadFeaturedItems();

    return () => {
      active = false;
      controller.abort();
    };
  }, []);

  return (
    <section className="catalog-section featured-items-section">
      <div className="section-heading">
        <div>
          <span className="eyebrow">
            HANDPICKED FOR YOU
          </span>

          <h2>
            Featured Items
          </h2>
        </div>

        <span className="section-arrow">
          <Star size={17} />
        </span>
      </div>

      <div className="card-strip">
        {loading
          ? Array.from(
              { length: ITEM_COUNT },
              (_, index) => (
                <div
                  className="card-skeleton"
                  key={`featured-loading-${index}`}
                />
              )
            )
          : items.map((item, index) => {
              if (item) {
                return (
                  <ContentCard
                    key={`featured-${index}-${item.type}-${item.id}`}
                    item={item}
                  />
                );
              }

              return (
                <div
                  className="content-card featured-unavailable"
                  key={`featured-unavailable-${index}`}
                >
                  <div
                    className="poster-frame"
                    style={{
                      display: "grid",
                      placeItems: "center",
                      padding: "12px",
                      textAlign: "center",
                      background: "linear-gradient(145deg, #191c24, #101217)"
                    }}
                  >
                    <div>
                      <Star
                        size={23}
                        style={{
                          color: "#777",
                          marginBottom: "9px"
                        }}
                      />

                      <div
                        style={{
                          color: "#aeb2bc",
                          fontSize: "11px",
                          fontWeight: 700
                        }}
                      >
                        Featured Item
                      </div>

                      <div
                        style={{
                          color: "#777",
                          fontSize: "9px",
                          marginTop: "5px"
                        }}
                      >
                        Metadata unavailable
                      </div>
                    </div>
                  </div>

                  <div className="card-info">
                    <b>Unavailable</b>
                    <span>Try again after updating</span>
                  </div>
                </div>
              );
            })}
      </div>
    </section>
  );
}
