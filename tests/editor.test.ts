import { Editor } from '@tiptap/core';
import { TextSelection } from '@tiptap/pm/state';
import { afterEach, describe, expect, it } from 'vitest';
import { editorExtensions, editorProps } from '@/components/editor/editorConfig';
import { deleteItem, reinsertItem, sortChecklists, togglePinned } from '@/lib/checklist';

const item = (text: string, checked = false, pinned = false) =>
  `<li data-type="taskItem" data-checked="${checked}"${pinned ? ' data-pinned="true"' : ''}><div><p>${text}</p></div></li>`;
const taskList = (...items: string[]) => `<ul data-type="taskList">${items.join('')}</ul>`;

let editor: Editor;
const open = (content: string) => {
  editor?.destroy();
  editor = new Editor({
    element: document.body.appendChild(document.createElement('div')),
    extensions: editorExtensions, editorProps, content,
  });
  return editor;
};
afterEach(() => editor.destroy());

const checked = () => [...editor.getHTML().matchAll(/data-checked="(\w+)"/g)].map((m) => m[1] === 'true');

/** Kurzform des Dokuments, z. B. "[x] Milch | • Brot | Text" */
const outline = () => {
  const lines: string[] = [];
  editor.state.doc.forEach((block) => {
    if (block.isTextblock) { lines.push(block.textContent); return; }
    block.forEach((entry, _offset, index) => {
      const marker = {
        taskList: `${entry.attrs.pinned ? '^' : ''}[${entry.attrs.checked ? 'x' : ' '}]`,
        bulletList: '•',
        orderedList: `${(block.attrs.start ?? 1) + index}.`,
      }[block.type.name];
      lines.push(`${marker} ${entry.textContent}`);
    });
  });
  return lines.join(' | ');
};

describe('Checkliste', () => {
  // Beim Tippen kommen alle diese Ereignisse nacheinander
  it('hakt bei jedem Tippen genau einmal ab und wieder auf', async () => {
    open(taskList(item('Milch'), item('Brot', true)));
    const shown = () => [...editor.view.dom.querySelectorAll('input')].map((box) => box.checked);
    const tap = async () => {
      const box = editor.view.dom.querySelector('input[type="checkbox"]')!;
      for (const type of ['touchstart', 'touchend', 'mousedown', 'mouseup', 'click']) {
        const event = new MouseEvent(type, { bubbles: true, cancelable: true });
        if (type.startsWith('touch')) Object.assign(event, { touches: [{ clientX: 0, clientY: 0 }], changedTouches: [] });
        box.dispatchEvent(event);
      }
      await new Promise((resolve) => setTimeout(resolve));
    };
    await tap();
    expect([checked(), shown()]).toEqual([[true, true], [true, true]]);
    await tap();
    expect([checked(), shown()]).toEqual([[false, true], [false, true]]);
  });

  it('pinnt nach oben an, löst wieder und behält das beim Speichern', () => {
    open(taskList(item('Milch'), item('Brot'), item('Eier')));
    const pin = (index: number) => editor.view.dispatch(togglePinned(editor.state, 0, index)!.tr);
    pin(2);
    expect(outline()).toBe('^[ ] Eier | [ ] Milch | [ ] Brot');
    pin(2);
    expect(outline()).toBe('^[ ] Eier | ^[ ] Brot | [ ] Milch');
    open(editor.getHTML());
    pin(0);
    expect(outline()).toBe('^[ ] Brot | [ ] Milch | [ ] Eier');
    pin(0);
    expect(editor.getHTML()).not.toContain('data-order');
    expect(outline()).toBe('[ ] Milch | [ ] Brot | [ ] Eier');
  });

  it('stellt beim Lösen die alte Reihenfolge her, auch nach Änderungen', () => {
    const start = () => open(taskList(...['A', 'B', 'C', 'D', 'E'].map((text) => item(text))));
    const pin = (index: number) => editor.view.dispatch(togglePinned(editor.state, 0, index)!.tr);
    start();
    pin(2); pin(1); pin(4); // C, A, E
    expect(outline()).toBe('^[ ] C | ^[ ] A | ^[ ] E | [ ] B | [ ] D');
    pin(0);
    expect(outline()).toBe('^[ ] A | ^[ ] E | [ ] B | [ ] C | [ ] D');
    pin(1); pin(0);
    expect(outline()).toBe('[ ] A | [ ] B | [ ] C | [ ] D | [ ] E');
    pin(3); // D
    editor.view.dispatch(deleteItem(editor.state, 0, 1)!.tr); // A
    pin(0);
    expect(outline()).toBe('[ ] B | [ ] C | [ ] D | [ ] E');
  });

  it('löscht Einträge und holt sie zurück, auch den letzten', () => {
    open(taskList(item('Milch'), item('Brot', true)));
    const removed: Parameters<typeof reinsertItem>[3][] = [];
    const remove = (index: number) => {
      removed.push(editor.state.doc.child(0).child(index));
      editor.view.dispatch(deleteItem(editor.state, 0, index)!.tr);
    };
    remove(1);
    expect(outline()).toBe('[ ] Milch');
    remove(0);
    expect(outline()).toBe('');
    editor.view.dispatch(reinsertItem(editor.state, 0, 0, removed[1]));
    editor.view.dispatch(reinsertItem(editor.state, 0, 1, removed[0]));
    expect(outline()).toBe('[ ] Milch | [x] Brot');
  });

  it('sortiert angepinnt, offen, erledigt und lässt den Cursor in seinem Eintrag', () => {
    open(taskList(item('Alt', true), item('Neu'), item('Wichtig', false, true)));
    const pos = editor.view.state.doc.child(0).child(0).nodeSize + 3 + 2;
    editor.view.dispatch(editor.state.tr.setSelection(TextSelection.create(editor.state.doc, pos)));
    const before = editor.state.selection.$head.parentOffset;
    editor.view.dispatch(sortChecklists(editor.state, true)!);
    expect(outline()).toBe('^[ ] Wichtig | [ ] Neu | [x] Alt');
    expect(editor.state.selection.$head.parent.textContent).toBe('Neu');
    expect(editor.state.selection.$head.parentOffset).toBe(before);
    expect(sortChecklists(editor.state, true)).toBeNull();
  });
});

