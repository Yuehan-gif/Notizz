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

/** Pin or unpin an item. It moves to the end of the pinned ones, or right behind them. */
export function togglePinned(state: EditorState, listPos: number, index: number): ItemChange | null {
  const list = state.doc.nodeAt(listPos);
  if (list?.type.name !== 'taskList' || index >= list.childCount) return null;

  const items = childrenOf(list);
  const order = items.map((_, i) => i);
  const item = items[index];
  items.splice(index, 1);
  order.splice(index, 1);
  const target = items.filter((other) => other.attrs.pinned).length;
  items.splice(target, 0, item.type.create({ ...item.attrs, pinned: !item.attrs.pinned }, item.content, item.marks));
  order.splice(target, 0, index);

  return {
    tr: state.tr.replaceWith(listPos, listPos + list.nodeSize, list.type.create(list.attrs, items)),
    previousIndex: order,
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
