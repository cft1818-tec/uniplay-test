import { useEffect } from "react";

export default function useInfiniteScroll(ref, onReachEnd, enabled = true) {
  useEffect(() => {
    const node = ref.current;

    if (!node || !enabled) return;

    // Observe the horizontal scrolling container.
    const root = node.closest(".card-strip");

    const observer = new IntersectionObserver(
      entries => {
        if (entries.some(entry => entry.isIntersecting)) {
          onReachEnd();
        }
      },
      {
        root: root || null,
        rootMargin: "0px 500px 0px 500px",
        threshold: 0
      }
    );

    observer.observe(node);

    return () => {
      observer.disconnect();
    };
  }, [ref, onReachEnd, enabled]);
}
