import type { EditorProps, EditorView } from '@tiptap/pm/view';
import { DOMSerializer, type Slice } from '@tiptap/pm/model';
import Placeholder from '@tiptap/extension-placeholder';
import TaskItem from '@tiptap/extension-task-item';
import TaskList from '@tiptap/extension-task-list';
import Underline from '@tiptap/extension-underline';
import StarterKit from '@tiptap/starter-kit';
import { AndroidGboardGuard } from '@/lib/androidGboardGuard';
import { ListDragHandle } from '@/lib/listDragHandle';
import { vibrate } from '@/lib/utils';

/** Set on the editor element while checked items are hidden */
export const HIDE_CHECKED_CLASS = 'hide-checked';

const hidesChecked = (view: EditorView) => view.dom.classList.contains(HIDE_CHECKED_CLASS);

export const editorExtensions = [
  StarterKit.configure({
    heading: { levels: [1, 2, 3] },
    trailingNode: false,
    underline: false, // registered separately below
  }),
  TaskList,
  TaskItem.configure({ nested: false }),
  Underline,
  Placeholder.configure({ placeholder: 'Schreib los …' }),
  AndroidGboardGuard,
  ListDragHandle,
];

/** Plain text with single line breaks, the way the note looks on screen. */
function sliceToText(slice: Slice, skipChecked: boolean): string {
  const lines: string[] = [];
  slice.content.forEach((node) => {
    if (node.type.name === 'taskList') {
      node.forEach((item) => {
        if (!(skipChecked && item.attrs.checked)) lines.push(item.textContent);
      });
    } else if (node.type.name === 'bulletList') {
      node.forEach((item) => { lines.push(`• ${item.textContent}`); });
    } else if (node.type.name === 'orderedList') {
      node.forEach((item, _offset, index) => { lines.push(`${index + 1}. ${item.textContent}`); });
    } else {
      lines.push(node.textContent);
    }
  });
  return lines.join('\n');
}

/**
 * Write rich HTML and plain text to the clipboard. Many Android browsers only
 * copy plain text by default, which would lose the formatting on paste.
 */
function copySelection(view: EditorView, event: ClipboardEvent): boolean {
  const { state } = view;
  if (state.selection.empty) return false;
  const slice = state.selection.content();
  const container = document.createElement('div');
  container.appendChild(DOMSerializer.fromSchema(state.schema).serializeFragment(slice.content));
  if (hidesChecked(view)) {
    container.querySelectorAll('li[data-checked="true"]').forEach((el) => el.remove());
  }
  event.preventDefault();
  event.clipboardData?.setData('text/html', container.innerHTML);
  event.clipboardData?.setData('text/plain', sliceToText(slice, hidesChecked(view)));
  return true;
}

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
    copy: copySelection,
    cut: (view, event) => {
      if (!copySelection(view, event)) return false;
      view.dispatch(view.state.tr.deleteSelection().scrollIntoView());
      return true;
    },
    // Handling touchend suppresses the click, so each tap toggles once.
    // Not mousedown: TipTap cancels that itself and then it never gets here.
    touchend: toggleCheckbox,
    click: toggleCheckbox,
  },
  clipboardTextSerializer: (slice, view) => sliceToText(slice, hidesChecked(view)),
};
