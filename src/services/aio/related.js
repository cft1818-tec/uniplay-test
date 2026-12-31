
import { aioGet } from "./client.js";

/**
 * Maximum number of Similar API requests per Details page.
 */
export const RELATED_MAX_REQUESTS = 5;

/**
 * Maximum raw results returned by each Similar request.
 */
export const RELATED_PAGE_SIZE = 20;

/**
 * Fetch one Similar batch directly from AIO.
 *
 * Important:
 * aiom.similar does not declare skip in its manifest.
 * Therefore, pagination is implemented using different
 * related content IDs, not skip.
 */
export async function getRelatedBatch(type, contentId, signal) {
  if (!["movie", "series"].includes(type)) {
    throw new Error("Unsupported Related Items type.");
  }

  const cleanId = String(contentId || "").trim();

  if (!cleanId) {
    throw new Error("Missing Similar content ID.");
  }

  const path =
    `catalog/${encodeURIComponent(type)}/aiom.similar/` +
    `similar=${encodeURIComponent(cleanId)}.json`;

  const result = await aioGet(path, { signal });

  if (result?.error) {
    throw new Error(String(result.error));
  }

  if (!Array.isArray(result?.metas)) {
    throw new Error("AIO returned an invalid Similar response.");
  }

  return result.metas.slice(0, RELATED_PAGE_SIZE);
}

/**
 * Build a stable unique key for a metadata item.
 */
export function getRelatedItemKey(item, fallbackType) {
  if (!item || item.id === undefined || item.id === null) {
    return "";
  }

  const itemType = String(item.type || fallbackType || "")
    .trim()
    .toLowerCase();

  return `${itemType}:${String(item.id).trim()}`;
}

/**
 * Get a usable content ID from a Similar result.
 */
export function getRelatedCandidateId(item) {
  if (!item || item.id === undefined || item.id === null) {
    return "";
  }

  const id = String(item.id).trim();

  return id || "";
}
