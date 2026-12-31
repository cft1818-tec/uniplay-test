
import { fetchMetadata } from "./metadata.js";

const PROVIDER_ORDER = [
  "imdb",
  "tmdb",
  "tvdb",
  "anilist",
  "mal",
  "kitsu"
];

const META_TYPES = ["movie", "series"];

function cleanId(value) {
  if (value === undefined || value === null) {
    return "";
  }

  return String(value).trim();
}

function getCandidates(provider, value) {
  const id = cleanId(value);

  if (!id) return [];

  switch (provider) {
    case "imdb":
      return [
        { id, types: META_TYPES }
      ];

    case "tmdb":
      return [
        {
          id: `tmdb:movie:${id}`,
          types: ["movie"]
        },
        {
          id: `tmdb:tv:${id}`,
          types: ["series"]
        },
        {
          id,
          types: META_TYPES
        }
      ];

    case "tvdb":
      return [
        {
          id: `tvdb:${id}`,
          types: META_TYPES
        },
        {
          id,
          types: META_TYPES
        }
      ];

    case "anilist":
      return [
        {
          id: `anilist:${id}`,
          types: ["series"]
        },
        {
          id,
          types: META_TYPES
        }
      ];

    case "mal":
      return [
        {
          id: `mal:${id}`,
          types: ["series"]
        },
        {
          id,
          types: META_TYPES
        }
      ];

    case "kitsu":
      return [
        {
          id: `kitsu:${id}`,
          types: ["series"]
        },
        {
          id,
          types: META_TYPES
        }
      ];

    default:
      return [];
  }
}

function normalizeMeta(response, requestedType, requestedId) {
  const meta = response?.meta;

  if (!meta || typeof meta !== "object") {
    return null;
  }

  const id = meta.id || requestedId;

  const name =
    meta.name ||
    meta.title ||
    "";

  if (!id || !name) {
    return null;
  }

  const responseType = String(
    meta.type || requestedType
  ).toLowerCase();

  const type =
    responseType === "tv" ||
    responseType === "series"
      ? "series"
      : responseType === "movie"
        ? "movie"
        : responseType;

  return {
    ...meta,
    id: String(id),
    type,
    name,
    title: meta.title || name,
    poster: meta.poster || "",
    releaseInfo: meta.releaseInfo || meta.year || ""
  };
}

async function tryCandidate(candidate, signal) {
  for (const type of candidate.types) {
    if (signal?.aborted) {
      throw new DOMException(
        "Request aborted",
        "AbortError"
      );
    }

    try {
      const response = await fetchMetadata(
        type,
        candidate.id,
        signal
      );

      const item = normalizeMeta(
        response,
        type,
        candidate.id
      );

      if (item) {
        return item;
      }
    } catch (error) {
      if (error.name === "AbortError") {
        throw error;
      }

      // Try the next supported type or ID.
    }
  }

  return null;
}

export async function fetchFeaturedItem(
  configuredItem,
  signal
) {
  if (!configuredItem || typeof configuredItem !== "object") {
    return null;
  }

  for (const provider of PROVIDER_ORDER) {
    const value = cleanId(configuredItem[provider]);

    if (!value) continue;

    const candidates = getCandidates(
      provider,
      value
    );

    for (const candidate of candidates) {
      if (signal?.aborted) {
        throw new DOMException(
          "Request aborted",
          "AbortError"
        );
      }

      const item = await tryCandidate(
        candidate,
        signal
      );

      if (item) {
        return item;
      }
    }
  }

  return null;
}

export async function fetchFeaturedItems(
  configuredItems,
  signal
) {
  const items = Array.isArray(configuredItems)
    ? configuredItems.slice(0, 6)
    : [];

  const results = await Promise.all(
    items.map(async (configuredItem, index) => {
      try {
        const item = await fetchFeaturedItem(
          configuredItem,
          signal
        );

        return {
          index,
          item,
          error: null
        };
      } catch (error) {
        if (error.name === "AbortError") {
          throw error;
        }

        return {
          index,
          item: null,
          error: error.message || "Metadata request failed"
        };
      }
    })
  );

  return results;
}
