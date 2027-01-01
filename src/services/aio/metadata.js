
import { getMeta } from "./client.js";
import { enrichMetadata } from "./enrichment.js";

// Fetch only Main AIO metadata.
// This allows the Details page to render without waiting for fallback.
export async function fetchMainMetadata(type, id, signal) {
  return getMeta(
    type,
    id,
    { signal }
  );
}

// Keep the original function available for backward compatibility.
export async function fetchMetadata(type, id, signal) {
  const mainMeta = await fetchMainMetadata(
    type,
    id,
    signal
  );

  if (!mainMeta || typeof mainMeta !== "object") {
    return mainMeta;
  }

  return enrichMetadata(
    mainMeta,
    type,
    id,
    signal
  );
}

// Export enrichment separately for background use.
export { enrichMetadata };
