import { Extension } from '@tiptap/core';
import { Plugin } from '@tiptap/pm/state';
import type { EditorView } from '@tiptap/pm/view';
import { showToast } from '@/components/ui/Toast';
import { deleteItem, reinsertItem, togglePinned, type ItemChange } from './checklist';
import { t } from './i18n';
import { vibrate } from './utils';

/**
 * Swipe a checklist item to the right to pin it, to the left to delete it.
 *
 * ProseMirror redraws an item when its attributes change, so the movement uses
 * the Web Animations API, which leaves the DOM alone.
 */

const LOCK_DISTANCE = 12;
const TRIGGER_DISTANCE = 88;
const FLICK_SPEED = 0.5; // px per ms
const FLICK_DISTANCE = 36;
/** A longer press selects text */
const LONG_PRESS_MS = 400;
const EASING = 'cubic-bezier(0.2, 0.8, 0.2, 1)';
/** Space between the item and the coloured area next to it */
const GAP = 8;

const PIN_PATH = '<path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/>';
const TRASH_PATH = '<path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>';
const icon = (path: string) =>
  `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`;

interface Swipe {
  item: HTMLElement;
  startX: number;
  startY: number;
  startTime: number;
  dx: number;
  lastX: number;
  lastTime: number;
  speed: number;
  /** Set once the gesture is clearly horizontal */
  moving: { slide: Animation; backdrop: HTMLElement; rect: DOMRect; armed: boolean } | null;
}

const isReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function locate(view: EditorView, item: HTMLElement) {
  const pos = view.state.doc.resolve(view.posAtDOM(item, 0));
  for (let depth = pos.depth; depth > 0; depth--) {
    if (pos.node(depth).type.name === 'taskItem') {
      return { listPos: pos.before(depth - 1), index: pos.index(depth - 1), node: pos.node(depth) };
    }
  }
  return null;
}

const listItems = (view: EditorView, listPos: number) => {
  const list = view.nodeDOM(listPos);
  return list instanceof HTMLElement ? (Array.from(list.children) as HTMLElement[]) : [];
};

interface SwipedItem {
  /** Index before the change */
  index: number;
  dx: number;
  backdrop: HTMLElement;
}

/**
 * Apply a change and let the items slide from their old to their new places.
 * The swiped item goes there straight from under the finger, together with the
 * coloured area next to it, in a single movement.
 */
function applyWithSlide(view: EditorView, listPos: number, { tr, previousIndex }: ItemChange, swiped?: SwipedItem) {
  const before = listItems(view, listPos).map((el) => el.getBoundingClientRect().top);
  view.dispatch(tr);
  if (isReducedMotion()) {
    swiped?.backdrop.remove();
    return;
  }
  const items = listItems(view, listPos);
  const offsets = items.map((el, i) => before[previousIndex[i]] - el.getBoundingClientRect().top);
  items.forEach((el, i) => {
    const offset = offsets[i];
    if (swiped && previousIndex[i] === swiped.index) {
      const options = { duration: 260, easing: EASING };
      // Opaque and on top, because it passes over the others
      const background = getComputedStyle(view.dom.closest('[data-note-editor]') ?? document.body).backgroundColor;
      const front = { zIndex: 2, backgroundColor: background };
      el.animate([
        { ...front, transform: `translate(${swiped.dx}px, ${offset}px)` },
        { ...front, transform: 'none' },
      ], options);
      const { backdrop } = swiped;
      backdrop.animate([
        { width: backdrop.style.width, transform: 'none', opacity: 1 },
        { width: '0px', transform: `translateY(${-offset}px)`, opacity: 0 },
      ], { ...options, fill: 'forwards' }).onfinish = () => backdrop.remove();
    } else if (offset) {
      el.animate([{ transform: `translateY(${offset}px)` }, { transform: 'none' }], { duration: 240, easing: EASING });
    }
  });
}

