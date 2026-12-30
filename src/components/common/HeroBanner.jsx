import { useEffect, useState } from "react";
import { ArrowRight, Play, Sparkles } from "lucide-react";
import { Link } from "react-router-dom";

export default function HeroBanner({ item }) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [item?.id]);

  const backdrop = !failed && item?.background;

  return (
    <section
      className="hero"
      style={
        backdrop
          ? {
              backgroundImage: `linear-gradient(90deg,rgba(7,8,11,.98) 0%,rgba(7,8,11,.72) 48%,rgba(7,8,11,.2) 100%),linear-gradient(0deg,#08090c 0%,transparent 50%),url("${backdrop}")`
            }
          : undefined
      }
    >
      {backdrop && (
        <img
          className="hero-preload"
          src={backdrop}
          alt=""
          onError={() => setFailed(true)}
        />
      )}

      <div className="hero-content">
        <div className="hero-kicker">
          <Sparkles size={14} />
          FEATURED FROM AIO
        </div>

        <h1>{item?.name || "Your metadata universe."}</h1>

        <p>
          {item?.description ||
            "Explore movies, series and anime through one unified metadata source."}
        </p>

        <div className="hero-meta">
          <span>{item?.releaseInfo || "UNIPLAY TEST"}</span>
          <span>{item?.type || "AIO META"}</span>
        </div>

        {item?.id && (
          <Link
            className="primary-button"
            to={`/details/${encodeURIComponent(item.type || "movie")}/${encodeURIComponent(item.id)}`}
          >
            <Play size={16} fill="currentColor" />
            Explore details
            <ArrowRight size={16} />
          </Link>
        )}
      </div>

      <div className="hero-index">
        01 <span>/ FEATURED</span>
      </div>
    </section>
  );
}
