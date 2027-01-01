
import { getFallbackMeta } from "./fallback.js";

function isMissing(value) {
  if (value === undefined || value === null) {
    return true;
  }

  if (typeof value === "string") {
    return value.trim() === "";
  }

  if (Array.isArray(value)) {
    return value.length === 0;
  }

  return false;
}

function unwrapMeta(response) {
  if (!response || typeof response !== "object") {
    return null;
  }

  if (
    response.meta &&
    typeof response.meta === "object"
  ) {
    return response.meta;
  }

  return response;
}

function getMissingAssets(meta) {
  return {
    poster: isMissing(meta?.poster),
    background: isMissing(meta?.background),
    trailers: isMissing(meta?.trailers),
    trailerStreams: isMissing(meta?.trailerStreams)
  };
}

function hasMissingAssets(missing) {
  return Object.values(missing).some(Boolean);
}

function normalizeTmdbId(id) {
  const value = String(id).trim();

  if (!value) {
    return null;
  }

  return value.startsWith("tmdb:")
    ? value
    : `tmdb:${value}`;
}

function getFallbackIds(meta, originalId) {
  const candidates = [];

  if (meta?._tmdbId) {
    const tmdbId = normalizeTmdbId(meta._tmdbId);

    if (tmdbId) {
      candidates.push(tmdbId);
    }
  }

  if (meta?._imdbId) {
    candidates.push(String(meta._imdbId).trim());
  }

  if (originalId !== undefined && originalId !== null) {
    const value = String(originalId).trim();

    if (value) {
      candidates.push(value);
    }
  }

  return [...new Set(candidates)];
}

function mergeMissingAssets(mainMeta, fallbackMeta) {
  const merged = { ...mainMeta };

  if (
    isMissing(merged.poster) &&
    !isMissing(fallbackMeta?.poster)
  ) {
    merged.poster = fallbackMeta.poster;
  }

  if (
    isMissing(merged.background) &&
    !isMissing(fallbackMeta?.background)
  ) {
    merged.background = fallbackMeta.background;
  }

  if (
    isMissing(merged.trailers) &&
    !isMissing(fallbackMeta?.trailers)
  ) {
    merged.trailers = fallbackMeta.trailers;
  }

  if (
    isMissing(merged.trailerStreams) &&
    !isMissing(fallbackMeta?.trailerStreams)
  ) {
    merged.trailerStreams = fallbackMeta.trailerStreams;
  }

  return merged;
}

export async function enrichMetadata(
  mainResponse,
  type,
  originalId,
  signal
) {
  const mainMeta = unwrapMeta(mainResponse);

  if (!mainMeta) {
    return mainResponse;
  }

  const missing = getMissingAssets(mainMeta);

  if (!hasMissingAssets(missing)) {
    return mainResponse;
  }

  const fallbackIds = getFallbackIds(
    mainMeta,
    originalId
  );

  if (fallbackIds.length === 0) {
    return mainResponse;
  }

  let enrichedMeta = mainMeta;

  for (const fallbackId of fallbackIds) {
    if (signal?.aborted) {
      throw new DOMException(
        "The operation was aborted.",
        "AbortError"
      );
    }

    const currentMissing = getMissingAssets(enrichedMeta);

    if (!hasMissingAssets(currentMissing)) {
      break;
    }

    try {
      const fallbackResponse = await getFallbackMeta(
        type,
        fallbackId,
        { signal }
      );

      if (signal?.aborted) {
        throw new DOMException(
          "The operation was aborted.",
          "AbortError"
        );
      }

      const fallbackMeta = unwrapMeta(fallbackResponse);

      if (!fallbackMeta) {
        continue;
      }

      enrichedMeta = mergeMissingAssets(
        enrichedMeta,
        fallbackMeta
      );

    } catch (error) {
      if (error?.name === "AbortError") {
        throw error;
      }

      console.warn(
        `[UNIPLAY] Fallback metadata failed for ${fallbackId}:`,
        error?.message || error
      );
    }
  }

  // Preserve the original AIO response structure.
  if (
    mainResponse.meta &&
    typeof mainResponse.meta === "object"
  ) {
    return {
      ...mainResponse,
      meta: enrichedMeta
    };
  }

  return enrichedMeta;
}
