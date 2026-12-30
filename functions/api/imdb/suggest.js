export async function onRequest({ request }) {
  if (request.method !== "GET") {
    return new Response(JSON.stringify({ error: "Only GET is supported." }), {
      status: 405, headers: { "content-type": "application/json; charset=utf-8" }
    });
  }

  const incoming = new URL(request.url);
  const query = (incoming.searchParams.get("q") || "").trim().slice(0, 100);
  if (query.length < 2) {
    return Response.json({ d: [] }, { headers: { "cache-control": "no-store" } });
  }

  const encoded = encodeURIComponent(query.toLowerCase());
  const target = `https://v3.sg.media-imdb.com/suggestion/titles/x/${encoded}.json`;

  try {
    const upstream = await fetch(target, {
      headers: {
        "accept": "application/json",
        "user-agent": "Mozilla/5.0 UNIPLAY-TEST"
      }
    });
    const body = await upstream.text();
    return new Response(body, {
      status: upstream.status,
      headers: {
        "content-type": upstream.headers.get("content-type") || "application/json; charset=utf-8",
        "cache-control": "public, max-age=20, s-maxage=30",
        "x-uniplay-upstream": "imdb-suggestions"
      }
    });
  } catch {
    return Response.json({ error: "IMDb suggestion request failed.", d: [] }, { status: 502 });
  }
}
