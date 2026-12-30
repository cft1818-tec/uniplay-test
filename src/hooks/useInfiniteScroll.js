import { useEffect } from "react";

export default function useInfiniteScroll(ref, onReachEnd, enabled = true) {
useEffect(() => {
const node = ref.current;
if (!node || !enabled) return;
const observer = new IntersectionObserver(entries => {
if (entries.some(entry => entry.isIntersecting)) onReachEnd();
}, { rootMargin: "500px 0px" });
observer.observe(node);
return () => observer.disconnect();
}, [ref, onReachEnd, enabled]);
}
