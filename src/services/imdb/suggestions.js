
const API_URL = "/api/imdb/suggest";
const REQUEST_TIMEOUT = 5000;
const MAX_QUERY_LENGTH = 100;
const MAX_RESULTS = 8;

export async function fetchImdbSuggestions(query, signal) {
  const cleanQuery = String(query || "")
    .trim()
    .slice(0, MAX_QUERY_LENGTH);

  if (cleanQuery.length < 2) {
    return { d: [] };
  }

  if (signal?.aborted) {
    throw new DOMException("Request aborted", "AbortError");
  }

  const controller = new AbortController();

  let timedOut = false;

  const abortRequest = () => controller.abort();

  signal?.addEventListener("abort", abortRequest, { once: true });

  const timeout = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, REQUEST_TIMEOUT);

  try {
    const response = await fetch(
      `${API_URL}?q=${encodeURIComponent(cleanQuery)}`,
      {
        method: "GET",
        headers: {
          Accept: "application/json"
        },
        signal: controller.signal
      }
    );

    if (!response.ok) {
      throw new Error(
        `IMDb suggestions failed (${response.status})`
      );
    }

    const data = await response.json();

    if (!data || !Array.isArray(data.d)) {
      throw new Error("Invalid IMDb suggestions response.");
    }

    return {
      ...data,
      d: data.d
        .filter(
          (item) =>
            item &&
            typeof item.id === "string" &&
            typeof (item.l || item.q) === "string"
        )
        .slice(0, MAX_RESULTS)
    };
  } catch (error) {
    if (signal?.aborted) {
      throw error;
    }

    if (timedOut) {
      throw new Error("IMDb suggestions request timed out.");
    }

    throw error;
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener("abort", abortRequest);
  }
}
