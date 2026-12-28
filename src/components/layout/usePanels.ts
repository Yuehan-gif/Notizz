import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { useLatest } from '@/hooks/useLatest';
import { useStore } from '@/store/useStore';

/**
 * Sidebar and settings panel on phones. Both follow the finger and snap open
 * or shut when it lets go.
 *
 * One number describes the layout: 1 = sidebar open, 0 = notes, -1 = settings
 * open. While dragging it is applied to the elements directly, without React.
 */

export type Panel = 'none' | 'sidebar' | 'settings';

const POSITION: Record<Panel, number> = { sidebar: 1, none: 0, settings: -1 };
const SIDEBAR_WIDTH = 256;
const LOCK_DISTANCE = 10;
/** Part of the way after which letting go completes the movement */
const SNAP_SHARE = 0.35;
/** A quick flick (px per ms) completes it regardless of the distance */
const FLICK_SPEED = 0.4;
const TRANSITION = 'transform 280ms cubic-bezier(0.2, 0.8, 0.2, 1), opacity 280ms ease-out';

interface PanelRefs {
  root: RefObject<HTMLElement | null>;
  sidebar: RefObject<HTMLElement | null>;
  content: RefObject<HTMLElement | null>;
  overlay: RefObject<HTMLElement | null>;
  settings: RefObject<HTMLElement | null>;
}

interface Drag {
  startX: number;
  startY: number;
  /** Null until it is clear that the gesture is horizontal and allowed */
  range: [number, number] | null;
  position: number;
  lastX: number;
  lastTime: number;
  speed: number;
}

/** Move the panels to a position between -1 and 1 */
function place({ sidebar, content, overlay, settings }: PanelRefs, position: number, animate: boolean) {
  const toSidebar = Math.max(position, 0);
  const toSettings = Math.max(-position, 0);
  const apply = (el: HTMLElement | null, styles: Partial<CSSStyleDeclaration>) => {
    if (el) Object.assign(el.style, { transition: animate ? TRANSITION : 'none' }, styles);
  };
  apply(sidebar.current, { transform: `translateX(${(toSidebar - 1) * 100}%)` });
  apply(content.current, {
    transform: toSettings ? `translateX(${-toSettings * 100}%)` : `translateX(${toSidebar * SIDEBAR_WIDTH}px)`,
  });
  apply(overlay.current, { opacity: String(toSidebar), pointerEvents: toSidebar ? 'auto' : 'none' });
  apply(settings.current, { transform: `translateX(${(1 - toSettings) * 100}%)` });
}

/** @param refs must be the same object on every render */
export function usePanels(refs: PanelRefs) {
  const [panel, setPanel] = useState<Panel>('none');
  // The settings are only built once they are needed
  const [settingsMounted, setSettingsMounted] = useState(false);
  const panelRef = useLatest(panel);

  const open = useCallback((next: Panel) => {
    if (next === 'settings') setSettingsMounted(true);
    setPanel(next);
  }, []);

  const isFirst = useRef(true);
  useLayoutEffect(() => {
    place(refs, POSITION[panel], !isFirst.current);
    isFirst.current = false;
  }, [panel, refs]);

  // Native listeners: React would also report touches inside dialogs, which are
  // children of this tree but not of this element
  useEffect(() => {
    const el = refs.root.current;
    if (!el) return;
    let drag: Drag | null = null;

    /** Which way the panels may move for this gesture, null if not at all */
    const findRange = (target: Element, dx: number): [number, number] | null => {
      if (target.closest('input, textarea, [data-own-swipe]')) return null;
      if (panelRef.current === 'sidebar') return [0, 1];
      if (panelRef.current === 'settings') return [-1, 0];
      if (!target.closest('[data-nav-swipe]')) return null;
      // Swiping a card archives it, except in directions where that is switched off
      if (target.closest('[data-note-id]')) {
        const { swipeMode } = useStore.getState();
        if (swipeMode === 'both' || (swipeMode === 'left-only' && dx < 0)) return null;
      }
      return dx > 0 ? [0, 1] : [-1, 0];
    };

    const onStart = (e: TouchEvent) => {
      if (drag?.range) place(refs, POSITION[panelRef.current], true);
      drag = null;
      if (e.touches.length !== 1 || window.innerWidth >= 768) return;
      const { clientX, clientY } = e.touches[0];
      drag = {
        startX: clientX, startY: clientY, range: null, position: POSITION[panelRef.current],
        lastX: clientX, lastTime: e.timeStamp, speed: 0,
      };
    };

    const onMove = (e: TouchEvent) => {
      if (!drag) return;
      const { clientX, clientY } = e.touches[0];
      const dx = clientX - drag.startX;

      if (!drag.range) {
        const dy = clientY - drag.startY;
        if (Math.max(Math.abs(dx), Math.abs(dy)) < LOCK_DISTANCE) return;
        const isHorizontal = Math.abs(dx) > Math.abs(dy);
        // Otherwise the browser takes the swipe for a scroll that is still
        // running out, and uses the next tap only to stop it
        if (isHorizontal && e.cancelable) e.preventDefault();
        drag.range = isHorizontal ? findRange(e.target as Element, dx) : null;
        if (!drag.range) {
          drag = null;
          return;
        }
        if (drag.range[0] === -1) setSettingsMounted(true);
        drag.startX = clientX; // start here, without a jump
      } else {
        if (e.cancelable) e.preventDefault();
        const width = drag.range[1] === 1 ? SIDEBAR_WIDTH : window.innerWidth;
        const position = POSITION[panelRef.current] + dx / width;
        drag.position = Math.min(drag.range[1], Math.max(drag.range[0], position));
        place(refs, drag.position, false);
      }
      const elapsed = e.timeStamp - drag.lastTime;
      if (elapsed > 0) drag.speed = (clientX - drag.lastX) / elapsed;
      drag.lastX = clientX;
      drag.lastTime = e.timeStamp;
    };

    const onEnd = (e: TouchEvent) => {
      if (!drag?.range) {
        drag = null;
        return;
      }
      const from = POSITION[panelRef.current];
      const other = drag.range[0] === from ? drag.range[1] : drag.range[0];
      const direction = Math.sign(other - from);
      const speed = e.timeStamp - drag.lastTime < 80 ? drag.speed * direction : 0;
      const share = Math.abs(drag.position - from);
      const completes =
        e.type !== 'touchcancel' && (speed > FLICK_SPEED || (share > SNAP_SHARE && speed > -FLICK_SPEED));
      const target = completes ? other : from;

      drag = null;
      place(refs, target, true);
      setPanel(target === 1 ? 'sidebar' : target === -1 ? 'settings' : 'none');
    };

    const options = { passive: true } as const;
    el.addEventListener('touchstart', onStart, options);
    el.addEventListener('touchmove', onMove, { passive: false });
    el.addEventListener('touchend', onEnd, options);
    el.addEventListener('touchcancel', onEnd, options);
    return () => {
      el.removeEventListener('touchstart', onStart);
      el.removeEventListener('touchmove', onMove);
      el.removeEventListener('touchend', onEnd);
      el.removeEventListener('touchcancel', onEnd);
    };
  }, [refs, panelRef]);

  return { panel, open, settingsMounted };
}
