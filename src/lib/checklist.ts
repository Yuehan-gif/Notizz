import type { Node as ProseMirrorNode } from '@tiptap/pm/model';
import { TextSelection, type EditorState, type Transaction } from '@tiptap/pm/state';
import TaskItem from '@tiptap/extension-task-item';

/** Checklist item that can be pinned to the top of its list */
export const PinnableTaskItem = TaskItem.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      pinned: {
        default: false,
        keepOnSplit: false,
        parseHTML: (element: HTMLElement) => element.getAttribute('data-pinned') === 'true',
        renderHTML: (attributes: Record<string, unknown>) => (attributes.pinned ? { 'data-pinned': 'true' } : {}),
      },
      // Place in the list before anything was pinned. Only set while there are pinned items.
      order: {
        default: null,
        keepOnSplit: false,
        parseHTML: (element: HTMLElement) => {
          const order = parseInt(element.getAttribute('data-order') ?? '', 10);
          return Number.isNaN(order) ? null : order;
        },
        renderHTML: (attributes: Record<string, unknown>) =>
          (attributes.order === null ? {} : { 'data-order': String(attributes.order) }),
      },
    };
  },
});

function childrenOf(node: ProseMirrorNode): ProseMirrorNode[] {
  const children: ProseMirrorNode[] = [];
  node.forEach((child) => { children.push(child); });
  return children;
}

/**
 * Pinned items first and, if wanted, checked ones last. Otherwise the order
 * stays. Null if the list is already sorted.
 */
function sortedItems(list: ProseMirrorNode, checkedLast: boolean): ProseMirrorNode[] | null {
  const rank = ({ attrs }: ProseMirrorNode) => {
    if (checkedLast && attrs.checked) return 2;
    return attrs.pinned ? 0 : 1;
  };
  const items = childrenOf(list);
  const sorted = [...items].sort((a, b) => rank(a) - rank(b));
  return sorted.every((item, i) => item === items[i]) ? null : sorted;
}

/** Sort all checklists. The cursor stays in its item. Null if there is nothing to do. */
export function sortChecklists(state: EditorState, checkedLast: boolean): Transaction | null {
  const { tr, doc, schema, selection } = state;
  let { anchor, head } = selection;

  doc.descendants((list, listPos) => {
    if (list.type.name !== 'taskList') return true;
    const sorted = sortedItems(list, checkedLast);
    if (!sorted) return false;

    const start = listPos + 1;
    const { depth } = doc.resolve(start);
    const moved = (pos: number) => {
      const $pos = doc.resolve(pos);
      if ($pos.depth <= depth || $pos.start(depth) !== start) return pos;
      const index = $pos.index(depth);
      const target = sorted.indexOf(list.child(index));
      const before = sorted.slice(0, target).reduce((size, item) => size + item.nodeSize, 0);
      return start + before + (pos - $pos.posAtIndex(index, depth));
    };
    anchor = moved(anchor);
    head = moved(head);
    // Same size before and after, so later positions stay valid
    tr.replaceWith(listPos, listPos + list.nodeSize, schema.nodes.taskList.create(list.attrs, sorted));
    return false;
  });

  if (!tr.docChanged) return null;
  return selection instanceof TextSelection ? tr.setSelection(TextSelection.create(tr.doc, anchor, head)) : tr;
}

export interface ItemChange {
  tr: Transaction;
  /** For each item of the list afterwards, its index before */
  previousIndex: number[];
}

/**
 * Where an item with this original place belongs in a list. The list may have
 * changed since, so this is the place with the fewest contradictions.
 */
function originalIndex(orders: (number | null)[], order: number | null): number {
  if (order === null) return 0;
  // Contradictions if the item came first, then corrected step by step
  let conflicts = orders.filter((other) => other !== null && other < order).length;
  let best = { index: 0, conflicts };
  orders.forEach((other, i) => {
    if (other === null) return;
    conflicts += other < order ? -1 : 1;
    if (conflicts < best.conflicts) best = { index: i + 1, conflicts };
  });
  return best.index;
}

/** The indexes of the items in the order they would have without any pins */
function originalOrder(items: ProseMirrorNode[]): number[] {
  const result = items.map((_, i) => i).filter((i) => !items[i].attrs.pinned);
  items.forEach(({ attrs }, i) => {
    if (attrs.pinned) result.splice(originalIndex(result.map((r) => items[r].attrs.order), attrs.order), 0, i);
  });
  return result;
}

/** Pin or unpin an item. It moves to the end of the pinned ones, or back to where it was. */
export function togglePinned(state: EditorState, listPos: number, index: number): ItemChange | null {
  const list = state.doc.nodeAt(listPos);
  if (list?.type.name !== 'taskList' || index >= list.childCount) return null;

  const items = childrenOf(list);
  const original = originalOrder(items);
  const isPinned = (i: number) => (i === index ? !items[i].attrs.pinned : !!items[i].attrs.pinned);

  const pinned = items.map((_, i) => i).filter((i) => i !== index && isPinned(i));
  if (isPinned(index)) pinned.push(index);
  const unpinned = items.map((_, i) => i).filter((i) => i !== index && !isPinned(i));
  if (!isPinned(index)) {
    const place = new Map(original.map((i, position) => [i, position]));
    unpinned.splice(originalIndex(unpinned.map((i) => place.get(i)!), place.get(index)!), 0, index);
  }

  const previousIndex = [...pinned, ...unpinned];
  const sorted = previousIndex.map((i) => {
    const { type, attrs, content, marks } = items[i];
    const order = pinned.length > 0 ? original.indexOf(i) : null;
    return type.create({ ...attrs, pinned: isPinned(i), order }, content, marks);
  });
  return {
    tr: state.tr.replaceWith(listPos, listPos + list.nodeSize, list.type.create(list.attrs, sorted)),
    previousIndex,
  };
}

/** Remove an item, and the list with it if it was the last one. */
export function deleteItem(state: EditorState, listPos: number, index: number): ItemChange | null {
  const list = state.doc.nodeAt(listPos);
  if (list?.type.name !== 'taskList' || index >= list.childCount) return null;

  const { tr } = state;
  if (list.childCount === 1) {
    tr.replaceWith(listPos, listPos + list.nodeSize, state.schema.nodes.paragraph.create());
    return { tr, previousIndex: [] };
  }
  let pos = listPos + 1;
  for (let i = 0; i < index; i++) pos += list.child(i).nodeSize;
  tr.delete(pos, pos + list.child(index).nodeSize);
  return { tr, previousIndex: childrenOf(list).map((_, i) => i).filter((i) => i !== index) };
}

/** Put a deleted item back, as close as possible to where it was. */
export function reinsertItem(state: EditorState, listPos: number, index: number, item: ProseMirrorNode): Transaction {
  const { tr, doc, schema } = state;
  const list = listPos <= doc.content.size ? doc.nodeAt(listPos) : null;
  if (list?.type.name === 'taskList') {
    let pos = listPos + 1;
    for (let i = 0; i < Math.min(index, list.childCount); i++) pos += list.child(i).nodeSize;
    return tr.insert(pos, item);
  }
  const newList = schema.nodes.taskList.create(null, item);
  // The whole list was gone and an empty paragraph took its place
  if (list?.type.name === 'paragraph' && list.childCount === 0) {
    return tr.replaceWith(listPos, listPos + list.nodeSize, newList);
  }
  return tr.insert(doc.content.size, newList);
}
