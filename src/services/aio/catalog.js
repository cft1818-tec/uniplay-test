import { getCatalog } from "./client.js";

export function getCatalogPage(catalog, skip = 0, signal) {
  const extras = {};

  const catalogExtras = Array.isArray(catalog?.extra)
    ? catalog.extra
    : [];

  for (const extra of catalogExtras) {
    if (!extra?.name) continue;

    if (extra.name === "skip") {
      extras.skip = skip;
    } else if (extra.default !== undefined) {
      extras[extra.name] = extra.default;
    }
  }

  return getCatalog(
    catalog.type,
    catalog.id,
    extras,
    { signal }
  );
}

export function getSearchCatalog(type, query, signal) {
  const idByType = {
    movie: "search.movie",
    series: "search.series",
    "anime movie": "search.anime_movie",
    "anime series": "search.anime_series"
  };

  const catalogId = idByType[type];

  if (!catalogId) {
    throw new Error(`Unsupported AIO search type: ${type}`);
  }

  return getCatalog(
    type,
    catalogId,
    {
      search: query,
      skip: 0
    },
    { signal }
  );
}
