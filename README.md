UNIPLAY TEST

A lightweight React + Vite metadata testing web app for Cloudflare Pages.

API responsibilities

- AIO is the only metadata/catalog provider.
- IMDb Suggestion API is used only for instant title suggestions while typing.
- Selecting a suggestion sends the selected title to AIO's own search catalogs.
- AIO requests are proxied through same-origin Cloudflare Pages Functions to avoid browser CORS issues.

Local development

npm install
npm run dev

The Vite dev server does not execute Cloudflare Pages Functions. For local testing of "/api/*", use Cloudflare's local Pages runtime:

npm run build
npx wrangler pages dev dist

Deploy to Cloudflare Pages

- Build command: "npm run build"
- Build output directory: "dist"
- Framework preset: Vite
- The "functions/" directory is automatically detected by Cloudflare Pages.

The AIO base URL is currently set in "wrangler.toml" under "[vars]". If you change your AIO addon configuration URL, update "AIO_BASE_URL" there and redeploy.

Important AIO behavior

The app reads the AIO manifest and uses its declared catalog IDs, content types and "pageSize". Catalog pagination uses AIO's "skip" extra parameter, not a fabricated page number. Search uses the manifest's "search.movie", "search.series", "search.anime_movie" and "search.anime_series" catalogs.

Some catalogs have required extras such as "genre". The app uses the manifest's declared default when available and does not invent options.

Notes

- The browser calls "/api/aio/..." and "/api/imdb/suggest?...", never the external APIs directly.
- Poster images load lazily.
- The app intentionally does not include playback, accounts, database storage or complex state management.
