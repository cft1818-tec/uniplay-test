const HERO_API_URL = "https://hero-api-9142.onrender.com/hero";

export async function getHeroItems({ signal } = {}) {
  const response = await fetch(HERO_API_URL, {
    method: "GET",
    headers: {
      Accept: "application/json"
    },
    signal
  });

  if (!response.ok) {
    throw new Error(`Hero API request failed (${response.status})`);
  }

  const data = await response.json();

  if (!Array.isArray(data?.items)) {
    throw new Error("Invalid Hero API response.");
  }

  return data.items.filter(item => {
    const ids = item?.ids || {};

    return Boolean(
      item?.backdrop &&
      (
        ids.imdbId ||
        ids.tmdbId ||
        ids.tvdbId ||
        ids.anilistId ||
        ids.malId ||
        ids.kitsuId ||
        ids.raw
      )
    );
  });
}

export function getHeroDetailsUrl(item) {
  const ids = item?.ids || {};

  const type = ids.type || "movie";

  const id =
    ids.imdbId ||
    ids.tmdbId ||
    ids.tvdbId ||
    ids.anilistId ||
    ids.malId ||
    ids.kitsuId ||
    ids.raw;

  if (!id) return null;

  return `/details/${encodeURIComponent(type)}/${encodeURIComponent(String(id))}`;
}
