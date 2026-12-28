import { Extension } from '@tiptap/core';
import { Fragment, Slice, type Node as ProseMirrorNode, type Schema } from '@tiptap/pm/model';
import { Plugin } from '@tiptap/pm/state';
import type { EditorView } from '@tiptap/pm/view';

/**
 * Copy and paste.
 *
 * Copying writes readable text ("☐ Milk", "• Bread", "1. Eggs") for other apps
 * and HTML with the full formatting. Pasting recognises both. Some Android
 * keyboards only pass on the text, so the last copy is also kept in memory.
 */

/** Set on the editor element while checked items are hidden */
export const HIDE_CHECKED_CLASS = 'hide-checked';

const hidesChecked = (view: EditorView) => view.dom.classList.contains(HIDE_CHECKED_CLASS);

const CHECK_MARK = /<span[^>]*data-check-mark[^>]*>[^<]*<\/span>/g;

/** As JSON, because every opened note has its own schema */
let lastCopy: { text: string; slice: ReturnType<Slice['toJSON']> } | null = null;

const normalise = (text: string) => text.replace(/\r\n?/g, '\n').replace(/\u00a0/g, ' ').trim();

function childrenOf(parent: ProseMirrorNode | Fragment): ProseMirrorNode[] {
  const children: ProseMirrorNode[] = [];
  parent.forEach((child) => { children.push(child); });
  return children;
}

/* ── Copy ── */

function blockToLines(node: ProseMirrorNode, indent = ''): string[] {
  const { name } = node.type;
  if (name !== 'taskList' && name !== 'bulletList' && name !== 'orderedList') {
    return [indent + node.textBetween(0, node.content.size, '\n', '\n')];
  }
  return childrenOf(node).flatMap((item, index) => {
    let marker = '• ';
    if (name === 'taskList') marker = item.attrs.checked ? '☑ ' : '☐ ';
    if (name === 'orderedList') marker = `${(node.attrs.start ?? 1) + index}. `;
    return childrenOf(item).flatMap((child, i) => {
      if (i > 0) return blockToLines(child, `${indent}    `);
      return [indent + marker + child.textBetween(0, child.content.size, ' ', ' ')];
    });
  });
}

const sliceToText = (slice: Slice) => childrenOf(slice.content).flatMap((node) => blockToLines(node)).join('\n');

function withoutCheckedItems(slice: Slice): Slice {
  const blocks = childrenOf(slice.content).flatMap((node) => {
    if (node.type.name !== 'taskList') return [node];
    const items = childrenOf(node).filter((item) => !item.attrs.checked);
    return items.length > 0 ? [node.copy(Fragment.from(items))] : [];
  });
  return Slice.maxOpen(Fragment.from(blocks));
}

function selectedSlice(view: EditorView): Slice {
  const { selection } = view.state;
  const { $from, $to } = selection;
  // Part of a single line: only the words, not the checkbox or bullet
  if ($from.sameParent($to) && $from.parent.isTextblock) {
    const paragraph = view.state.schema.nodes.paragraph.create(
      null, $from.parent.content.cut($from.parentOffset, $to.parentOffset),
    );
    return new Slice(Fragment.from(paragraph), 1, 1);
  }
  const slice = selection.content();
  return hidesChecked(view) ? withoutCheckedItems(slice) : slice;
}

/** Other apps drop the checkboxes of an HTML list, so they become characters. */
function addCheckMarks(dom: HTMLElement) {
  dom.querySelectorAll('li[data-type="taskItem"]').forEach((item) => {
    item.querySelector('label')?.remove();
    const mark = document.createElement('span');
    mark.setAttribute('data-check-mark', '');
    mark.textContent = item.getAttribute('data-checked') === 'true' ? '☑ ' : '☐ ';
    (item.querySelector('p') ?? item).prepend(mark);
  });
  dom.querySelectorAll<HTMLElement>('ul[data-type="taskList"]').forEach((list) => {
    list.style.listStyle = 'none';
  });
}

function copySelection(view: EditorView, event: ClipboardEvent): boolean {
  if (view.state.selection.empty || !event.clipboardData) return false;
  const slice = selectedSlice(view);
  const { dom } = view.serializeForClipboard(slice);
  addCheckMarks(dom);
  const text = sliceToText(slice);

  event.preventDefault();
  event.clipboardData.clearData();
  event.clipboardData.setData('text/html', dom.innerHTML);
  event.clipboardData.setData('text/plain', text);
  lastCopy = { text: normalise(text), slice: slice.toJSON() };
  return true;
}

/* ── Paste ── */

type Line =
  | { kind: 'taskList'; text: string; checked: boolean }
  | { kind: 'bulletList' | 'orderedList'; text: string; start: number; isCertain: boolean }
  | { kind: 'paragraph'; text: string };

