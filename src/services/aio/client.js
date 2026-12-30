const API_ROOT = "/api/aio";

export async function aioGet(path, { signal } = {}) {
  const clean = String(path).replace(/^\/+/, "");
  const response = await fetch(`${API_ROOT}/${clean}`, {
    method: "GET",
    headers: { accept: "application/json" },
    signal
  });
  if (!response.ok) {
    const error = new Error(`AIO request failed (${response.status})`);
    error.status = response.status;
    throw error;
  }
  return response.json();
}

export function getManifest(options) {
  return aioGet("manifest.json", options);
}

export function getCatalog(type, catalogId, extras = {}, options = {}) {
  const pairs = Object.entries(extras).filter(([, value]) => value !== undefined && value !== null && value !== "");
  const extraPath = pairs.map(([key, value]) => `${key}=${encodeURIComponent(String(value))}`).join("&");
  const suffix = extraPath ? `/${extraPath}.json` : ".json";
  return aioGet(`catalog/${encodeURIComponent(type)}/${encodeURIComponent(catalogId)}${suffix}`, options);
}

export function getMeta(type, id, options) {
  return aioGet(`meta/${encodeURIComponent(type)}/${encodeURIComponent(id)}.json`, options);
}
