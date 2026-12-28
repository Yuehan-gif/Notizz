import { useEffect } from 'react';
import type { Editor } from '@tiptap/react';
import { sortChecklists } from '@/lib/checklist';

/** Keeps pinned items at the top of every checklist and, if wanted, checked ones at the bottom. */
export function useChecklistSort(editor: Editor | null, checkedLast: boolean) {
  useEffect(() => {
    if (!editor) return;

    const sort = () => {
      if (editor.isDestroyed) return;
      const tr = sortChecklists(editor.state, checkedLast);
      if (tr) editor.view.dispatch(tr);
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
  }, [editor, checkedLast]);
}
