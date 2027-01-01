
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";

import {
  ArrowLeft,
  CalendarDays,
  Clapperboard,
  Film,
  Globe2,
  Play,
  Star,
  Youtube,
  X
} from "lucide-react";

import {
  fetchMainMetadata,
  enrichMetadata
} from "../services/aio/metadata.js";

import {
  getTrailerItems,
  mergeMissingAssets
} from "../services/aio/enrichment.js";

import PosterImage from "../components/common/PosterImage.jsx";
import RelatedItems from "../components/common/RelatedItems.jsx";

/*
 * Preload and decode images.
 */
function preloadImage(url) {
  if (!url) {
    return Promise.resolve(false);
  }

  return new Promise(resolve => {
    const image = new Image();

    let completed = false;

    const finish = async success => {
      if (completed) return;

      completed = true;

      if (
        success &&
        typeof image.decode === "function"
      ) {
        try {
          await image.decode();
        } catch {
          // Image decoding failure is non-fatal.
        }
      }

      resolve(success);
    };

    image.onload = () => finish(true);
    image.onerror = () => finish(false);

    image.decoding = "async";
    image.src = url;

    if (image.complete) {
      finish(image.naturalWidth > 0);
    }
  });
}

/*
 * Extract metadata from supported AIO response shapes.
 */
function getMetadata(response) {
  if (!response || typeof response !== "object") {
    return null;
  }

  if (
    response.meta &&
    typeof response.meta === "object"
  ) {
    return response.meta;
  }

  if (
    response.data?.meta &&
    typeof response.data.meta === "object"
  ) {
    return response.data.meta;
  }

  if (
    response.data &&
    typeof response.data === "object"
  ) {
    return response.data;
  }

  // Also support a raw metadata object.
  return response;
}

