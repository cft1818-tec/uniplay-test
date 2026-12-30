import { Link } from "react-router-dom";
import PosterImage from "./PosterImage.jsx";

export default function ContentCard({ item }) {
if (!item) return null;
const type = item.type || "movie";
const id = item.id;
return (
<Link className="content-card" to={"/details/${encodeURIComponent(type)}/${encodeURIComponent(id)}"}>
<PosterImage src={item.poster} alt={item.name || item.title || "Poster"} />
<div className="card-info">
<b title={item.name || item.title}>{item.name || item.title || "Untitled"}</b>
<span>{item.releaseInfo || item.year || type}</span>
</div>
</Link>
);
}
