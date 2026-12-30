import { Link } from "react-router-dom";
import PosterImage from "./PosterImage.jsx";

export default function ContentCard({ item }) {
  if (!item) return null;

  const type = item.type || "movie";
  const id = item.id;

  if (id === undefined || id === null || id === "") {
    console.warn("[UNIPLAY] Content item has no ID:", item);
    return null;
  }

  const detailsUrl = `/details/${encodeURIComponent(type)}/${encodeURIComponent(String(id))}`;

  return (
    <Link className="content-card" to={detailsUrl}>
      <PosterImage
        src={item.poster}
        alt={item.name || item.title || "Poster"}
      />

      <div className="card-info">
        <b title={item.name || item.title}>
          {item.name || item.title || "Untitled"}
        </b>

        <span>
          {item.releaseInfo || item.year || type}
        </span>
      </div>
    </Link>
  );
}
