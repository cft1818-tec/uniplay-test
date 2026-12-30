import { getMeta } from "./client.js";

export function fetchMetadata(type, id, signal) {
  return getMeta(type, id, { signal });
}
