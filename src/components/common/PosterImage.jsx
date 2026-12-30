export default function PosterImage({ src, alt = "", className = "" }) {
return (
<div className={"poster-frame ${className}"}>
<img
src={src || "/images/default-poster.svg"}
alt={alt}
loading="lazy"
decoding="async"
onError={event => { event.currentTarget.src = "/images/default-poster.svg"; }}
/>
</div>
);
}
