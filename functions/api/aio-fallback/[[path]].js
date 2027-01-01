
function jsonError(message, status = 400) {
  return new Response(JSON.stringify({ error: message }), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8"
    }
  });
}

export async function onRequest(context) {
  const { request, env, params } = context;

  if (request.method !== "GET" && request.method !== "HEAD") {
    return jsonError("Only GET and HEAD are supported.", 405);
  }

  const base = env.AIO_FALLBACK_BASE_URL;

  if (!base) {
    return jsonError(
      "AIO_FALLBACK_BASE_URL is not configured.",
      500
    );
  }

  const rawPath = params.path;

  const path = Array.isArray(rawPath)
    ? rawPath.join("/")
    : (rawPath || "");

  if (!path || path.includes("..")) {
    return jsonError("Invalid AIO fallback path.");
  }

  let upstream;

  try {
    const incoming = new URL(request.url);

    const baseUrl = base.endsWith("/")
      ? base
      : `${base}/`;

    upstream = new URL(
      path + incoming.search,
      baseUrl
    );

    if (upstream.origin !== new URL(baseUrl).origin) {
      return jsonError("Invalid upstream path.", 400);
    }
  } catch {
    return jsonError(
      "Invalid AIO fallback URL configuration.",
      500
    );
  }

  try {
    const response = await fetch(upstream.toString(), {
      method: request.method,
      headers: {
        accept: "application/json"
      }
    });

    const headers = new Headers(response.headers);

    headers.delete("set-cookie");

    headers.set(
      "cache-control",
      "public, max-age=30, s-maxage=60"
    );

    headers.set(
      "x-uniplay-upstream",
      "aio-fallback"
    );

    return new Response(response.body, {
      status: response.status,
      headers
    });

  } catch {
    return jsonError(
      "AIO fallback upstream request failed.",
      502
    );
  }
}