class SwipeController {
  private swipe: Swipe | null = null;

  constructor(private readonly view: EditorView) {
    view.dom.addEventListener('touchstart', this.onStart, { passive: true });
    view.dom.addEventListener('touchmove', this.onMove, { passive: false });
    view.dom.addEventListener('touchend', this.onEnd);
    view.dom.addEventListener('touchcancel', this.onCancel);
  }

  destroy() {
    this.reset();
    this.view.dom.removeEventListener('touchstart', this.onStart);
    this.view.dom.removeEventListener('touchmove', this.onMove);
    this.view.dom.removeEventListener('touchend', this.onEnd);
    this.view.dom.removeEventListener('touchcancel', this.onCancel);
  }

  private reset() {
    this.swipe?.moving?.slide.cancel();
    this.swipe?.moving?.backdrop.remove();
    this.swipe = null;
  }

  private readonly onStart = (event: TouchEvent) => {
    this.reset();
    const target = event.target as Element;
    const item = target.closest<HTMLElement>('ul[data-type="taskList"] > li');
    if (!item || event.touches.length !== 1 || target.closest('[data-list-drag-handle]')) return;
    const { clientX, clientY } = event.touches[0];
    this.swipe = {
      item, startX: clientX, startY: clientY, startTime: event.timeStamp,
      dx: 0, lastX: clientX, lastTime: event.timeStamp, speed: 0, moving: null,
    };
  };

  private readonly onMove = (event: TouchEvent) => {
    const { swipe } = this;
    if (!swipe) return;
    const { clientX, clientY } = event.touches[0];

    if (!swipe.moving) {
      const dx = Math.abs(clientX - swipe.startX);
      const dy = Math.abs(clientY - swipe.startY);
      if (Math.max(dx, dy) < LOCK_DISTANCE) return;
      if (dx < dy * 1.5 || !event.cancelable || event.timeStamp - swipe.startTime > LONG_PRESS_MS) {
        this.swipe = null;
        return;
      }
      swipe.startX = clientX; // start here, without a jump
      swipe.moving = this.createMovement(swipe.item);
    }

    event.preventDefault(); // no scrolling meanwhile
    swipe.dx = clientX - swipe.startX;
    const elapsed = event.timeStamp - swipe.lastTime;
    if (elapsed > 0) swipe.speed = (clientX - swipe.lastX) / elapsed;
    swipe.lastX = clientX;
    swipe.lastTime = event.timeStamp;
    this.draw(swipe, swipe.moving);
  };

  private createMovement(item: HTMLElement) {
    const rect = item.getBoundingClientRect();
    // Paused in the middle. The time then stands for the distance.
    const slide = item.animate(
      [{ transform: `translateX(${-rect.width}px)` }, { transform: `translateX(${rect.width}px)` }],
      { duration: 2000, fill: 'both' },
    );
    slide.pause();
    slide.currentTime = 1000;
    const backdrop = document.createElement('div');
    backdrop.className = 'checklist-swipe';
    backdrop.style.top = `${rect.top}px`;
    backdrop.style.height = `${rect.height}px`;
    document.body.appendChild(backdrop);
    return { slide, backdrop, rect, armed: false };
  }

  private draw({ dx }: Swipe, moving: NonNullable<Swipe['moving']>) {
    const { slide, backdrop, rect } = moving;
    slide.currentTime = 1000 + (dx / rect.width) * 1000;

    const action = dx > 0 ? 'pin' : 'delete';
    if (backdrop.dataset.action !== action) {
      backdrop.dataset.action = action;
      backdrop.innerHTML = icon(action === 'pin' ? PIN_PATH : TRASH_PATH);
    }
    const width = Math.max(0, Math.abs(dx) - GAP);
    backdrop.style.width = `${width}px`;
    backdrop.style.left = `${dx > 0 ? rect.left : rect.right - width}px`;

    const armed = Math.abs(dx) > TRIGGER_DISTANCE;
    if (armed !== moving.armed) {
      moving.armed = armed;
      backdrop.classList.toggle('is-armed', armed);
      if (armed) vibrate(10);
    }
  }

