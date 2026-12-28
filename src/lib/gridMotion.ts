import { useLayoutEffect, useRef, type RefObject } from 'react';

/** Motion for cards that leave, enter or move up in the note grid. */

const EASE = 'cubic-bezier(0.2, 0.8, 0.2, 1)';

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const cardSelector = (id: string) => `[data-note-id="${CSS.escape(id)}"]`;

/**
 * Let cards fade or slide away while the store already dropped them. Works on
 * copies, so the change itself never has to wait for an animation.
 */
export function ghostOut(ids: string[], swipe = 0) {
  // Under an open editor the cards are not visible anyway
  if (reducedMotion() || document.querySelector('[data-note-editor]')) return;

  for (const id of ids) {
    const card = document.querySelector<HTMLElement>(`${cardSelector(id)} [data-card-face]`);
    if (!card) continue;
    const rect = card.getBoundingClientRect();
    if (rect.bottom < 0 || rect.top > window.innerHeight) continue;

    const ghost = card.cloneNode(true) as HTMLElement;
    Object.assign(ghost.style, {
      position: 'fixed',
      left: `${rect.left}px`,
      top: `${rect.top}px`,
      width: `${rect.width}px`,
      height: `${rect.height}px`,
      margin: '0',
      transform: 'none',
      zIndex: '20',
      pointerEvents: 'none',
    });
    ghost.setAttribute('aria-hidden', 'true');
    document.body.appendChild(ghost);

    const end = swipe
      ? { transform: `translateX(${Math.sign(swipe) * window.innerWidth}px)`, opacity: 0.4 }
      : { transform: 'scale(0.85)', opacity: 0 };
    const animation = ghost.animate([{ transform: 'none', opacity: 1 }, end], {
      duration: 220,
      easing: swipe ? 'ease-in' : EASE,
      fill: 'forwards',
    });
    animation.onfinish = () => ghost.remove();
    animation.oncancel = () => ghost.remove();
  }
}

/**
 * Slide the remaining cards to their new place when some leave or return.
 * Uses the `translate` property, which stacks with the transforms of dnd-kit.
 *
 * @param scope animation only runs while this stays the same (view, search)
 * @param skipRef set to true to jump once, e.g. after a drag has placed the cards
 */
export function useGridReflow(
  container: RefObject<HTMLElement | null>,
  ids: string,
  scope: string,
  skipRef: RefObject<boolean>,
) {
  const previous = useRef<{ ids: string; scope: string; width: number; places: Map<string, [number, number]> } | null>(null);

  useLayoutEffect(() => {
    const root = container.current;
    if (!root) return;
    const last = previous.current;
    const width = root.clientWidth;
    const cards = [...root.querySelectorAll<HTMLElement>('[data-note-id]')];
    const places = new Map(
      cards.map((el) => [el.dataset.noteId!, [el.offsetLeft, el.offsetTop] as [number, number]]),
    );
    previous.current = { ids, scope, width, places };

    const skip = skipRef.current;
    skipRef.current = false;
    if (!last || last.ids === ids || last.scope !== scope || last.width !== width || skip || reducedMotion()) return;

    for (const el of cards) {
      const before = last.places.get(el.dataset.noteId!);
      const [left, top] = places.get(el.dataset.noteId!)!;
      if (!before) {
        el.animate([{ opacity: 0, scale: '0.9' }, { opacity: 1, scale: '1' }], { duration: 260, easing: EASE });
      } else if (before[0] !== left || before[1] !== top) {
        el.animate(
          [{ translate: `${before[0] - left}px ${before[1] - top}px` }, { translate: '0 0' }],
          { duration: 280, easing: EASE },
        );
      }
    }
  });
}
