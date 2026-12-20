import { Extension } from '@tiptap/core';
import { Plugin } from '@tiptap/pm/state';

/**
 * Fixes Gboard swipe-to-delete on Android.
 *
 * Problem: When swiping left on Gboard's backspace to delete words/lines,
 * Gboard first creates a selection (highlights text) then fires a
 * `deleteContentBackward` or `deleteByCut` beforeinput event. ProseMirror
 * sometimes fails to reconcile the DOM changes correctly, especially when
 * the deletion happens in the middle of text (with text both before and
 * after), leading to content after the cursor being corrupted or lost.
 *
 * Solution: Intercept delete-type `beforeinput` events. When the event is
 * a swipe-delete (creates a selection), explicitly perform the deletion
 * through ProseMirror's transaction system.
 *
 * IMPORTANT: We do NOT intercept normal word-deletion
 * (deleteWordBackward/Forward) via targetRanges because posAtDOM() can
 * return inaccurate positions during IME composition, leading to
 * over-deletion (deleting extra words). Those events only use strategy 2
 * (non-empty selection).
 */

/** Events where we trust getTargetRanges() — these are swipe/cut gestures */
const SWIPE_DELETE_TYPES = new Set([
  'deleteContentBackward',
  'deleteContentForward',
  'deleteByCut',
  'deleteByDrag',
  'deleteSoftLineBackward',
  'deleteSoftLineForward',
  'deleteHardLineBackward',
  'deleteHardLineForward',
]);

/** All delete event types we handle (superset — for strategy 2) */
const ALL_DELETE_TYPES = new Set([
  ...SWIPE_DELETE_TYPES,
  'deleteWordBackward',
  'deleteWordForward',
]);

/** Max chars we'll trust from getTargetRanges() — safety guard */
const MAX_RANGE_CHARS = 200;

export const AndroidInputFix = Extension.create({
  name: 'androidInputFix',

  addProseMirrorPlugins() {
    return [
      new Plugin({
        props: {
          handleDOMEvents: {
            beforeinput: (view, event) => {
              if (!ALL_DELETE_TYPES.has(event.inputType)) {
                return false;
              }

              const { state } = view;
              const { selection } = state;

              // Strategy 1: Use getTargetRanges() — only for swipe/cut
              // gestures where the range is reliable.  Skip for
              // deleteWordBackward/Forward where IME composition can
              // cause posAtDOM() to return wrong positions.
              if (SWIPE_DELETE_TYPES.has(event.inputType)) {
                const targetRanges = event.getTargetRanges?.();
                if (targetRanges && targetRanges.length > 0) {
                  const range = targetRanges[0];
                  try {
                    const from = view.posAtDOM(
                      range.startContainer,
                      range.startOffset,
                    );
                    const to = view.posAtDOM(
                      range.endContainer,
                      range.endOffset,
                    );
                    const size = Math.abs(to - from);
                    // Sanity check: if the range is unreasonably large,
                    // it's likely an IME desync — let the browser handle it
                    if (from !== to && size <= MAX_RANGE_CHARS) {
                      event.preventDefault();
                      const tr = state.tr.delete(
                        Math.min(from, to),
                        Math.max(from, to),
                      );
                      view.dispatch(tr);
                      return true;
                    }
                  } catch {
                    // posAtDOM can throw if the DOM nodes are no longer
                    // in the editor (race condition). Fall through to
                    // strategy 2.
                  }
                }
              }

              // Strategy 2: If ProseMirror has a non-empty selection
              // (e.g. Gboard highlighted text via swipe), explicitly
              // delete it.  This is safe for all delete types.
              if (!selection.empty) {
                event.preventDefault();
                const tr = state.tr.deleteSelection();
                view.dispatch(tr);
                return true;
              }

              return false;
            },
          },
        },
      }),
    ];
  },
});
