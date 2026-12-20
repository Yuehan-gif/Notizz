import { Extension } from '@tiptap/core';
import { Plugin, PluginKey, TextSelection } from '@tiptap/pm/state';
import { ReplaceStep } from '@tiptap/pm/transform';

const guardKey = new PluginKey('androidGboardGuard');

function isAndroidDevice(): boolean {
  return typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent);
}

/**
 * Mitigates an Android WebView / Gboard IME bug where autocorrect or
 * backspace-swipe triggers a phantom deletion of text strictly to the
 * right of a collapsed cursor within the same paragraph.
 *
 * When a single pure-deletion ReplaceStep removes characters strictly
 * after the collapsed cursor — and it was NOT caused by an explicit
 * forward Delete key, Undo/Redo, or Cut — this plugin immediately
 * restores the accidentally deleted text so both ProseMirror state
 * and the DOM remain consistent.
 */
export const AndroidGboardGuard = Extension.create({
  name: 'androidGboardGuard',

  addProseMirrorPlugins() {
    if (!isAndroidDevice()) return [];

    let lastForwardDeleteTime = 0;

    return [
      new Plugin({
        key: guardKey,
        props: {
          handleDOMEvents: {
            beforeinput: (_view, event) => {
              const inputEvent = event as InputEvent;
              if (
                inputEvent.inputType === 'deleteContentForward' ||
                inputEvent.inputType === 'deleteWordForward' ||
                inputEvent.inputType === 'deleteSoftLineForward' ||
                inputEvent.inputType === 'deleteHardLineForward'
              ) {
                lastForwardDeleteTime = Date.now();
              }
              return false;
            },
            keydown: (_view, event) => {
              if ((event as KeyboardEvent).key === 'Delete') {
                lastForwardDeleteTime = Date.now();
              }
              return false;
            },
          },
        },
        appendTransaction: (transactions, oldState, newState) => {
          // Only inspect single user-originated document changes
          const tr = transactions[0];
          if (transactions.length !== 1 || !tr || !tr.docChanged) return null;

          // Ignore our own restoration, history (undo/redo), paste, drop, and cut
          if (tr.getMeta(guardKey)) return null;
          if (tr.getMeta('history$')) return null;
          const uiEvent = tr.getMeta('uiEvent');
          if (uiEvent === 'cut' || uiEvent === 'paste' || uiEvent === 'drop') return null;

          // Only guard when the user had a collapsed cursor (no manual selection)
          const oldSel = oldState.selection;
          if (!(oldSel instanceof TextSelection) || !oldSel.empty) return null;

          // Allow explicit forward-delete actions
          if (Date.now() - lastForwardDeleteTime < 150) return null;

          // Only handle a single pure-deletion ReplaceStep strictly after the cursor
          if (tr.steps.length !== 1) return null;
          const step = tr.steps[0];
          if (!(step instanceof ReplaceStep)) return null;
          if (step.slice.size !== 0) return null;
          if (step.to <= step.from) return null;

          const cursor = oldSel.head;
          if (step.from < cursor) return null;

          // Ensure deletion is within the same textblock as the cursor
          const $cursor = oldState.doc.resolve(cursor);
          if (!$cursor.parent.isTextblock) return null;
          if (step.to > $cursor.end()) return null;

          // Restore the accidentally deleted slice at its exact position
          const lostSlice = oldState.doc.slice(step.from, step.to);
          const restoreTr = newState.tr
            .replace(step.from, step.from, lostSlice)
            .setMeta(guardKey, true)
            .setMeta('addToHistory', false);

          const clampedCursor = Math.min(cursor, restoreTr.doc.content.size);
          restoreTr.setSelection(TextSelection.create(restoreTr.doc, clampedCursor));

          return restoreTr;
        },
      }),
    ];
  },
});
