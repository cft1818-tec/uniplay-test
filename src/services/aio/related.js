
import { aioGet } from "./client.js";

/**
 * Total maximum API request attempts:
 * 1 original + 2 related.
 */
export const RELATED_MAX_REQUESTS = 3;

/**
 * Maximum raw results per API response.
 */
export const RELATED_PAGE_SIZE = 20;

/**
 * Fetch one Similar batch.
 *
 * aiom.similar does not support skip pagination.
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
 * Build a stable unique key.
 */
export function getRelatedItemKey(item, fallbackType) {
  if (!item || item.id === undefined || item.id === null) {
    return "";
  }

  const itemType = String(item.type || fallbackType || "")
    .trim()
    .toLowerCase();

  const itemId = String(item.id).trim();

  if (!itemType || !itemId) return "";

  return `${itemType}:${itemId}`;
}

/**
 * Get a usable candidate ID.
 */
export function getRelatedCandidateId(item) {
  if (!item || item.id === undefined || item.id === null) {
    return "";
  }

  return String(item.id).trim();
}

/**
 * Select two different random candidates.
 *
 * Candidates are selected ONLY from the original
 * Similar response, never from later batches.
 */
export function selectRandomRelatedCandidates(
  items,
  originalId,
  limit = 2
) {
  const original = String(originalId || "").trim();

  const uniqueCandidates = [];
  const seen = new Set();

  for (const item of items || []) {
    const candidateId = getRelatedCandidateId(item);

    if (
      !candidateId ||
      candidateId === original ||
      seen.has(candidateId)
    ) {
      continue;
    }

    seen.add(candidateId);
    uniqueCandidates.push(candidateId);
  }

  // Fisher-Yates shuffle.
  for (let i = uniqueCandidates.length - 1; i > 0; i--) {
    const randomIndex = Math.floor(Math.random() * (i + 1));

    [
      uniqueCandidates[i],
      uniqueCandidates[randomIndex]
    ] = [
      uniqueCandidates[randomIndex],
      uniqueCandidates[i]
    ];
  }

  return uniqueCandidates.slice(0, limit);
}