export default function Details() {
  const { type, id } = useParams();

  const [meta, setMeta] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [backgroundReady, setBackgroundReady] = useState(false);
  const [posterReady, setPosterReady] = useState(false);

  const [trailerLoading, setTrailerLoading] = useState(false);
  const [selectedTrailer, setSelectedTrailer] = useState(null);

  // =========================================
  // FETCH MAIN METADATA FIRST
  // =========================================

  useEffect(() => {
    const controller = new AbortController();

    let active = true;

    setLoading(true);
    setMeta(null);
    setError("");

    setSelectedTrailer(null);
    setTrailerLoading(false);

    setBackgroundReady(false);
    setPosterReady(false);

    async function loadMetadata() {
      try {
        // Step 1: Fetch Main AIO only.
        const mainResponse = await fetchMainMetadata(
          type,
          id,
          controller.signal
        );

        if (!active || controller.signal.aborted) {
          return;
        }

        const mainMeta = getMetadata(mainResponse);

        if (!mainMeta) {
          throw new Error(
            "AIO did not return a valid metadata object."
          );
        }

        // Step 2: Display Main metadata immediately.
        setMeta(mainMeta);
        setLoading(false);

        // Show trailer loading only when Main has
        // no usable YouTube trailers.
        const mainTrailers = getTrailerItems(mainMeta);

        if (mainTrailers.length === 0) {
          setTrailerLoading(true);
        }

        // Step 3: Enrich missing assets in background.
        try {
          const enrichedResponse = await enrichMetadata(
            mainResponse,
            type,
            id,
            controller.signal
          );

          if (!active || controller.signal.aborted) {
            return;
          }

          const enrichedMeta = getMetadata(enrichedResponse);

          if (enrichedMeta) {
            // Merge only missing assets.
            // Preserve the currently displayed Main metadata.
            setMeta(currentMeta => {
              if (!currentMeta) {
                return enrichedMeta;
              }

              return mergeMissingAssets(
                currentMeta,
                enrichedMeta
              );
            });
          }
        } catch (fallbackError) {
          if (
            fallbackError?.name !== "AbortError" &&
            !controller.signal.aborted
          ) {
            console.warn(
              "[UNIPLAY] Background enrichment failed:",
              fallbackError?.message || fallbackError
            );
          }
        } finally {
          if (active && !controller.signal.aborted) {
            setTrailerLoading(false);
          }
        }
      } catch (requestError) {
        if (
          requestError?.name !== "AbortError" &&
          !controller.signal.aborted &&
          active
        ) {
          console.error(
            "[UNIPLAY] Main metadata request failed:",
            requestError
          );

          setError(
            requestError.message ||
            "Metadata request failed."
          );

          setLoading(false);
          setTrailerLoading(false);
        }
      }
    }

    loadMetadata();

    return () => {
      active = false;
      controller.abort();
    };
  }, [type, id]);

  // =========================================
  // IMAGE URLS
  // =========================================

  const backgroundUrl = meta?.background;
  const posterUrl = meta?.poster;

  // =========================================
  // PRELOAD BACKDROP AND POSTER
  // Only rerun when an image URL changes.
  // =========================================

  useEffect(() => {
    if (!meta) return;

    let cancelled = false;

    setBackgroundReady(false);
    setPosterReady(false);

    async function prepareImages() {
      const [
        backgroundLoaded,
        posterLoaded
      ] = await Promise.all([
        backgroundUrl
          ? preloadImage(backgroundUrl)
          : Promise.resolve(true),

        posterUrl
          ? preloadImage(posterUrl)
          : Promise.resolve(true)
      ]);

      if (cancelled) return;

      setBackgroundReady(backgroundLoaded);
      setPosterReady(posterLoaded);
    }

    prepareImages();

    return () => {
      cancelled = true;
    };
  }, [backgroundUrl, posterUrl]);

  // =========================================
  // TRAILER MODAL: ESCAPE + BODY SCROLL LOCK
  // =========================================

  useEffect(() => {
    if (!selectedTrailer) return;

    const previousOverflow = document.body.style.overflow;

    document.body.style.overflow = "hidden";

    function handleKeyDown(event) {
      if (event.key === "Escape") {
        setSelectedTrailer(null);
      }
    }

    window.addEventListener(
      "keydown",
      handleKeyDown
    );

    return () => {
      document.body.style.overflow = previousOverflow;

      window.removeEventListener(
        "keydown",
        handleKeyDown
      );
    };
  }, [selectedTrailer]);

  // =========================================
  // LOADING STATE
  // =========================================

  if (loading) {
    return (
      <div className="detail-loading">
        <div className="loading-pulse" />
        Loading metadata…
      </div>
    );
  }

  // =========================================
  // ERROR STATE
  // =========================================

  if (error || !meta) {
    return (
      <div className="empty-state">
        <Film size={30} />

        <h2>Metadata unavailable</h2>

        <p>
          {error ||
            "AIO did not return a metadata object."}
        </p>

        <Link
          to="/"
          className="quiet-link"
        >
          <ArrowLeft size={15} />
          Back to discover
        </Link>
      </div>
    );
  }

  // =========================================
  // METADATA PROCESSING
  // =========================================

  const genres = Array.isArray(meta.genres)
    ? meta.genres
    : [];

  const videos = Array.isArray(meta.videos)
    ? meta.videos
    : [];

  const trailers = getTrailerItems(meta);

  const seasons = [
    ...new Set(
      videos
        .map(video => video.season)
        .filter(
          value =>
            value !== undefined &&
            value !== null
        )
    )
  ].sort((a, b) => a - b);

  const ids = Object.entries(meta).filter(
    ([key, value]) =>
      /imdb|tmdb|tvdb|mal|kitsu|anilist|anidb/i.test(key) &&
      (
        typeof value === "string" ||
        typeof value === "number"
      )
  );

  return (
    <div className="details-page">

      {/* =====================================
          CINEMATIC BACKDROP
      ====================================== */}

      <div
        className={`detail-backdrop ${
          backgroundReady ? "is-ready" : ""
        }`}
        aria-hidden="true"
      >
        {meta.background && (
          <img
            className="detail-backdrop-image"
            src={meta.background}
            alt=""
            decoding="async"
            fetchPriority="high"
          />
        )}
      </div>

      {/* =====================================
          DETAILS CONTENT
      ====================================== */}

      <div className="detail-content">

        <Link
          to="/"
          className="back-link"
        >
          <ArrowLeft size={16} />
          Back to discover
        </Link>

        {/* =================================
            MAIN DETAILS
        ================================== */}

        <div className="detail-main">

          <div
            className={`detail-poster-frame ${
              posterReady ? "is-ready" : ""
            }`}
          >
            <div className="detail-poster-placeholder" />

            <PosterImage
              className="detail-poster"
              src={meta.poster}
              alt={meta.name || "Poster"}
            />
          </div>

          <div className="detail-copy">

            <span className="eyebrow">
              {(meta.type || type || "CONTENT").toUpperCase()}
              {" · "}
              AIO METADATA
            </span>

            <h1>
              {meta.name || "Untitled"}
            </h1>

            <div className="detail-meta-line">

              {meta.releaseInfo && (
                <span>
                  <CalendarDays size={14} />
                  {meta.releaseInfo}
                </span>
              )}

              {meta.runtime && (
                <span>
                  <Clapperboard size={14} />
                  {meta.runtime}
                </span>
              )}

              {meta.imdbRating && (
                <span>
                  <Star size={14} />
                  {meta.imdbRating}
                </span>
              )}

            </div>

            {genres.length > 0 && (
              <div className="genre-list">
                {genres.map((genre, index) => (
                  <span key={`${genre}-${index}`}>
                    {genre}
                  </span>
                ))}
              </div>
            )}

            <p className="detail-description">
              {meta.description ||
                "No description supplied by AIO."}
            </p>

            <div className="detail-tags">

              <span>
                <Globe2 size={14} />
                Metadata provider: AIO
              </span>

              <span>
                <Film size={14} />
                {videos.length
                  ? `${videos.length} video entries`
                  : "Metadata record"}
              </span>

            </div>

          </div>
        </div>

        {/* =================================
            TRAILER GALLERY
        ================================== */}

        <section className="metadata-panel trailer-section">

          <div className="section-heading">
            <h2>
              <Youtube size={19} />
              Official trailers
            </h2>

            <span>
              {trailerLoading
                ? "Searching..."
                : `${trailers.length} videos`}
            </span>
          </div>

          {trailerLoading && trailers.length === 0 && (
            <div
              className="trailer-grid trailer-loading-strip"
              aria-label="Loading trailers"
            >
              {Array.from({ length: 3 }, (_, index) => (
                <div
                  className="trailer-skeleton"
                  key={index}
                >
                  <div className="trailer-skeleton-image" />

                  <div className="trailer-skeleton-lines">
                    <span />
                    <span />
                  </div>
                </div>
              ))}
            </div>
          )}

          {!trailerLoading && trailers.length === 0 && (
            <p className="trailer-empty">
              NO TRAILER AVAILABLE FOR NOW
            </p>
          )}

          {trailers.length > 0 && (
            <div className="trailer-grid">

              {trailers.map(trailer => (
                <button
                  type="button"
                  className={`trailer-card ${
                    selectedTrailer?.id === trailer.id
                      ? "is-selected"
                      : ""
                  }`}
                  key={trailer.id}
                  onClick={() => setSelectedTrailer(trailer)}
                  aria-label={`Play ${trailer.title}`}
                >

                  <div className="trailer-thumbnail">

                    <img
                      src={`https://i.ytimg.com/vi/${encodeURIComponent(
                        trailer.id
                      )}/hqdefault.jpg`}
                      alt=""
                      loading="lazy"
                      decoding="async"
                    />

                    <span className="trailer-play-icon">
                      <Play size={23} fill="currentColor" />
                    </span>

                  </div>

                  <div className="trailer-card-info">

                    <b>{trailer.title}</b>

                    <small>
                      {trailer.type}
                      {trailer.lang
                        ? ` · ${trailer.lang.toUpperCase()}`
                        : ""}
                    </small>

                  </div>

                </button>
              ))}

            </div>
          )}

        </section>

        {/* =================================
            PROVIDER IDENTIFIERS
        ================================== */}

        {ids.length > 0 && (
          <section className="metadata-panel metadata-panel-identifiers">

            <div className="section-heading">
              <h2>Provider identifiers</h2>
              <span>Supplied by AIO</span>
            </div>

            <div className="id-grid">

              {ids.map(([key, value]) => (
                <div
                  className="id-cell"
                  key={key}
                >
                  <small>{key}</small>
                  <b>{String(value)}</b>
                </div>
              ))}

            </div>

          </section>
        )}

        {/* =================================
            SERIES INFORMATION
        ================================== */}

        {videos.length > 0 && (
          <section className="metadata-panel metadata-panel-series">

            <div className="section-heading">
              <h2>Series information</h2>

              <span>
                {seasons.length} seasons · {videos.length} entries
              </span>
            </div>

            <div className="season-chips">

              {seasons.map(season => (
                <span key={season}>
                  {season === 0
                    ? "Specials"
                    : `Season ${season}`}
                  {" · "}
                  {videos.filter(
                    video => video.season === season
                  ).length}
                </span>
              ))}

            </div>

            <div className="episode-preview">

              {videos.slice(0, 12).map((video, index) => (
                <div
                  className="episode-row"
                  key={
                    video.id ||
                    `${video.season}-${video.episode}-${index}`
                  }
                >

                  <div>
                    <b>
                      {video.title ||
                        `Episode ${video.episode ?? index + 1}`}
                    </b>

                    <small>
                      Season {video.season ?? "—"}
                      {" · "}
                      Episode {video.episode ?? "—"}
                    </small>
                  </div>

                  <span>
                    {video.released
                      ? String(video.released).slice(0, 10)
                      : ""}
                  </span>

                </div>
              ))}

            </div>

            {videos.length > 12 && (
              <p className="muted-note">
                Showing first 12 of {videos.length} entries.
                Full episode data remains in the AIO response.
              </p>
            )}

          </section>
        )}

        {/* =================================
            RELATED ITEMS
        ================================== */}

        <RelatedItems
          type={type}
          id={id}
          meta={meta}
        />

        {/* =================================
            RAW METADATA
        ================================== */}

        <details className="raw-details">
          <summary>
            View raw AIO metadata JSON
          </summary>

          <pre>
            {JSON.stringify(meta, null, 2)}
          </pre>
        </details>

      </div>

      {/* =====================================
          TRAILER MODAL PLAYER
      ====================================== */}

      {selectedTrailer && (
        <div
          className="trailer-modal-backdrop"
          onClick={() => setSelectedTrailer(null)}
          role="presentation"
        >
          <div
            className="trailer-modal"
            role="dialog"
            aria-modal="true"
            aria-label={selectedTrailer.title}
            onClick={event => event.stopPropagation()}
          >

            <div className="trailer-modal-header">

              <div>
                <b>{selectedTrailer.title}</b>

                <small>
                  {selectedTrailer.type}
                  {selectedTrailer.lang
                    ? ` · ${selectedTrailer.lang.toUpperCase()}`
                    : ""}
                </small>
              </div>

              <button
                type="button"
                className="trailer-modal-close"
                onClick={() => setSelectedTrailer(null)}
                aria-label="Close trailer player"
              >
                <X size={21} />
              </button>

            </div>

            <div className="trailer-modal-frame">
              <iframe
                key={selectedTrailer.id}
                src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(
                  selectedTrailer.id
                )}?autoplay=1&rel=0`}
                title={selectedTrailer.title}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                referrerPolicy="strict-origin-when-cross-origin"
                allowFullScreen
              />
            </div>

          </div>
        </div>
      )}

    </div>
  );
}
