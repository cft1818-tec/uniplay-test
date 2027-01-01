
import { getMeta } from "./client.js";
import { enrichMetadata } from "./enrichment.js";

export async function fetchMetadata(type, id, signal) {
  // Main AIO remains the primary metadata source.
  const mainMeta = await getMeta(
    type,
    id,
    { signal }
  );

  // Return immediately if Main AIO has no valid metadata.
  if (!mainMeta || typeof mainMeta !== "object") {
    return mainMeta;
  }

  // Fill only missing assets using Fallback AIO.
  return enrichMetadata(
    mainMeta,
    type,
    id,
    signal
  );
}
