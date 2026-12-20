import { Extension } from '@tiptap/core';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet, EditorView } from '@tiptap/pm/view';
import type { Node as PMNode } from '@tiptap/pm/model';

const LIST_NODE_NAMES = new Set(['taskList', 'bulletList', 'orderedList']);
const ITEM_NODE_NAMES = new Set(['taskItem', 'listItem']);

const GRIP_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">' +
  '<circle cx="9" cy="5" r="1.8"/>' +
  '<circle cx="15" cy="5" r="1.8"/>' +
  '<circle cx="9" cy="12" r="1.8"/>' +
  '<circle cx="15" cy="12" r="1.8"/>' +
  '<circle cx="9" cy="19" r="1.8"/>' +
  '<circle cx="15" cy="19" r="1.8"/>' +
  '</svg>';

const SHIFT_TRANSITION = 'transform 180ms cubic-bezier(0.2, 0.8, 0.2, 1)';
const SETTLE_DURATION_MS = 160;

interface DragVisualState {
  listPos: number;
  visiblePmIndices: number[];
  fromVisibleIndex: number;
  toVisibleIndex: number;
  draggedHeight: number;
  targetSlotOffset: number;
}

interface VisualPluginState {
  visual: DragVisualState | null;
  decos: DecorationSet;
}

interface ActiveDrag {
  mode: 'touch' | 'mouse';
  touchId: number | null;
  listPos: number;
  listTypeName: string;
  listAttrs: Record<string, unknown>;
  allChildren: PMNode[];
  visiblePmIndices: number[];
  fromVisibleIndex: number;
  toVisibleIndex: number;
  startClientY: number;
  startListTop: number;
  draggedHeight: number;
  itemRelTops: number[];
  itemHeights: number[];
  listEl: HTMLElement;
  overlayEl: HTMLElement;
  indicatorEl: HTMLElement;
  cleanup: () => void;
}

const handlePluginKey = new PluginKey<DecorationSet>('listDragHandles');
const visualPluginKey = new PluginKey<VisualPluginState>('listDragVisual');

/**
 * Builds ONLY the drag-handle widget decorations and base item class.
 * Rebuilt exclusively when `tr.docChanged` is true so the handle DOM node
 * receiving touchstart is NEVER destroyed or replaced during a drag!
 */
function buildHandleDecorations(doc: PMNode): DecorationSet {
  const decorations: Decoration[] = [];

  doc.descendants((node, pos) => {
    if (!ITEM_NODE_NAMES.has(node.type.name)) return;

    decorations.push(
      Decoration.node(pos, pos + node.nodeSize, {
        class: 'draggable-list-item',
      }),
    );

    const widgetPos = pos + node.nodeSize - 1;
    decorations.push(
      Decoration.widget(
        widgetPos,
        () => {
          const handle = document.createElement('span');
          handle.className = 'list-drag-handle';
          handle.setAttribute('contenteditable', 'false');
          handle.setAttribute('data-list-drag-handle', 'true');
          handle.setAttribute('aria-label', 'Drag to reorder item');
          handle.setAttribute('title', 'Drag to reorder');
          handle.innerHTML = GRIP_SVG;
          return handle;
        },
        {
          side: 1,
          ignoreSelection: true,
        },
      ),
    );
  });

  return DecorationSet.create(doc, decorations);
}

/**
 * Builds ONLY the live-preview transform & placeholder decorations for the
 * actively dragged list. Never touches handle widgets.
 */
