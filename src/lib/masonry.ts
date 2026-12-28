import { useCallback, useLayoutEffect, useRef, type RefObject } from 'react';

/** Narrowest card and space between cards on phones and on larger screens */
const PHONE = { minWidth: 140, gap: 10 };
const LARGE = { minWidth: 240, gap: 14 };

/**
 * Every card is as high as its content and goes into the column that is
 * shortest so far, so there are no gaps below short notes. The divider spans
 * all columns. Runs before useGridReflow, which animates between the places.
 */
export function useMasonry(container: RefObject<HTMLElement | null>) {
  const observer = useRef<ResizeObserver | null>(null);

  const layout = useCallback(() => {
    const grid = container.current?.querySelector<HTMLElement>('.note-grid');
    if (!grid) return;
    const cells = [...grid.children] as HTMLElement[];
    const { minWidth, gap } = window.innerWidth <= 640 ? PHONE : LARGE;
    const width = grid.clientWidth;
    const count = Math.max(1, Math.floor((width + gap) / (minWidth + gap)));
    const cardWidth = (width - gap * (count - 1)) / count;

    // Write all widths, then read all heights, then write all places
    const isDivider = (el: HTMLElement) => 'gridDivider' in el.dataset;
    for (const el of cells) {
      const next = `${isDivider(el) ? width : cardWidth}px`;
      if (el.style.width !== next) el.style.width = next;
    }
    const heights = cells.map((el) => el.offsetHeight);

    let bottoms = new Array<number>(count).fill(0);
    cells.forEach((el, i) => {
      let column = 0;
      let top: number;
      if (isDivider(el)) {
        top = Math.max(...bottoms);
        bottoms = bottoms.map(() => top + heights[i] + gap);
      } else {
        top = Math.min(...bottoms);
        column = bottoms.indexOf(top);
        bottoms[column] = top + heights[i] + gap;
      }
      el.style.left = `${column * (cardWidth + gap)}px`;
      el.style.top = `${top}px`;
    });
    grid.style.height = `${Math.max(0, Math.max(...bottoms) - gap)}px`;
  }, [container]);

  useLayoutEffect(() => {
    layout();
    // Cards change their height when a note is edited or the font arrives
    const watcher = new ResizeObserver(layout);
    const grid = container.current?.querySelector<HTMLElement>('.note-grid');
    if (grid) [grid.parentElement!, ...grid.children].forEach((el) => watcher.observe(el));
    observer.current = watcher;
    return () => watcher.disconnect();
  });
}
