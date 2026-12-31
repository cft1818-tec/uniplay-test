
const HERO_API_URL = "https://hero-api-9142.onrender.com/hero";

const HERO_CACHE_KEY = "uniplay_hero_cache_v1";
const HERO_CACHE_TTL = 10 * 60 * 1000; // 10 minutes

function readHeroCache() {
  try {
    const raw = localStorage.getItem(HERO_CACHE_KEY);

    if (!raw) return null;

    const cached = JSON.parse(raw);

    if (
      !cached ||
      !Array.isArray(cached.items) ||
      typeof cached.savedAt !== "number"
    ) {
      return null;
    }

    return cached;
  } catch {
    return null;
  }
}

function saveHeroCache(items) {
  try {
    localStorage.setItem(
      HERO_CACHE_KEY,
      JSON.stringify({
        items,
        savedAt: Date.now()
      })
    );
  } catch {
    // Continue normally if browser storage is unavailable.
  }
}

function filterHeroItems(items) {
  return items.filter(item => {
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

export async function getHeroItems({ signal } = {}) {
  const cached = readHeroCache();

  // Return cached items while the 10-minute TTL is valid.
  if (
    cached &&
    Date.now() - cached.savedAt < HERO_CACHE_TTL
  ) {
    return cached.items;
  }

  try {
    const requestUrl = `${HERO_API_URL}?_=${Date.now()}`;

    const response = await fetch(requestUrl, {
      method: "GET",
      headers: {
        Accept: "application/json"
      },
      cache: "no-store",
      signal
    });

    if (!response.ok) {
      throw new Error(
        `Hero API request failed (${response.status})`
      );
    }

    const data = await response.json();

    if (!Array.isArray(data?.items)) {
      throw new Error("Invalid Hero API response.");
    }

    const items = filterHeroItems(data.items);

    // Save only successfully fetched and validated items.
    saveHeroCache(items);

    return items;
  } catch (error) {
    // Never hide an intentional request cancellation.
    if (error.name === "AbortError") {
      throw error;
    }

    // Use expired cached data as a fallback if API is unavailable.
    if (cached?.items?.length) {
      return cached.items;
    }

    throw error;
  }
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