  private readonly onEnd = (event: TouchEvent) => {
    const { swipe } = this;
    if (!swipe?.moving) {
      this.swipe = null;
      return;
    }
    event.preventDefault(); // not a tap
    const { dx, moving } = swipe;
    const speed = event.timeStamp - swipe.lastTime < 80 ? swipe.speed * Math.sign(dx) : 0;
    const flicked = speed > FLICK_SPEED && Math.abs(dx) > FLICK_DISTANCE;
    if (flicked || (moving.armed && speed > -FLICK_SPEED)) this.complete(swipe, moving);
    else this.slideBack(swipe);
  };

  private readonly onCancel = () => {
    if (this.swipe?.moving) this.slideBack(this.swipe);
    else this.swipe = null;
  };

  /** Animate from the finger to an end position, then run `done`. The coloured area keeps up. */
  private settle({ item, dx, moving }: Swipe, to: number, done: () => void) {
    this.swipe = null;
    if (!moving) return;
    const { backdrop, rect } = moving;
    moving.slide.cancel();
    const options = { duration: isReducedMotion() ? 0 : 160, easing: EASING, fill: 'forwards' } as const;
    const end = item.animate([{ transform: `translateX(${dx}px)` }, { transform: `translateX(${to}px)` }], options);
    if (to < 0) {
      // Growing to the left, so its right edge has to stay
      Object.assign(backdrop.style, { left: 'auto', right: `${document.documentElement.clientWidth - rect.right}px` });
      backdrop.animate([{ width: backdrop.style.width }, { width: `${rect.width}px` }], options);
    } else {
      const start = { left: backdrop.style.left, width: backdrop.style.width };
      backdrop.animate([start, { left: `${dx > 0 ? rect.left : rect.right}px`, width: '0px' }], options);
    }
    end.onfinish = () => {
      if (!this.view.isDestroyed) done();
      if (to === 0 || this.view.isDestroyed) backdrop.remove();
      end.cancel();
    };
  }

  private slideBack(swipe: Swipe) {
    this.settle(swipe, 0, () => {});
  }

  private complete(swipe: Swipe, { rect, backdrop, slide }: NonNullable<Swipe['moving']>) {
    vibrate(20);
    if (swipe.dx > 0) {
      const found = locate(this.view, swipe.item);
      const change = found && togglePinned(this.view.state, found.listPos, found.index);
      if (!change) {
        this.slideBack(swipe);
        return;
      }
      this.swipe = null;
      slide.cancel();
      applyWithSlide(this.view, found.listPos, change, { index: found.index, dx: swipe.dx, backdrop });
      return;
    }

    this.settle(swipe, -rect.width - 24, () => {
      const { view } = this;
      // Closes together with the gap
      backdrop.animate(
        [{ height: `${rect.height}px`, opacity: 1 }, { height: '0px', opacity: 0.4 }],
        { duration: isReducedMotion() ? 0 : 240, easing: EASING, fill: 'forwards' },
      ).onfinish = () => backdrop.remove();
      const found = locate(view, swipe.item);
      const change = found && deleteItem(view.state, found.listPos, found.index);
      if (!change) return;
      applyWithSlide(view, found.listPos, change);
      showToast({
        message: t('Item deleted'),
        action: {
          label: t('Undo'),
          onClick: () => {
            if (!view.isDestroyed) view.dispatch(reinsertItem(view.state, found.listPos, found.index, found.node));
          },
        },
      });
    });
  }
}

export const ChecklistSwipe = Extension.create({
  name: 'checklistSwipe',
  addProseMirrorPlugins() {
    return [new Plugin({ view: (view) => new SwipeController(view) })];
  },
});
