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

const SHIFT_TRANSITION = 'transform 200ms cubic-bezier(0.2, 0.8, 0.2, 1)';
const SETTLE_DURATION_MS = 160;

interface DragState {
  mode: 'touch' | 'mouse';
  touchId: number | null;
  listEl: HTMLElement;
  listPos: number;
  listTypeName: string;
  listAttrs: Record<string, unknown>;
  allChildren: PMNode[];
  visibleDomItems: HTMLElement[];
  visiblePmIndices: number[];
  fromVisibleIndex: number;
  toVisibleIndex: number;
  startOffsetY: number; // pointer clientY relative to listEl top at drag start
  draggedHeight: number;
  itemRelTops: number[]; // top of each visible item relative to listEl top
  itemHeights: number[];
  dragEl: HTMLElement;
  indicatorEl: HTMLElement;
  cleanup: () => void;
}

function buildDecorations(doc: PMNode): DecorationSet {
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

function computeTargetOffset(drag: DragState): number {
  const { fromVisibleIndex, toVisibleIndex, itemRelTops, itemHeights, draggedHeight } = drag;
  if (fromVisibleIndex === toVisibleIndex) return 0;

  if (toVisibleIndex > fromVisibleIndex) {
    // Move dragged item's bottom to match the bottom of target item
    const targetBottom = itemRelTops[toVisibleIndex] + itemHeights[toVisibleIndex];
    const fromBottom = itemRelTops[fromVisibleIndex] + draggedHeight;
    return targetBottom - fromBottom;
  }

  // Move dragged item's top to match the top of target item
  return itemRelTops[toVisibleIndex] - itemRelTops[fromVisibleIndex];
}

function positionIndicator(drag: DragState) {
  const { indicatorEl, fromVisibleIndex, toVisibleIndex, itemRelTops, itemHeights } = drag;
  if (toVisibleIndex === fromVisibleIndex) {
    indicatorEl.style.opacity = '0';
    return;
  }

  const y =
    toVisibleIndex > fromVisibleIndex
      ? itemRelTops[toVisibleIndex] + itemHeights[toVisibleIndex]
      : itemRelTops[toVisibleIndex];

  indicatorEl.style.opacity = '1';
  indicatorEl.style.transform = `translate3d(0, ${y}px, 0)`;
}

export const ListDragHandle = Extension.create({
  name: 'listDragHandle',

  addProseMirrorPlugins() {
    const pluginKey = new PluginKey<DecorationSet>('listDragHandle');

    return [
      new Plugin<DecorationSet>({
        key: pluginKey,
        state: {
          init: (_, state) => buildDecorations(state.doc),
          apply: (tr, old) => (tr.docChanged ? buildDecorations(tr.doc) : old),
        },
        props: {
          decorations: (state) => pluginKey.getState(state),
          handleDOMEvents: {
            click: (_view, event) => {
              const target = event.target as HTMLElement | null;
              if (target?.closest('[data-list-drag-handle]')) {
                event.preventDefault();
                event.stopPropagation();
                return true;
              }
              return false;
            },
          },
        },
        view: (editorView) => {
          let activeDrag: DragState | null = null;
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

          const resetStyles = (drag: DragState) => {
            drag.dragEl.classList.remove('is-dragging-list-item');
            drag.dragEl.style.transform = '';
            drag.dragEl.style.transition = '';
            drag.dragEl.style.zIndex = '';
            for (const el of drag.visibleDomItems) {
              el.style.transform = '';
              el.style.transition = '';
            }
            drag.indicatorEl.remove();
            drag.listEl.classList.remove('is-list-reordering');
          };

          const updateShifts = (drag: DragState, clientY: number) => {
            const listRect = drag.listEl.getBoundingClientRect();
            const currentOffsetY = clientY - listRect.top;
            const rawDeltaY = currentOffsetY - drag.startOffsetY;

            // Clamp drag gently within the list bounds (with small overscroll)
            const firstTop = drag.itemRelTops[0];
            const lastIdx = drag.itemRelTops.length - 1;
            const lastBottom = drag.itemRelTops[lastIdx] + drag.itemHeights[lastIdx];
            const fromTop = drag.itemRelTops[drag.fromVisibleIndex];
            const minDelta = firstTop - fromTop - 8;
            const maxDelta = lastBottom - (fromTop + drag.draggedHeight) + 8;
            const deltaY = Math.max(minDelta, Math.min(maxDelta, rawDeltaY));

            // Keep dragged item locked directly to finger/cursor
            drag.dragEl.style.transition = 'none';
            drag.dragEl.style.transform = `translate3d(0, ${deltaY}px, 0) scale(1.015)`;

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
              if (typeof navigator !== 'undefined' && navigator.vibrate) {
                navigator.vibrate(8);
              }
            }

            positionIndicator(drag);

            for (let i = 0; i < drag.visibleDomItems.length; i++) {
              if (i === drag.fromVisibleIndex) continue;
              const el = drag.visibleDomItems[i];
              el.style.transition = SHIFT_TRANSITION;

              if (
                drag.fromVisibleIndex < drag.toVisibleIndex &&
                i > drag.fromVisibleIndex &&
                i <= drag.toVisibleIndex
              ) {
                el.style.transform = `translate3d(0, ${-drag.draggedHeight}px, 0)`;
              } else if (
                drag.fromVisibleIndex > drag.toVisibleIndex &&
                i >= drag.toVisibleIndex &&
                i < drag.fromVisibleIndex
              ) {
                el.style.transform = `translate3d(0, ${drag.draggedHeight}px, 0)`;
              } else {
                el.style.transform = 'translate3d(0, 0, 0)';
              }
            }
          };

          const commitReorder = (drag: DragState) => {
            resetStyles(drag);

            if (drag.fromVisibleIndex === drag.toVisibleIndex) return;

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
            if (!listNodeType) return;

            const currentNode = editorView.state.doc.nodeAt(drag.listPos);
            if (!currentNode || currentNode.type.name !== drag.listTypeName) return;

            const newListNode = listNodeType.create(drag.listAttrs, newChildren);
            const tr = editorView.state.tr.replaceWith(
              drag.listPos,
              drag.listPos + currentNode.nodeSize,
              newListNode,
            );
            editorView.dispatch(tr);
          };

          const finishDrag = (cancelled: boolean) => {
            const drag = activeDrag;
            if (!drag) return;
            activeDrag = null;
            drag.cleanup();

            if (cancelled) {
              // Snap back smoothly
              drag.toVisibleIndex = drag.fromVisibleIndex;
              drag.indicatorEl.style.opacity = '0';
              for (const el of drag.visibleDomItems) {
                el.style.transition = SHIFT_TRANSITION;
                el.style.transform = 'translate3d(0, 0, 0)';
              }
              pendingCommit = () => resetStyles(drag);
              settleTimer = setTimeout(flushPendingCommit, SETTLE_DURATION_MS);
              return;
            }

            if (typeof navigator !== 'undefined' && navigator.vibrate) {
              navigator.vibrate(15);
            }

            // Smooth settle animation into target slot before committing DOM reorder
            const targetOffset = computeTargetOffset(drag);
            drag.indicatorEl.style.opacity = '0';
            drag.dragEl.style.transition = `transform ${SETTLE_DURATION_MS}ms cubic-bezier(0.2, 0.8, 0.2, 1), opacity ${SETTLE_DURATION_MS}ms ease`;
            drag.dragEl.style.transform = `translate3d(0, ${targetOffset}px, 0) scale(1)`;
            drag.dragEl.style.opacity = '1';

            pendingCommit = () => {
              drag.dragEl.style.opacity = '';
              commitReorder(drag);
            };
            settleTimer = setTimeout(flushPendingCommit, SETTLE_DURATION_MS);
          };

          const startDrag = (
            mode: 'touch' | 'mouse',
            handleEl: HTMLElement,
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
            const visibleDomItems: HTMLElement[] = [];
            const visiblePmIndices: number[] = [];
            const itemRelTops: number[] = [];
            const itemHeights: number[] = [];
            let fromVisibleIndex = -1;

            const count = Math.min(domChildren.length, allChildren.length);
            for (let i = 0; i < count; i++) {
              const el = domChildren[i];
              if (window.getComputedStyle(el).display === 'none') continue;

              const rect = el.getBoundingClientRect();
              if (i === pmIndex) {
                fromVisibleIndex = visibleDomItems.length;
              }
              visibleDomItems.push(el);
              visiblePmIndices.push(i);
              itemRelTops.push(rect.top - listRect.top);
              itemHeights.push(rect.height);
            }

            if (fromVisibleIndex === -1 || visibleDomItems.length < 2) {
              return false;
            }

            const draggedHeight = itemHeights[fromVisibleIndex];
            const indicatorEl = document.createElement('div');
            indicatorEl.className = 'list-drag-indicator';
            indicatorEl.setAttribute('aria-hidden', 'true');
            indicatorEl.style.opacity = '0';

            listEl.classList.add('is-list-reordering');
            listEl.appendChild(indicatorEl);

            liEl.classList.add('is-dragging-list-item');
            liEl.style.zIndex = '25';
            liEl.style.transition = 'none';
            liEl.style.transform = 'translate3d(0, 0, 0) scale(1.015)';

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
                updateShifts(activeDrag, touch.clientY);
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

              window.addEventListener('touchmove', onTouchMove, { passive: false });
              window.addEventListener('touchend', onTouchEnd, { passive: false });
              window.addEventListener('touchcancel', onTouchCancel);

              cleanup = () => {
                window.removeEventListener('touchmove', onTouchMove);
                window.removeEventListener('touchend', onTouchEnd);
                window.removeEventListener('touchcancel', onTouchCancel);
              };
            } else {
              const onMouseMove = (e: MouseEvent) => {
                if (!activeDrag || activeDrag.mode !== 'mouse') return;
                e.preventDefault();
                updateShifts(activeDrag, e.clientY);
              };

              const onMouseUp = () => {
                if (!activeDrag || activeDrag.mode !== 'mouse') return;
                finishDrag(false);
              };

              window.addEventListener('mousemove', onMouseMove);
              window.addEventListener('mouseup', onMouseUp);

              cleanup = () => {
                window.removeEventListener('mousemove', onMouseMove);
                window.removeEventListener('mouseup', onMouseUp);
              };
            }

            activeDrag = {
              mode,
              touchId,
              listEl,
              listPos,
              listTypeName: listNode.type.name,
              listAttrs: { ...listNode.attrs },
              allChildren,
              visibleDomItems,
              visiblePmIndices,
              fromVisibleIndex,
              toVisibleIndex: fromVisibleIndex,
              startOffsetY: clientY - listRect.top,
              draggedHeight,
              itemRelTops,
              itemHeights,
              dragEl: liEl,
              indicatorEl,
              cleanup,
            };

            return true;
          };

          const handleTouchStart = (e: TouchEvent) => {
            const target = e.target as HTMLElement | null;
            const handleEl = target?.closest('[data-list-drag-handle]') as HTMLElement | null;
            if (!handleEl) return;
            const touch = e.changedTouches[0];
            if (!touch) return;

            e.preventDefault();
            e.stopPropagation();

            startDrag('touch', handleEl, touch.clientY, touch.identifier);
          };

          const handleMouseDown = (e: MouseEvent) => {
            if (e.button !== 0) return;
            const target = e.target as HTMLElement | null;
            const handleEl = target?.closest('[data-list-drag-handle]') as HTMLElement | null;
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
                resetStyles(activeDrag);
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
      }),
    ];
  },
});
