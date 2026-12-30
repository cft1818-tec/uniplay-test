import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  ArrowLeft,
  CalendarDays,
  Clapperboard,
  Film,
  Globe2,
  Star
} from "lucide-react";

import { fetchMetadata } from "../services/aio/metadata.js";
import PosterImage from "../components/common/PosterImage.jsx";

export default function Details() {
  const { type, id } = useParams();

  const [meta, setMeta] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();

    setLoading(true);
    setMeta(null);
    setError("");

    fetchMetadata(type, id, controller.signal)
      .then(result => {
        console.log("[UNIPLAY] AIO response:", result);

        const metadata =
          result?.meta ??
          result?.data?.meta ??
          null;

        if (!metadata) {
          console.error(
            "[UNIPLAY] Invalid AIO response structure:",
            result
          );
        }

        setMeta(metadata);
      })
      .catch(err => {
        if (err.name !== "AbortError") {
          console.error("[UNIPLAY] Metadata request failed:", err);
          setError(err.message);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [type, id]);

  if (loading) {
    return (
      <div className="detail-loading">
        <div className="loading-pulse" />
        Loading metadata…
      </div>
    );
  }

  if (error || !meta) {
    return (
      <div className="empty-state">
        <Film size={30} />
        <h2>Metadata unavailable</h2>
        <p>{error || "AIO did not return a metadata object."}</p>
        <Link to="/" className="quiet-link">
          <ArrowLeft size={15} />
          Back to discover
        </Link>
      </div>
    );
  }

  const genres = Array.isArray(meta.genres) ? meta.genres : [];
  const videos = Array.isArray(meta.videos) ? meta.videos : [];

  const seasons = [
    ...new Set(
      videos
        .map(video => video.season)
        .filter(value => value !== undefined && value !== null)
    )
  ].sort((a, b) => a - b);

  const ids = Object.entries(meta).filter(
    ([key, value]) =>
      /imdb|tmdb|tvdb|mal|kitsu|anilist|anidb/i.test(key) &&
      (typeof value === "string" || typeof value === "number")
  );

  return (
    <div className="details-page">

      <div
        className="detail-backdrop"
        style={
          meta.background
            ? {
                backgroundImage: `linear-gradient(90deg,#08090c 0%,rgba(8,9,12,.82) 50%,rgba(8,9,12,.35) 100%),linear-gradient(0deg,#08090c 0%,transparent 70%),url("${meta.background}")`
              }
            : undefined
        }
      />

      <div className="detail-content">

        <Link to="/" className="back-link">
          <ArrowLeft size={16} />
          Back to discover
        </Link>

        <div className="detail-main">

          <PosterImage
            className="detail-poster"
            src={meta.poster}
            alt={meta.name || "Poster"}
          />

          <div className="detail-copy">

            <span className="eyebrow">
              {(meta.type || type || "CONTENT").toUpperCase()} · AIO METADATA
            </span>

            <h1>{meta.name || "Untitled"}</h1>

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
                  <span key={`${genre}-${index}`}>{genre}</span>
                ))}
              </div>
            )}

            <p className="detail-description">
              {meta.description || "No description supplied by AIO."}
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

        {ids.length > 0 && (
          <section className="metadata-panel">

            <div className="section-heading">
              <h2>Provider identifiers</h2>
              <span>Supplied by AIO</span>
            </div>

            <div className="id-grid">
              {ids.map(([key, value]) => (
                <div className="id-cell" key={key}>
                  <small>{key}</small>
                  <b>{String(value)}</b>
                </div>
              ))}
            </div>

          </section>
        )}

        {videos.length > 0 && (
          <section className="metadata-panel">

            <div className="section-heading">
              <h2>Series information</h2>
              <span>
                {seasons.length} seasons · {videos.length} entries
              </span>
            </div>

            <div className="season-chips">
              {seasons.map(season => (
                <span key={season}>
                  {season === 0 ? "Specials" : `Season ${season}`}
                  {" · "}
                  {videos.filter(v => v.season === season).length}
                </span>
              ))}
            </div>

            <div className="episode-preview">
              {videos.slice(0, 12).map((video, index) => (
                <div
                  className="episode-row"
                  key={video.id || `${video.season}-${video.episode}-${index}`}
                >
                  <div>
                    <b>
                      {video.title || `Episode ${video.episode ?? index + 1}`}
                    </b>

                    <small>
                      Season {video.season ?? "—"} · Episode {video.episode ?? "—"}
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

        <details className="raw-details">
          <summary>View raw AIO metadata JSON</summary>
          <pre>{JSON.stringify(meta, null, 2)}</pre>
        </details>

      </div>
    </div>
  );
}
