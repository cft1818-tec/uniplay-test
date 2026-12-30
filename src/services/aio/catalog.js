const API_ROOT = "/api/aio";

export async function aioGet(path, { signal } = {}) {
  const clean = String(path).replace(/^\/+/, "");

  const response = await fetch(`${API_ROOT}/${clean}`, {
    method: "GET",
    headers: {
      accept: "application/json"
    },
    signal
  });

  if (!response.ok) {
    let message = `AIO request failed (${response.status})`;

    try {
      const body = await response.json();

      if (body?.error) {
        message = String(body.error);
      } else if (body?.message) {
        message = String(body.message);
      }
    } catch {
      // Keep the HTTP error message when response is not JSON.
    }

    const error = new Error(message);
    error.status = response.status;

    throw error;
  }

  return response.json();
}

export function getManifest(options) {
  return aioGet("manifest.json", options);
}

export function getCatalog(type, catalogId, extras = {}, options = {}) {
  const pairs = Object.entries(extras).filter(
    ([, value]) =>
      value !== undefined &&
      value !== null &&
      value !== ""
  );

  const extraPath = pairs
    .map(([key, value]) => {
      return `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`;
    })
    .join("&");

  const suffix = extraPath
    ? `/${extraPath}.json`
    : ".json";

  const path = [
    "catalog",
    encodeURIComponent(type),
    encodeURIComponent(catalogId)
  ].join("/");

  return aioGet(`${path}${suffix}`, options);
}

export function getMeta(type, id, options) {
  return aioGet(
    `meta/${encodeURIComponent(type)}/${encodeURIComponent(id)}.json`,
    options
  );
}
