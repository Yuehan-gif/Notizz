import { useEffect, useRef, type RefObject } from 'react';

/**
 * Custom hook that tames the browser's native (extremely fast) auto-scroll
 * during touch-based text selection.
 *
 * On mobile browsers, when the user selects text by dragging near the edge
 * of a scrollable container, the browser's built-in auto-scroll is far too
 * aggressive. This hook clamp scroll changes to a controlled speed.
 *
 * Instead of relying purely on touch events (which can be cancelled by the
 * WebView when dragging outside bounds), it uses a fresh selectionchange
 * event heuristic to detect active selection dragging and safely limits
 * the scroll velocity to ~80px/s.
 *
 * @param scrollRef - Ref to the scrollable container element
 */
export function useSelectionAutoScroll(scrollRef: RefObject<HTMLDivElement | null>) {
  const lastScrollTopRef = useRef(0);
  const lastSelectionChangeTimeRef = useRef(0);
  const lastAllowedTimeRef = useRef(0);

  useEffect(() => {
    const container = scrollRef.current;
    if (!container) return;

    // Scroll speed limit: max pixels per millisecond
    // 0.08 pixels/ms = 80 pixels/second (highly controlled and precise)
    const SCROLL_SPEED_LIMIT = 0.08;

    const onScroll = () => {
      const now = Date.now();
      // Heuristic: selection changed in the last 500ms
      const isSelecting = (now - lastSelectionChangeTimeRef.current < 500);

      if (!isSelecting) {
        // Normal scroll — just track position and time
        lastScrollTopRef.current = container.scrollTop;
        lastAllowedTimeRef.current = now;
        return;
      }

      const current = container.scrollTop;
      const spaceDelta = current - lastScrollTopRef.current;

      // Ignore programmatic scroll events that we triggered ourselves
      if (spaceDelta === 0) return;

      const timeDelta = now - lastAllowedTimeRef.current;
      const maxAllowedChange = Math.max(1, timeDelta * SCROLL_SPEED_LIMIT);

      if (Math.abs(spaceDelta) > maxAllowedChange) {
        // Clamp scroll change to the allowed rate
        const clamped = lastScrollTopRef.current + Math.sign(spaceDelta) * maxAllowedChange;
        container.scrollTop = clamped;
        lastScrollTopRef.current = clamped;
        lastAllowedTimeRef.current = now;
      } else {
        lastScrollTopRef.current = current;
        lastAllowedTimeRef.current = now;
      }
    };

    const onSelectionChange = () => {
      const sel = window.getSelection();
      if (sel && !sel.isCollapsed) {
        lastSelectionChangeTimeRef.current = Date.now();
      }
    };

    container.addEventListener('scroll', onScroll);
    document.addEventListener('selectionchange', onSelectionChange);

    // Initial snapshot
    lastScrollTopRef.current = container.scrollTop;
    lastAllowedTimeRef.current = Date.now();

    return () => {
      container.removeEventListener('scroll', onScroll);
      document.removeEventListener('selectionchange', onSelectionChange);
    };
  }, [scrollRef]);
}
