
const API_ROOT = "/api/aio-fallback";

export async function fallbackGet(path, { signal } = {}) {
  const clean = String(path).replace(/^\/+/, "");

  if (!clean || clean.includes("..")) {
    throw new Error("Invalid AIO fallback request path.");
  }

  const response = await fetch(`${API_ROOT}/${clean}`, {
    method: "GET",
    headers: {
      accept: "application/json"
    },
    signal
  });

  if (!response.ok) {
    const error = new Error(
      `AIO fallback request failed (${response.status})`
    );

    error.status = response.status;
    throw error;
  }

  return response.json();
}

export function getFallbackMeta(type, id, options) {
  return fallbackGet(
    `meta/${encodeURIComponent(type)}/${encodeURIComponent(id)}.json`,
    options
  );
}