function parseLine(line: string): Line {
  const task = /^\s*(?:[-*•]\s+)?(☐|☑|☒|✅|✔|✓|\[ ?\]|\[[xX]\])\uFE0F?\s*(.*)$/.exec(line);
  if (task) return { kind: 'taskList', text: task[2], checked: !/^(☐|\[ ?\])$/.test(task[1]) };
  const bullet = /^\s*([•◦▪‣*-])\s+(.+)$/.exec(line);
  if (bullet) return { kind: 'bulletList', text: bullet[2], start: 1, isCertain: !/[*-]/.test(bullet[1]) };
  const numbered = /^\s*(\d{1,3})[.)]\s+(.+)$/.exec(line);
  if (numbered) return { kind: 'orderedList', text: numbered[2], start: Number(numbered[1]), isCertain: false };
  return { kind: 'paragraph', text: line };
}

/** Turn text with checkboxes, bullets or numbers into lists. Null if there are none. */
export function parseListText(text: string, schema: Schema): Slice | null {
  const lines = text.replace(/\r\n?/g, '\n').replace(/\n+$/, '').split('\n');
  const parsed = lines.map(parseLine);
  // A single "- something" or "3. October" is more likely just text
  const isList = (i: number) => {
    const line = parsed[i];
    if (line.kind === 'paragraph') return false;
    return line.kind === 'taskList' || line.isCertain
      || parsed[i - 1]?.kind === line.kind || parsed[i + 1]?.kind === line.kind;
  };
  if (!parsed.some((_, i) => isList(i))) return null;

  const paragraph = (content: string) =>
    schema.nodes.paragraph.create(null, content ? schema.text(content) : null);
  const blocks: ProseMirrorNode[] = [];
  let run: { kind: string; start: number; items: ProseMirrorNode[] } | null = null;
  const endRun = () => {
    if (run) {
      const attrs = run.kind === 'orderedList' ? { start: run.start } : null;
      blocks.push(schema.nodes[run.kind].create(attrs, run.items));
    }
    run = null;
  };

  parsed.forEach((line, i) => {
    if (line.kind === 'paragraph' || !isList(i)) {
      endRun();
      blocks.push(paragraph(lines[i]));
      return;
    }
    if (run?.kind !== line.kind) {
      endRun();
      run = { kind: line.kind, start: 'start' in line ? line.start : 1, items: [] };
    }
    run!.items.push(
      line.kind === 'taskList'
        ? schema.nodes.taskItem.create({ checked: line.checked }, paragraph(line.text))
        : schema.nodes.listItem.create(null, paragraph(line.text)),
    );
  });
  endRun();
  return Slice.maxOpen(Fragment.from(blocks));
}

function insert(view: EditorView, slice: Slice) {
  view.dispatch(view.state.tr.replaceSelection(slice).scrollIntoView().setMeta('paste', true).setMeta('uiEvent', 'paste'));
}

/** What this text was when it was copied in Notizz, or the lists found in it */
function recognise(view: EditorView, text: string, html = ''): Slice | null {
  if (!text.trim() || view.state.selection.$from.parent.type.spec.code) return null;
  if (lastCopy && lastCopy.text === normalise(text)) return Slice.fromJSON(view.state.schema, lastCopy.slice);
  if (html.includes('data-type="taskList"')) return null;
  // HTML from elsewhere has real lists, but checkboxes only as characters
  if (html && !/^\s*[☐☑☒]/m.test(text)) return null;
  return parseListText(text, view.state.schema);
}

export const Clipboard = Extension.create({
  name: 'notizzClipboard',
  // Before the plugins of the lists
  priority: 1000,

  addProseMirrorPlugins() {
    return [
      new Plugin({
        props: {
          handleDOMEvents: {
            copy: copySelection,
            cut: (view, event) => {
              if (!copySelection(view, event)) return false;
              view.dispatch(view.state.tr.deleteSelection().scrollIntoView().setMeta('uiEvent', 'cut'));
              return true;
            },
            // The clipboard row of Android keyboards types the text instead of pasting it
            beforeinput: (view, event) => {
              const { inputType, data } = event as InputEvent;
              if (inputType !== 'insertText' || !data || !/\s\S/.test(data.trim()) || !event.cancelable) return false;
              const slice = recognise(view, data);
              if (!slice) return false;
              event.preventDefault();
              insert(view, slice);
              return true;
            },
          },
          transformPastedHTML: (html) => html.replace(CHECK_MARK, ''),
          clipboardTextSerializer: sliceToText,
          handlePaste: (view, event) => {
            // Ctrl+Shift+V asks for plain text
            if ((view as unknown as { input?: { shiftKey?: boolean } }).input?.shiftKey) return false;
            const slice = recognise(
              view, event.clipboardData?.getData('text/plain') ?? '', event.clipboardData?.getData('text/html'),
            );
            if (!slice) return false;
            insert(view, slice);
            return true;
          },
        },
      }),
    ];
  },
});
