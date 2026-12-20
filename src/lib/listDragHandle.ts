import { Extension } from '@tiptap/core';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet, EditorView } from '@tiptap/pm/view';
import type { Node as PMNode } from '@tiptap/pm/model';

const LIST_NODE_NAMES = new Set(['taskList', 'bulletList', 'orderedList']);
const ITEM_NODE_NAMES = new Set(['taskItem', 'listItem']);

const GRIP_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">' +
  '<circle cx="9" cy="5" r="1.75"/>' +
  '<circle cx="15" cy="5" r="1.75"/>' +
  '<circle cx="9" cy="12" r="1.75"/>' +
  '<circle cx="15" cy="12" r="1.75"/>' +
  '<circle cx="9" cy="19" r="1.75"/>' +
  '<circle cx="15" cy="19" r="1.75"/>' +
  '</svg>';

interface DragState {
  pointerId: number;
  handleEl: HTMLElement;
  listEl: HTMLElement;
  listPos: number;
  listTypeName: string;
  listAttrs: Record<string, unknown>;
  allChildren: PMNode[];
  visibleDomItems: HTMLElement[];
  visiblePmIndices: number[];
  fromVisibleIndex: number;
  toVisibleIndex: number;
  startY: number;
  draggedHeight: number;
  itemRects: DOMRect[];
  dragEl: HTMLElement;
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

export const ListDragHandle = Extension.create({
  name: 'listDragHandle',

  addProseMirrorPlugins() {
    let activeDrag: DragState | null = null;

    const resetStyles = (drag: DragState) => {
      drag.dragEl.classList.remove('is-dragging-list-item');
      drag.dragEl.style.transform = '';
      drag.dragEl.style.zIndex = '';
      for (const el of drag.visibleDomItems) {
        el.style.transform = '';
        el.style.transition = '';
      }
      drag.listEl.classList.remove('is-list-reordering');
    };

    const updateShifts = (drag: DragState, deltaY: number) => {
      drag.dragEl.style.transform = `translateY(${deltaY}px)`;

      const dragCenterY =
        drag.itemRects[drag.fromVisibleIndex].top +
        drag.draggedHeight / 2 +
        deltaY;

      let targetVisibleIndex = drag.fromVisibleIndex;
      for (let i = 0; i < drag.itemRects.length; i++) {
        if (i === drag.fromVisibleIndex) continue;
        const rect = drag.itemRects[i];
        const midY = rect.top + rect.height / 2;
        if (drag.fromVisibleIndex < i && dragCenterY > midY) {
          targetVisibleIndex = i;
        } else if (drag.fromVisibleIndex > i && dragCenterY < midY) {
          targetVisibleIndex = i;
          break;
        }
      }

      drag.toVisibleIndex = targetVisibleIndex;

      for (let i = 0; i < drag.visibleDomItems.length; i++) {
        if (i === drag.fromVisibleIndex) continue;
        const el = drag.visibleDomItems[i];
        el.style.transition = 'transform 140ms ease';

        if (
          drag.fromVisibleIndex < drag.toVisibleIndex &&
          i > drag.fromVisibleIndex &&
          i <= drag.toVisibleIndex
        ) {
          el.style.transform = `translateY(${-drag.draggedHeight}px)`;
        } else if (
          drag.fromVisibleIndex > drag.toVisibleIndex &&
          i >= drag.toVisibleIndex &&
          i < drag.fromVisibleIndex
        ) {
          el.style.transform = `translateY(${drag.draggedHeight}px)`;
        } else {
          el.style.transform = '';
        }
      }
    };

    const finishDrag = (view: EditorView, cancelled: boolean) => {
      const drag = activeDrag;
      if (!drag) return;
      activeDrag = null;

      drag.cleanup();
      resetStyles(drag);

      if (cancelled || drag.fromVisibleIndex === drag.toVisibleIndex) {
        return;
      }

      // Reorder only the visible slots so hidden checked items stay untouched
      const reorderedVisibleNodes = drag.visiblePmIndices.map(
        (idx) => drag.allChildren[idx],
      );
      const [moved] = reorderedVisibleNodes.splice(drag.fromVisibleIndex, 1);
      reorderedVisibleNodes.splice(drag.toVisibleIndex, 0, moved);

      const newChildren = [...drag.allChildren];
      drag.visiblePmIndices.forEach((pmIdx, visibleIdx) => {
        newChildren[pmIdx] = reorderedVisibleNodes[visibleIdx];
      });

      const listNodeType = view.state.schema.nodes[drag.listTypeName];
      if (!listNodeType) return;

      const currentNode = view.state.doc.nodeAt(drag.listPos);
      if (!currentNode || currentNode.type.name !== drag.listTypeName) return;

      const newListNode = listNodeType.create(drag.listAttrs, newChildren);
      const tr = view.state.tr.replaceWith(
        drag.listPos,
        drag.listPos + currentNode.nodeSize,
        newListNode,
      );
      view.dispatch(tr);

      if (typeof navigator !== 'undefined' && navigator.vibrate) {
        navigator.vibrate(15);
      }
    };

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
            pointerdown: (view, event) => {
              const target = event.target as HTMLElement | null;
              const handleEl = target?.closest('[data-list-drag-handle]') as HTMLElement | null;
              if (!handleEl) return false;

              if (activeDrag) {
                finishDrag(view, true);
              }

              const liEl = handleEl.closest('li') as HTMLElement | null;
              const listEl = liEl?.parentElement as HTMLElement | null;
              if (!liEl || !listEl) return false;

              event.preventDefault();
              event.stopPropagation();

              // Dismiss mobile keyboard while reordering
              if (view.dom instanceof HTMLElement) {
                view.dom.blur();
              }

              const resolved = resolveListItem(view, liEl);
              if (!resolved) return true;

              const { listPos, listNode, pmIndex } = resolved;
              const allChildren: PMNode[] = [];
              listNode.forEach((child) => allChildren.push(child));

              const domChildren = Array.from(listEl.children).filter(
                (el): el is HTMLElement => el.tagName === 'LI',
              );

              // Pair each visible DOM <li> with its real ProseMirror child index
              const visibleDomItems: HTMLElement[] = [];
              const visiblePmIndices: number[] = [];
              const itemRects: DOMRect[] = [];
              let fromVisibleIndex = -1;

              const count = Math.min(domChildren.length, allChildren.length);
              for (let i = 0; i < count; i++) {
                const el = domChildren[i];
                const isHidden =
                  el.offsetParent === null ||
                  window.getComputedStyle(el).display === 'none';
                if (isHidden) continue;

                if (i === pmIndex) {
                  fromVisibleIndex = visibleDomItems.length;
                }
                visibleDomItems.push(el);
                visiblePmIndices.push(i);
                itemRects.push(el.getBoundingClientRect());
              }

              if (fromVisibleIndex === -1 || visibleDomItems.length < 2) {
                return true;
              }

              const pointerId = (event as PointerEvent).pointerId;
              const startY = (event as PointerEvent).clientY;
              const draggedHeight = itemRects[fromVisibleIndex].height;

              liEl.classList.add('is-dragging-list-item');
              liEl.style.zIndex = '20';
              listEl.classList.add('is-list-reordering');

              try {
                handleEl.setPointerCapture(pointerId);
              } catch {
                // ignore if unsupported
              }

              const onPointerMove = (e: PointerEvent) => {
                if (!activeDrag || e.pointerId !== activeDrag.pointerId) return;
                e.preventDefault();
                updateShifts(activeDrag, e.clientY - activeDrag.startY);
              };

              const onTouchMove = (e: TouchEvent) => {
                if (activeDrag) {
                  e.preventDefault();
                }
              };

              const onPointerUp = (e: PointerEvent) => {
                if (!activeDrag || e.pointerId !== activeDrag.pointerId) return;
                finishDrag(view, false);
              };

              const onPointerCancel = (e: PointerEvent) => {
                if (!activeDrag || e.pointerId !== activeDrag.pointerId) return;
                finishDrag(view, true);
              };

              window.addEventListener('pointermove', onPointerMove, { passive: false });
              window.addEventListener('touchmove', onTouchMove, { passive: false });
              window.addEventListener('pointerup', onPointerUp);
              window.addEventListener('pointercancel', onPointerCancel);

              activeDrag = {
                pointerId,
                handleEl,
                listEl,
                listPos,
                listTypeName: listNode.type.name,
                listAttrs: { ...listNode.attrs },
                allChildren,
                visibleDomItems,
                visiblePmIndices,
                fromVisibleIndex,
                toVisibleIndex: fromVisibleIndex,
                startY,
                draggedHeight,
                itemRects,
                dragEl: liEl,
                cleanup: () => {
                  window.removeEventListener('pointermove', onPointerMove);
                  window.removeEventListener('touchmove', onTouchMove);
                  window.removeEventListener('pointerup', onPointerUp);
                  window.removeEventListener('pointercancel', onPointerCancel);
                  try {
                    handleEl.releasePointerCapture(pointerId);
                  } catch {
                    // ignore
                  }
                },
              };

              return true;
            },
            mousedown: (_view, event) => {
              const target = event.target as HTMLElement | null;
              if (target?.closest('[data-list-drag-handle]')) {
                event.preventDefault();
                event.stopPropagation();
                return true;
              }
              return false;
            },
            touchstart: (_view, event) => {
              const target = event.target as HTMLElement | null;
              if (target?.closest('[data-list-drag-handle]')) {
                event.stopPropagation();
                return true;
              }
              return false;
            },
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
        view: () => ({
          destroy: () => {
            if (activeDrag) {
              activeDrag.cleanup();
              resetStyles(activeDrag);
              activeDrag = null;
            }
          },
        }),
      }),
    ];
  },
});
