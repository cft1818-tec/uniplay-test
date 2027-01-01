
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

/*
 * Extract a YouTube video ID from:
 * - A plain 11-character YouTube ID
 * - youtube.com/watch?v=...
 * - youtu.be/...
 * - youtube.com/embed/...
 * - youtube.com/shorts/...
 */
function extractYouTubeId(value) {
  if (typeof value !== "string") {
    return "";
  }

  const input = value.trim();

  if (!input) {
    return "";
  }

  // Plain YouTube video ID.
  if (/^[a-zA-Z0-9_-]{11}$/.test(input)) {
    return input;
  }

  try {
    const url = new URL(
      input.startsWith("//")
        ? `https:${input}`
        : input
    );

    const host = url.hostname.replace(/^www\./, "");

    if (host === "youtu.be") {
      const id = url.pathname.split("/").filter(Boolean)[0];

      return /^[a-zA-Z0-9_-]{11}$/.test(id || "")
        ? id
        : "";
    }

    if (
      host === "youtube.com" ||
      host === "m.youtube.com" ||
      host === "music.youtube.com" ||
      host === "youtube-nocookie.com"
    ) {
      const queryId = url.searchParams.get("v");

      if (/^[a-zA-Z0-9_-]{11}$/.test(queryId || "")) {
        return queryId;
      }

      const parts = url.pathname.split("/").filter(Boolean);

      const markerIndex = parts.findIndex(part =>
        ["embed", "shorts", "live", "v"].includes(part)
      );

      if (markerIndex !== -1) {
        const id = parts[markerIndex + 1];

        return /^[a-zA-Z0-9_-]{11}$/.test(id || "")
          ? id
          : "";
      }
    }
  } catch {
    // Invalid URL or unsupported format.
  }

  return "";
}

/*
 * Normalize both AIO trailer arrays.
 * Only usable YouTube videos are returned.
 */
export function getTrailerItems(meta) {
  const sources = [
    ...(Array.isArray(meta?.trailers)
      ? meta.trailers
      : []),

    ...(Array.isArray(meta?.trailerStreams)
      ? meta.trailerStreams
      : [])
  ];

  const seen = new Set();
  const result = [];

  sources.forEach((trailer, index) => {
    if (!trailer || typeof trailer !== "object") {
      return;
    }

    const candidates = [
      trailer.ytId,
      trailer.source,
      trailer.url,
      trailer.link,
      trailer.uri,
      trailer.videoUrl,
      trailer.id
    ];

    let videoId = "";

    for (const candidate of candidates) {
      videoId = extractYouTubeId(candidate);

      if (videoId) break;
    }

    if (!videoId || seen.has(videoId)) {
      return;
    }

    seen.add(videoId);

    result.push({
      id: videoId,
      title:
        trailer.name ||
        trailer.title ||
        `Trailer ${index + 1}`,
      type: trailer.type || "Trailer",
      lang: trailer.lang || ""
    });
  });

  return result;
}

function hasUsableTrailers(meta) {
  return getTrailerItems(meta).length > 0;
}

/*
 * Support different AIO response shapes:
 * - { meta: {...} }
 * - { data: { meta: {...} } }
 * - { data: {...metadata fields...} }
 * - {...metadata fields...}
 */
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

  if (
    response.data?.meta &&
    typeof response.data.meta === "object"
  ) {
    return response.data.meta;
  }

  if (
    response.data &&
    typeof response.data === "object"
  ) {
    return response.data;
  }

  return response;
}

/*
 * Check only the assets that the Details page uses.
 * Trailer availability is based on usable YouTube entries,
 * not merely whether an array exists.
 */
function getMissingAssets(meta) {
  return {
    poster: isMissing(meta?.poster),
    background: isMissing(meta?.background),
    trailers: !hasUsableTrailers(meta)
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

  return [
    ...new Set(
      candidates.filter(Boolean)
    )
  ];
}

/*
 * Merge only missing assets.
 *
 * Existing Main AIO values are preserved.
 * Fallback trailer data is used only when Main has
 * no usable YouTube trailer.
 *
 * Returns the original object when nothing changes.
 */
export function mergeMissingAssets(mainMeta, fallbackMeta) {
  if (!mainMeta || typeof mainMeta !== "object") {
    return mainMeta;
  }

  if (!fallbackMeta || typeof fallbackMeta !== "object") {
    return mainMeta;
  }

  let changed = false;

  const merged = { ...mainMeta };

  if (
    isMissing(merged.poster) &&
    !isMissing(fallbackMeta.poster)
  ) {
    merged.poster = fallbackMeta.poster;
    changed = true;
  }

  if (
    isMissing(merged.background) &&
    !isMissing(fallbackMeta.background)
  ) {
    merged.background = fallbackMeta.background;
    changed = true;
  }

  const mainHasTrailers = hasUsableTrailers(mainMeta);
  const fallbackHasTrailers = hasUsableTrailers(fallbackMeta);

  if (!mainHasTrailers && fallbackHasTrailers) {
    const fallbackTrailers = Array.isArray(fallbackMeta.trailers)
      ? fallbackMeta.trailers
      : [];

    const fallbackStreams = Array.isArray(fallbackMeta.trailerStreams)
      ? fallbackMeta.trailerStreams
      : [];

    if (fallbackTrailers.length > 0) {
      merged.trailers = fallbackTrailers;
    }

    if (fallbackStreams.length > 0) {
      merged.trailerStreams = fallbackStreams;
    }

    changed = true;
  }

  return changed ? merged : mainMeta;
}

/*
 * Put enriched metadata back into the same response shape
 * that the Main AIO originally returned.
 */
function replaceMeta(response, enrichedMeta) {
  if (
    response?.meta &&
    typeof response.meta === "object"
  ) {
    return {
      ...response,
      meta: enrichedMeta
    };
  }

  if (
    response?.data?.meta &&
    typeof response.data.meta === "object"
  ) {
    return {
      ...response,
      data: {
        ...response.data,
        meta: enrichedMeta
      }
    };
  }

  if (
    response?.data &&
    typeof response.data === "object"
  ) {
    return {
      ...response,
      data: enrichedMeta
    };
  }

  return enrichedMeta;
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

  const initialMissing = getMissingAssets(mainMeta);

  if (!hasMissingAssets(initialMissing)) {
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

  if (enrichedMeta === mainMeta) {
    return mainResponse;
  }

  return replaceMeta(
    mainResponse,
    enrichedMeta
  );
}
