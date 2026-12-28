import type { EditorProps, EditorView } from '@tiptap/pm/view';
import Placeholder from '@tiptap/extension-placeholder';
import TaskList from '@tiptap/extension-task-list';
import Underline from '@tiptap/extension-underline';
import StarterKit from '@tiptap/starter-kit';
import { AndroidGboardGuard } from '@/lib/androidGboardGuard';
import { PinnableTaskItem } from '@/lib/checklist';
import { ChecklistSwipe } from '@/lib/checklistSwipe';
import { Clipboard } from '@/lib/clipboard';
import { t } from '@/lib/i18n';
import { ListDragHandle } from '@/lib/listDragHandle';
import { vibrate } from '@/lib/utils';

export const editorExtensions = [
  StarterKit.configure({
    heading: { levels: [1, 2, 3] },
    trailingNode: false,
    underline: false, // registered separately below
  }),
  TaskList,
  PinnableTaskItem.configure({ nested: false }),
  Underline,
  Placeholder.configure({ placeholder: () => t('Start writing …') }),
  AndroidGboardGuard,
  ListDragHandle,
  ChecklistSwipe,
  Clipboard,
];

function checkboxFrom(event: Event): HTMLInputElement | null {
  const target = event.target as HTMLElement;
  return target.matches('input[type="checkbox"]') ? (target as HTMLInputElement) : null;
}

/** Tick a checkbox without focusing the editor, so the keyboard stays closed. */
function toggleCheckbox(view: EditorView, event: Event): boolean {
  const checkbox = checkboxFrom(event);
  if (!checkbox) return false;
  event.preventDefault();
  event.stopPropagation();
  view.dom.blur();

  const pos = view.state.doc.resolve(view.posAtDOM(checkbox, 0));
  for (let depth = pos.depth; depth > 0; depth--) {
    const node = pos.node(depth);
    if (node.type.name !== 'taskItem') continue;
    view.dispatch(
      view.state.tr.setNodeMarkup(pos.before(depth), undefined, {
        ...node.attrs,
        checked: !node.attrs.checked,
      }),
    );
    vibrate(15);
    // After a cancelled click the browser puts the old tick back, so set it again
    setTimeout(() => { checkbox.checked = !node.attrs.checked; });
    break;
  }
  return true;
}

export const editorProps: EditorProps = {
  attributes: { class: 'tiptap' },
  handleDOMEvents: {
    // Only click: a tap also fires touchend, and handling both would undo the tick.
    // Not mousedown: TipTap cancels that itself and then it never gets here.
    click: toggleCheckbox,
  },
};
