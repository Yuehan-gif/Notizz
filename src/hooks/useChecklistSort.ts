import { useEffect } from 'react';
import type { Editor } from '@tiptap/react';
import type { Node as ProseMirrorNode } from '@tiptap/pm/model';

/** Unchecked items first, or null if the list is already in that order. */
function sortedItems(list: ProseMirrorNode): ProseMirrorNode[] | null {
  const items: ProseMirrorNode[] = [];
  list.forEach((item) => { items.push(item); });
  const firstChecked = items.findIndex((item) => item.attrs.checked);
  if (firstChecked === -1 || items.slice(firstChecked).every((item) => item.attrs.checked)) return null;
  return [...items.filter((i) => !i.attrs.checked), ...items.filter((i) => i.attrs.checked)];
}

/** Keeps checked items at the bottom of every checklist while enabled. */
export function useChecklistSort(editor: Editor | null, enabled: boolean) {
  useEffect(() => {
    if (!editor || !enabled) return;

    const sort = () => {
      if (editor.isDestroyed) return;
      const { tr, doc, schema } = editor.state;
      doc.descendants((node, pos) => {
        if (node.type.name !== 'taskList') return true;
        const items = sortedItems(node);
        // Same size before and after, so later positions stay valid
        if (items) tr.replaceWith(pos, pos + node.nodeSize, schema.nodes.taskList.create(node.attrs, items));
        return false;
      });
      if (tr.docChanged) editor.view.dispatch(tr);
    };

    let timer: ReturnType<typeof setTimeout> | undefined;
    const onTransaction = ({ transaction }: { transaction: { docChanged: boolean } }) => {
      if (!transaction.docChanged) return;
      // Not inside the running transaction. A sorted list triggers no further change.
      clearTimeout(timer);
      timer = setTimeout(sort, 0);
    };

    editor.on('transaction', onTransaction);
    return () => {
      clearTimeout(timer);
      editor.off('transaction', onTransaction);
    };
  }, [editor, enabled]);
}