function buildVisualDecorations(
  doc: PMNode,
  visual: DragVisualState | null,
): DecorationSet {
  if (!visual) return DecorationSet.empty;

  const listNode = doc.nodeAt(visual.listPos);
  if (!listNode || !LIST_NODE_NAMES.has(listNode.type.name)) {
    return DecorationSet.empty;
  }

  const {
    visiblePmIndices,
    fromVisibleIndex,
    toVisibleIndex,
    draggedHeight,
    targetSlotOffset,
  } = visual;

  const decorations: Decoration[] = [];
  let childPos = visual.listPos + 1;

  for (let childIdx = 0; childIdx < listNode.childCount; childIdx++) {
    const child = listNode.child(childIdx);
    const visibleIdx = visiblePmIndices.indexOf(childIdx);

    if (visibleIdx !== -1 && ITEM_NODE_NAMES.has(child.type.name)) {
      let className: string | undefined;
      let styleAttr: string;

      if (visibleIdx === fromVisibleIndex) {
        className = 'is-list-drag-source';
        styleAttr = `transform: translate3d(0, ${targetSlotOffset}px, 0); transition: ${SHIFT_TRANSITION};`;
      } else if (
        fromVisibleIndex < toVisibleIndex &&
        visibleIdx > fromVisibleIndex &&
        visibleIdx <= toVisibleIndex
      ) {
        styleAttr = `transform: translate3d(0, ${-draggedHeight}px, 0); transition: ${SHIFT_TRANSITION};`;
      } else if (
        fromVisibleIndex > toVisibleIndex &&
        visibleIdx >= toVisibleIndex &&
        visibleIdx < fromVisibleIndex
      ) {
        styleAttr = `transform: translate3d(0, ${draggedHeight}px, 0); transition: ${SHIFT_TRANSITION};`;
      } else {
        styleAttr = `transform: translate3d(0, 0, 0); transition: ${SHIFT_TRANSITION};`;
      }

      const attrs: Record<string, string> = { style: styleAttr };
      if (className) attrs.class = className;

      decorations.push(Decoration.node(childPos, childPos + child.nodeSize, attrs));
    }

    childPos += child.nodeSize;
  }

  return DecorationSet.create(doc, decorations);
}

function resolveListItem(view: EditorView, liEl: HTMLElement) {
  const domPos = view.posAtDOM(liEl, 0);
  const $pos = view.state.doc.resolve(domPos);

  for (let d = $pos.depth; d > 0; d--) {
    const node = $pos.node(d);
    if (!ITEM_NODE_NAMES.has(node.type.name)) continue;
    const parent = $pos.node(d - 1);
    if (!LIST_NODE_NAMES.has(parent.type.name)) continue;

    return {
      listPos: $pos.before(d - 1),
      listNode: parent,
      pmIndex: $pos.index(d - 1),
    };
  }

  return null;
}

function computeTargetOffset(
  fromVisibleIndex: number,
  toVisibleIndex: number,
  itemRelTops: number[],
  itemHeights: number[],
  draggedHeight: number,
): number {
  if (fromVisibleIndex === toVisibleIndex) return 0;

  if (toVisibleIndex > fromVisibleIndex) {
    const targetBottom = itemRelTops[toVisibleIndex] + itemHeights[toVisibleIndex];
    const fromBottom = itemRelTops[fromVisibleIndex] + draggedHeight;
    return targetBottom - fromBottom;
  }

  return itemRelTops[toVisibleIndex] - itemRelTops[fromVisibleIndex];
}

function createOverlay(
  view: EditorView,
  listEl: HTMLElement,
  liEl: HTMLElement,
  liRect: DOMRect,
): HTMLElement {
  const wrapper = document.createElement('div');
  wrapper.className = 'list-drag-overlay';

  const noteHost = view.dom.closest('[class*="note-"]');
  if (noteHost) {
    const noteClass = Array.from(noteHost.classList).find((c) => /^note-[a-z]+$/.test(c));
    if (noteClass) wrapper.classList.add(noteClass);
  }
  if (document.documentElement.classList.contains('light')) {
    wrapper.classList.add('light');
  }

  wrapper.style.left = `${liRect.left}px`;
  wrapper.style.top = `${liRect.top}px`;
  wrapper.style.width = `${liRect.width}px`;
  wrapper.style.height = `${liRect.height}px`;

  const cloneList = document.createElement(listEl.tagName);
  cloneList.className = 'list-drag-overlay-list';
  const dataType = listEl.getAttribute('data-type');
  if (dataType) {
    cloneList.setAttribute('data-type', dataType);
  }

  const cloneItem = liEl.cloneNode(true) as HTMLElement;
  cloneItem.classList.remove('is-list-drag-source');
  cloneItem.removeAttribute('style');
  cloneItem.style.margin = '0';
  cloneItem.style.width = '100%';
  cloneItem.querySelectorAll('[contenteditable]').forEach((el) => el.removeAttribute('contenteditable'));
  cloneItem.querySelectorAll('input[type="checkbox"]').forEach((el) => {
    (el as HTMLInputElement).disabled = true;
  });

  if (listEl.tagName === 'OL') {
    const domItems = Array.from(listEl.children).filter((el) => el.tagName === 'LI');
    const idx = domItems.indexOf(liEl);
    if (idx >= 0) {
      cloneList.setAttribute('start', String(idx + 1));
    }
  }

  cloneList.appendChild(cloneItem);
  wrapper.appendChild(cloneList);
  document.body.appendChild(wrapper);

  requestAnimationFrame(() => {
    wrapper.classList.add('is-lifted');
  });

  return wrapper;
}

