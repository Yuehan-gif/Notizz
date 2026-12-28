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

interface Place {
  left: number;
  top: number;
  height: number;
}

/** The card that was let go after a drag, and where it was on the screen */
export interface Drop {
  id: string;
  rect: { left: number; top: number; height: number };
}

const running = new WeakMap<HTMLElement, Animation[]>();
const faceOf = (el: HTMLElement) => el.querySelector<HTMLElement>('[data-card-face]');

/** How far a card in motion still is from its place, and how high it looks right now */
function currentMotion(el: HTMLElement) {
  if (!running.has(el)) return null;
  const [x = 0, y = 0] = getComputedStyle(el).translate.split(' ').map((part) => parseFloat(part) || 0);
  return { x, y, height: faceOf(el)?.offsetHeight ?? el.offsetHeight };
}

function stopMotion(el: HTMLElement) {
  running.get(el)?.forEach((animation) => animation.cancel());
  running.delete(el);
}

/** Let a card move and grow from a previous place to the one it has in the layout */
function moveCard(el: HTMLElement, from: Place, to: Place, dropped: boolean) {
  const options = { duration: dropped ? 260 : 240, easing: EASE };
  const start = `${from.left - to.left}px ${from.top - to.top}px`;
  const animations = [
    el.animate(
      dropped
        ? [{ translate: start, scale: '1.03', zIndex: 30 }, { translate: '0 0', scale: '1', zIndex: 30 }]
        : [{ translate: start }, { translate: '0 0' }],
      options,
    ),
  ];
  const face = faceOf(el);
  if (face && Math.abs(from.height - to.height) > 1) {
    // The margin makes up for the difference, so the row keeps its final height
    animations.push(face.animate(
      [
        { height: `${from.height}px`, marginBottom: `${to.height - from.height}px` },
        { height: `${to.height}px`, marginBottom: '0px' },
      ],
      options,
    ));
  }
  running.set(el, animations);
  animations[0].onfinish = () => {
    if (running.get(el) === animations) running.delete(el);
  };
}

/**
 * Slide the cards to their new places when their order changes, some leave or
 * some return. Rows are as high as their highest card, so cards also change
 * their height on the way.
 *
 * Uses the `translate` property, which stacks with the transforms of framer-motion.
 *
 * @param scope animation only runs while this stays the same (view, search)
 * @param dropRef set to let a card settle into its place after a drag
 */
export function useGridReflow(
  container: RefObject<HTMLElement | null>,
  ids: string,
  scope: string,
  dropRef: RefObject<Drop | null>,
) {
  const previous = useRef<{ ids: string; scope: string; width: number; places: Map<string, Place> } | null>(null);

  useLayoutEffect(() => {
    const root = container.current;
    if (!root) return;
    const last = previous.current;
    const drop = dropRef.current;
    dropRef.current = null;
    const width = root.clientWidth;
    const cards = [...root.querySelectorAll<HTMLElement>('[data-note-id]')];
    const changed = !!last && (last.ids !== ids || !!drop);

    // Cards may still be on their way from the last change. Continue from there.
    const motions = new Map(changed ? cards.map((el) => [el, currentMotion(el)]) : []);
    if (changed) cards.forEach(stopMotion);

    const places = new Map<string, Place>(
      cards.map((el) => [el.dataset.noteId!, { left: el.offsetLeft, top: el.offsetTop, height: el.offsetHeight }]),
    );
    previous.current = { ids, scope, width, places };
    if (!last || !changed || last.scope !== scope || last.width !== width || reducedMotion()) return;

    const origin = root.getBoundingClientRect();
    const isOnScreen = ({ top, height }: Place) => origin.top + top < window.innerHeight && origin.top + top + height > 0;

    for (const el of cards) {
      const id = el.dataset.noteId!;
      const to = places.get(id)!;
      if (drop?.id === id) {
        const { left, top, height } = drop.rect;
        moveCard(el, { left: left - origin.left, top: top - origin.top, height }, to, true);
        continue;
      }
      const before = last.places.get(id);
      if (!before) {
        el.animate([{ opacity: 0, scale: '0.9' }, { opacity: 1, scale: '1' }], { duration: 260, easing: EASE });
        continue;
      }
      const motion = motions.get(el);
      const from = motion
        ? { left: before.left + motion.x, top: before.top + motion.y, height: motion.height }
        : before;
      const moves = from.left !== to.left || from.top !== to.top || Math.abs(from.height - to.height) > 1;
      if (moves && (isOnScreen(from) || isOnScreen(to))) moveCard(el, from, to, false);
    }
  });
}
