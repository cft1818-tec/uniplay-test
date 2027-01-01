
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

function getFallbackIds(meta, originalId) {
  const candidates = [];

  if (meta?._tmdbId) {
    candidates.push(`tmdb:${meta._tmdbId}`);
  }

  if (meta?._imdbId) {
    candidates.push(String(meta._imdbId));
  }

  if (originalId) {
    candidates.push(String(originalId));
  }

  return [...new Set(candidates)];
}

function mergeMissingAssets(mainMeta, fallbackMeta) {
  const merged = { ...mainMeta };

  if (isMissing(merged.poster) && !isMissing(fallbackMeta?.poster)) {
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
  mainMeta,
  type,
  originalId,
  signal
) {
  if (!mainMeta || typeof mainMeta !== "object") {
    return mainMeta;
  }

  const missing = getMissingAssets(mainMeta);

  if (!hasMissingAssets(missing)) {
    return mainMeta;
  }

  const fallbackIds = getFallbackIds(
    mainMeta,
    originalId
  );

  if (fallbackIds.length === 0) {
    return mainMeta;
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
      const fallbackMeta = await getFallbackMeta(
        type,
        fallbackId,
        { signal }
      );

      if (!fallbackMeta || typeof fallbackMeta !== "object") {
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
        error.message
      );
    }
  }

  return enrichedMeta;
}
