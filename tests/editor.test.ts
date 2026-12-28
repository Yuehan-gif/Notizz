import { Editor } from '@tiptap/core';
import { afterEach, describe, expect, it } from 'vitest';
import { editorExtensions, editorProps } from '@/components/editor/editorConfig';

const item = (text: string, checked: boolean) =>
  `<li data-type="taskItem" data-checked="${checked}"><div><p>${text}</p></div></li>`;

let editor: Editor;
const open = (content: string) => {
  editor = new Editor({
    element: document.body.appendChild(document.createElement('div')),
    extensions: editorExtensions, editorProps, content,
  });
  return editor;
};
afterEach(() => editor.destroy());

const checked = () => [...editor.getHTML().matchAll(/data-checked="(\w+)"/g)].map((m) => m[1] === 'true');

describe('Checkliste', () => {
  // Eine neue TipTap-Version hat das schon einmal kaputt gemacht
  it.each(['click', 'touchend'])('hakt bei %s genau einmal ab und wieder auf', async (type) => {
    open(`<ul data-type="taskList">${item('Milch', false)}${item('Brot', true)}</ul>`);
    const shown = () => [...editor.view.dom.querySelectorAll('input')].map((box) => box.checked);
    const tap = async () => {
      const box = editor.view.dom.querySelector('input[type="checkbox"]')!;
      if (type === 'click') box.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
      box.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true }));
      await new Promise((resolve) => setTimeout(resolve));
    };
    await tap();
    expect([checked(), shown()]).toEqual([[true, true], [true, true]]);
    await tap();
    expect([checked(), shown()]).toEqual([[false, true], [false, true]]);
  });
});

describe('Inhalt', () => {
  it('ändert eine Notiz nicht durch bloßes Öffnen', () => {
    const html = '<h2>Titel</h2><p>Text <strong>fett</strong> <u>unter</u></p><p></p>';
    expect(open(html).getHTML()).toBe(html);
  });
});