describe('Zwischenablage', () => {
  type Clip = { text: string; html: string };

  const copy = (): Clip => {
    const data: Record<string, string> = {};
    const event = Object.assign(new Event('copy', { bubbles: true, cancelable: true }), {
      clipboardData: { clearData: () => {}, setData: (type: string, value: string) => { data[type] = value; } },
    });
    editor.view.dom.dispatchEvent(event);
    return { text: data['text/plain'], html: data['text/html'] };
  };
  const paste = ({ text, html = '' }: Partial<Clip> & { text: string }) => {
    const values: Record<string, string> = { 'text/plain': text, 'text/html': html };
    editor.view.dom.dispatchEvent(Object.assign(new Event('paste', { bubbles: true, cancelable: true }), {
      clipboardData: { getData: (type: string) => values[type] ?? '', files: [] },
    }));
  };
  const everything = `<p>Text <strong>fett</strong></p>${taskList(item('Milch'), item('Brot', true))}`
    + '<ul><li><p>Punkt</p></li><li><p><em>kursiv</em></p></li></ul><ol><li><p>eins</p></li><li><p>zwei</p></li></ol>';

  it('schreibt Kästchen, Punkte und Nummern als Zeichen', () => {
    open(everything).commands.selectAll();
    const { text, html } = copy();
    expect(text).toBe('Text fett\n☐ Milch\n☑ Brot\n• Punkt\n• kursiv\n1. eins\n2. zwei');
    expect(html).toContain('<strong>fett</strong>');
    expect(html).toMatch(/☑ <\/span>Brot/);
  });

  it.each(['mit HTML', 'nur als Text'])('fügt alles wieder so ein, wie es war (%s)', (mode) => {
    const original = open(everything).getHTML();
    editor.commands.selectAll();
    const clip = copy();
    open('');
    paste(mode === 'mit HTML' ? clip : { text: clip.text });
    expect(editor.getHTML()).toBe(original);
  });

  it('erkennt Listen aus fremdem Text', () => {
    open('');
    paste({ text: 'Einkauf\n☐ Milch\n☑ Brot\n\n- [x] Eier\n[ ] Mehl\n- a\n- b\n3. drei\n4. vier' });
    expect(outline()).toBe('Einkauf | [ ] Milch | [x] Brot |  | [x] Eier | [ ] Mehl | • a | • b | 3. drei | 4. vier');
  });

  it('lässt gewöhnlichen Text in Ruhe', () => {
    open('');
    paste({ text: '3. Oktober\n- Zitat' });
    expect(outline()).toBe('3. Oktober | - Zitat');
  });

  it('fügt Einträge in eine vorhandene Checkliste ein', () => {
    open(taskList(item('Milch'), item('')));
    editor.commands.focus('end');
    paste({ text: '☐ Brot\n☑ Eier' });
    expect(outline()).toBe('[ ] Milch | [ ] Brot | [x] Eier');
  });

  it('kopiert Wörter aus einer Zeile ohne Kästchen', () => {
    open(taskList(item('Milch <strong>holen</strong>')));
    editor.commands.setTextSelection({ from: 9, to: 14 });
    const clip = copy();
    expect(clip.text).toBe('holen');
    open('<p>bitte </p>');
    editor.commands.focus('end');
    paste(clip);
    expect(editor.getHTML()).toMatch(/^<p>bitte ?<strong>holen<\/strong><\/p>$/);
  });

  it('lässt ausgeblendete Einträge weg', () => {
    open(taskList(item('Milch'), item('Brot', true), item('Eier')));
    editor.view.dom.classList.add('hide-checked');
    editor.commands.selectAll();
    expect(copy().text).toBe('☐ Milch\n☐ Eier');
  });
});

describe('Inhalt', () => {
  it('ändert eine Notiz nicht durch bloßes Öffnen', () => {
    const html = '<h2>Titel</h2><p>Text <strong>fett</strong> <u>unter</u></p><p></p>';
    expect(open(html).getHTML()).toBe(html);
  });
});
