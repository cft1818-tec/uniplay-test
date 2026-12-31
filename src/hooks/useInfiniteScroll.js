
import { useEffect } from "react";

export default function useInfiniteScroll(
  ref,
  onReachEnd,
  enabled = true
) {
  useEffect(() => {
    const node = ref.current;

    if (!node || !enabled) return;

    const root = node.closest(".card-strip");

    let triggered = false;

    const observer = new IntersectionObserver(
      entries => {
        const isVisible = entries.some(
          entry => entry.isIntersecting
        );

        if (isVisible && !triggered) {
          triggered = true;
          onReachEnd();
        }

        if (!isVisible) {
          triggered = false;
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