function createIndicator(liRect: DOMRect): HTMLElement {
  const el = document.createElement('div');
  el.className = 'list-drag-indicator-fixed';
  el.setAttribute('aria-hidden', 'true');
  el.style.left = `${liRect.left}px`;
  el.style.width = `${liRect.width}px`;
  el.style.top = `${liRect.top}px`;
  el.style.opacity = '0';
  document.body.appendChild(el);
  return el;
}

export const ListDragHandle = Extension.create({
  name: 'listDragHandle',

  addProseMirrorPlugins() {
    // Plugin 1: Stable drag-handle widgets (ONLY rebuilt on docChanged)
    const handlePlugin = new Plugin<DecorationSet>({
      key: handlePluginKey,
      state: {
        init: (_, state) => buildHandleDecorations(state.doc),
        apply: (tr, old) => (tr.docChanged ? buildHandleDecorations(tr.doc) : old),
      },
      props: {
        decorations: (state) => handlePluginKey.getState(state),
        handleDOMEvents: {
          click: (_view, event) => {
            const target = event.target as Element | null;
            if (target?.closest?.('[data-list-drag-handle]')) {
              event.preventDefault();
              event.stopPropagation();
              return true;
            }
            return false;
          },
        },
      },
    });

    // Plugin 2: Live drag visual decorations + floating overlay controller
    const visualPlugin = new Plugin<VisualPluginState>({
      key: visualPluginKey,
      state: {
        init: () => ({
          visual: null,
          decos: DecorationSet.empty,
        }),
        apply: (tr, prev, _oldState, newState) => {
          const meta = tr.getMeta(visualPluginKey) as DragVisualState | null | undefined;
          const nextVisual = meta === undefined ? (tr.docChanged ? null : prev.visual) : meta;

          if (tr.docChanged || nextVisual !== prev.visual) {
            return {
              visual: nextVisual,
              decos: buildVisualDecorations(newState.doc, nextVisual),
            };
          }
          return prev;
        },
      },
      props: {
        decorations: (state) => visualPluginKey.getState(state)?.decos,
      },
      view: (editorView) => {
        let activeDrag: ActiveDrag | null = null;
        let settleTimer: ReturnType<typeof setTimeout> | null = null;
        let pendingCommit: (() => void) | null = null;

        const flushPendingCommit = () => {
          if (settleTimer) {
            clearTimeout(settleTimer);
            settleTimer = null;
          }
          if (pendingCommit) {
            const fn = pendingCommit;
            pendingCommit = null;
            fn();
          }
        };

        const dispatchVisual = (visual: DragVisualState | null) => {
          if (editorView.isDestroyed) return;
          editorView.dispatch(
            editorView.state.tr
              .setMeta(visualPluginKey, visual)
              .setMeta('addToHistory', false),
          );
        };

        const updateIndicator = (drag: ActiveDrag) => {
          const {
            indicatorEl,
            fromVisibleIndex,
            toVisibleIndex,
            itemRelTops,
            itemHeights,
            listEl,
          } = drag;
          if (fromVisibleIndex === toVisibleIndex) {
            indicatorEl.style.opacity = '0';
            return;
          }
          const listRect = listEl.getBoundingClientRect();
          const relY =
            toVisibleIndex > fromVisibleIndex
              ? itemRelTops[toVisibleIndex] + itemHeights[toVisibleIndex]
              : itemRelTops[toVisibleIndex];
          indicatorEl.style.opacity = '1';
          indicatorEl.style.top = `${listRect.top + relY}px`;
        };

        const updateMove = (drag: ActiveDrag, clientY: number) => {
          const currentListTop = drag.listEl.getBoundingClientRect().top;
          const listShift = drag.startListTop - currentListTop;
          const rawDeltaY = clientY - drag.startClientY + listShift;

          const firstTop = drag.itemRelTops[0];
          const lastIdx = drag.itemRelTops.length - 1;
          const lastBottom = drag.itemRelTops[lastIdx] + drag.itemHeights[lastIdx];
          const fromTop = drag.itemRelTops[drag.fromVisibleIndex];
          const minDelta = firstTop - fromTop - 10;
          const maxDelta = lastBottom - (fromTop + drag.draggedHeight) + 10;
          const deltaY = Math.max(minDelta, Math.min(maxDelta, rawDeltaY));

          drag.overlayEl.style.transform = `translate3d(0, ${deltaY}px, 0) scale(1.02)`;

          const dragCenterY = fromTop + drag.draggedHeight / 2 + deltaY;

          let targetVisibleIndex = drag.fromVisibleIndex;
          for (let i = 0; i < drag.itemRelTops.length; i++) {
            if (i === drag.fromVisibleIndex) continue;
            const midY = drag.itemRelTops[i] + drag.itemHeights[i] / 2;
            if (drag.fromVisibleIndex < i && dragCenterY > midY) {
              targetVisibleIndex = i;
            } else if (drag.fromVisibleIndex > i && dragCenterY < midY) {
              targetVisibleIndex = i;
              break;
            }
          }

          if (targetVisibleIndex !== drag.toVisibleIndex) {
            drag.toVisibleIndex = targetVisibleIndex;
            const targetSlotOffset = computeTargetOffset(
              drag.fromVisibleIndex,
              drag.toVisibleIndex,
              drag.itemRelTops,
              drag.itemHeights,
              drag.draggedHeight,
            );

            dispatchVisual({
              listPos: drag.listPos,
              visiblePmIndices: drag.visiblePmIndices,
              fromVisibleIndex: drag.fromVisibleIndex,
              toVisibleIndex: drag.toVisibleIndex,
              draggedHeight: drag.draggedHeight,
              targetSlotOffset,
            });

            if (typeof navigator !== 'undefined' && navigator.vibrate) {
              navigator.vibrate(8);
            }
          }

          updateIndicator(drag);
        };

        const commitReorder = (drag: ActiveDrag) => {
          drag.overlayEl.remove();
          drag.indicatorEl.remove();

          if (editorView.isDestroyed) return;

          if (drag.fromVisibleIndex === drag.toVisibleIndex) {
            dispatchVisual(null);
            return;
          }

          const reorderedVisibleNodes = drag.visiblePmIndices.map(
            (idx) => drag.allChildren[idx],
          );
          const [moved] = reorderedVisibleNodes.splice(drag.fromVisibleIndex, 1);
          reorderedVisibleNodes.splice(drag.toVisibleIndex, 0, moved);

          const newChildren = [...drag.allChildren];
          drag.visiblePmIndices.forEach((pmIdx, visibleIdx) => {
            newChildren[pmIdx] = reorderedVisibleNodes[visibleIdx];
          });

          const listNodeType = editorView.state.schema.nodes[drag.listTypeName];
          if (!listNodeType) {
            dispatchVisual(null);
            return;
          }

          const currentNode = editorView.state.doc.nodeAt(drag.listPos);
          if (!currentNode || currentNode.type.name !== drag.listTypeName) {
            dispatchVisual(null);
            return;
          }

          const newListNode = listNodeType.create(drag.listAttrs, newChildren);
          const tr = editorView.state.tr
            .replaceWith(drag.listPos, drag.listPos + currentNode.nodeSize, newListNode)
            .setMeta(visualPluginKey, null);
          editorView.dispatch(tr);
        };

        const finishDrag = (cancelled: boolean) => {
          const drag = activeDrag;
          if (!drag) return;
          activeDrag = null;
          drag.cleanup();

          if (cancelled) {
            drag.toVisibleIndex = drag.fromVisibleIndex;
            drag.indicatorEl.style.opacity = '0';
            drag.overlayEl.style.transition = `transform ${SETTLE_DURATION_MS}ms cubic-bezier(0.2, 0.8, 0.2, 1), opacity ${SETTLE_DURATION_MS}ms ease`;
            drag.overlayEl.style.transform = 'translate3d(0, 0, 0) scale(1)';
            drag.overlayEl.style.opacity = '0.85';
            dispatchVisual({
              listPos: drag.listPos,
              visiblePmIndices: drag.visiblePmIndices,
              fromVisibleIndex: drag.fromVisibleIndex,
              toVisibleIndex: drag.fromVisibleIndex,
              draggedHeight: drag.draggedHeight,
              targetSlotOffset: 0,
            });
            pendingCommit = () => commitReorder(drag);
            settleTimer = setTimeout(flushPendingCommit, SETTLE_DURATION_MS);
            return;
          }

          if (typeof navigator !== 'undefined' && navigator.vibrate) {
            navigator.vibrate(15);
          }

          const targetSlotOffset = computeTargetOffset(
            drag.fromVisibleIndex,
            drag.toVisibleIndex,
            drag.itemRelTops,
            drag.itemHeights,
            drag.draggedHeight,
          );

          drag.indicatorEl.style.opacity = '0';
          drag.overlayEl.style.transition = `transform ${SETTLE_DURATION_MS}ms cubic-bezier(0.2, 0.8, 0.2, 1), box-shadow ${SETTLE_DURATION_MS}ms ease`;
          drag.overlayEl.style.transform = `translate3d(0, ${targetSlotOffset}px, 0) scale(1)`;
          drag.overlayEl.classList.remove('is-lifted');

          pendingCommit = () => commitReorder(drag);
          settleTimer = setTimeout(flushPendingCommit, SETTLE_DURATION_MS);
        };

        const startDrag = (
          mode: 'touch' | 'mouse',
          handleEl: Element,
          clientY: number,
          touchId: number | null,
        ): boolean => {
          flushPendingCommit();
          if (activeDrag) {
            finishDrag(true);
            flushPendingCommit();
          }

          const liEl = handleEl.closest('li') as HTMLElement | null;
          const listEl = liEl?.parentElement as HTMLElement | null;
          if (!liEl || !listEl) return false;

          const resolved = resolveListItem(editorView, liEl);
          if (!resolved) return false;

          const { listPos, listNode, pmIndex } = resolved;
          const allChildren: PMNode[] = [];
          listNode.forEach((child) => allChildren.push(child));

          const domChildren = Array.from(listEl.children).filter(
            (el): el is HTMLElement => el.tagName === 'LI',
          );

          const listRect = listEl.getBoundingClientRect();
          const visiblePmIndices: number[] = [];
          const itemRelTops: number[] = [];
          const itemHeights: number[] = [];
          let fromVisibleIndex = -1;
          let liRect: DOMRect | null = null;

          const count = Math.min(domChildren.length, allChildren.length);
          for (let i = 0; i < count; i++) {
            const el = domChildren[i];
            if (window.getComputedStyle(el).display === 'none') continue;

            const rect = el.getBoundingClientRect();
            if (i === pmIndex) {
              fromVisibleIndex = visiblePmIndices.length;
              liRect = rect;
            }
            visiblePmIndices.push(i);
            itemRelTops.push(rect.top - listRect.top);
            itemHeights.push(rect.height);
          }

          if (
            fromVisibleIndex === -1 ||
            !liRect ||
            liRect.width <= 0 ||
            liRect.height <= 0 ||
            visiblePmIndices.length < 2
          ) {
            return false;
          }

          const draggedHeight = itemHeights[fromVisibleIndex];
          const overlayEl = createOverlay(editorView, listEl, liEl, liRect);
          const indicatorEl = createIndicator(liRect);

          // Update ONLY visualPlugin — handlePlugin widget DOM stays intact!
          dispatchVisual({
            listPos,
            visiblePmIndices,
            fromVisibleIndex,
            toVisibleIndex: fromVisibleIndex,
            draggedHeight,
            targetSlotOffset: 0,
          });

          if (typeof navigator !== 'undefined' && navigator.vibrate) {
            navigator.vibrate(15);
          }

          let cleanup = () => {};

          if (mode === 'touch') {
            const onTouchMove = (e: TouchEvent) => {
              if (!activeDrag || activeDrag.mode !== 'touch') return;
              const touch = Array.from(e.touches).find(
                (t) => t.identifier === activeDrag?.touchId,
              );
              if (!touch) return;
              e.preventDefault();
              updateMove(activeDrag, touch.clientY);
            };

            const onTouchEnd = (e: TouchEvent) => {
              if (!activeDrag || activeDrag.mode !== 'touch') return;
              const ended = Array.from(e.changedTouches).some(
                (t) => t.identifier === activeDrag?.touchId,
              );
              if (ended) finishDrag(false);
            };

            const onTouchCancel = () => {
              if (!activeDrag || activeDrag.mode !== 'touch') return;
              finishDrag(true);
            };

            document.addEventListener('touchmove', onTouchMove, {
              capture: true,
              passive: false,
            });
            document.addEventListener('touchend', onTouchEnd, {
              capture: true,
              passive: false,
            });
            document.addEventListener('touchcancel', onTouchCancel, {
              capture: true,
            });

            cleanup = () => {
              document.removeEventListener('touchmove', onTouchMove, { capture: true });
              document.removeEventListener('touchend', onTouchEnd, { capture: true });
              document.removeEventListener('touchcancel', onTouchCancel, { capture: true });
            };
          } else {
            const onMouseMove = (e: MouseEvent) => {
              if (!activeDrag || activeDrag.mode !== 'mouse') return;
              e.preventDefault();
              updateMove(activeDrag, e.clientY);
            };

            const onMouseUp = () => {
              if (!activeDrag || activeDrag.mode !== 'mouse') return;
              finishDrag(false);
            };

            document.addEventListener('mousemove', onMouseMove, { capture: true });
            document.addEventListener('mouseup', onMouseUp, { capture: true });

            cleanup = () => {
              document.removeEventListener('mousemove', onMouseMove, { capture: true });
              document.removeEventListener('mouseup', onMouseUp, { capture: true });
            };
          }

          activeDrag = {
            mode,
            touchId,
            listPos,
            listTypeName: listNode.type.name,
            listAttrs: { ...listNode.attrs },
            allChildren,
            visiblePmIndices,
            fromVisibleIndex,
            toVisibleIndex: fromVisibleIndex,
            startClientY: clientY,
            startListTop: listRect.top,
            draggedHeight,
            itemRelTops,
            itemHeights,
            listEl,
            overlayEl,
            indicatorEl,
            cleanup,
          };

          return true;
        };

        const handleTouchStart = (e: TouchEvent) => {
          const target = e.target as Element | null;
          const handleEl = target?.closest?.('[data-list-drag-handle]');
          if (!handleEl) return;
          const touch = e.changedTouches[0];
          if (!touch) return;

          e.preventDefault();
          e.stopPropagation();

          startDrag('touch', handleEl, touch.clientY, touch.identifier);
        };

        const handleMouseDown = (e: MouseEvent) => {
          if (e.button !== 0) return;
          const target = e.target as Element | null;
          const handleEl = target?.closest?.('[data-list-drag-handle]');
          if (!handleEl) return;

          e.preventDefault();
          e.stopPropagation();

          startDrag('mouse', handleEl, e.clientY, null);
        };

        editorView.dom.addEventListener('touchstart', handleTouchStart, {
          capture: true,
          passive: false,
        });
        editorView.dom.addEventListener('mousedown', handleMouseDown, {
          capture: true,
        });

        return {
          destroy: () => {
            editorView.dom.removeEventListener('touchstart', handleTouchStart, {
              capture: true,
            });
            editorView.dom.removeEventListener('mousedown', handleMouseDown, {
              capture: true,
            });
            if (activeDrag) {
              activeDrag.cleanup();
              activeDrag.overlayEl.remove();
              activeDrag.indicatorEl.remove();
              activeDrag = null;
            }
            if (settleTimer) {
              clearTimeout(settleTimer);
              settleTimer = null;
            }
            pendingCommit = null;
          },
        };
      },
    });

    return [handlePlugin, visualPlugin];
  },
});
