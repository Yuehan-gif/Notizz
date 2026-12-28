import { useCallback, useEffect, useRef, useState } from 'react';
import type { Editor } from '@tiptap/react';
import { App as CapacitorApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { useStore } from '@/store/useStore';

/** Save this long after the last keystroke… */
const DEBOUNCE_MS = 300;
/** …but never leave typed text unsaved for longer than this. */
const MAX_WAIT_MS = 1000;

/**
 * Collects edits to title and content and writes them to the store shortly
 * after, and at once when the app goes to the background or the editor closes.
 */
export function useNoteAutosave(noteId: string) {
  const updateNote = useStore((s) => s.updateNote);
  const pending = useRef<{ since: number; title?: string; editor?: Editor } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [isDirty, setIsDirty] = useState(false);

  /** Write outstanding edits now. Does nothing if there are none. */
  const save = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const edits = pending.current;
    if (!edits) return;
    pending.current = null;
    setIsDirty(false);
    updateNote(noteId, {
      ...(edits.title !== undefined && { title: edits.title }),
      ...(edits.editor && { content: edits.editor.getHTML() }),
    });
  }, [noteId, updateNote]);

  const queue = useCallback((edit: { title?: string; editor?: Editor }) => {
    const now = Date.now();
    pending.current = { since: now, ...pending.current, ...edit };
    setIsDirty(true);
    const maxWaitLeft = pending.current.since + MAX_WAIT_MS - now;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(save, Math.max(0, Math.min(DEBOUNCE_MS, maxWaitLeft)));
  }, [save]);

  // Android may kill a backgrounded app without any further notice
  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') save();
    };
    // Capture phase, so this runs before the sync that starts on the same event
    document.addEventListener('visibilitychange', onVisibilityChange, true);
    window.addEventListener('pagehide', save);
    const pauseListener = Capacitor.isNativePlatform() ? CapacitorApp.addListener('pause', save) : null;

    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange, true);
      window.removeEventListener('pagehide', save);
      void pauseListener?.then((handle) => handle.remove());
      save();
    };
  }, [save]);

  return { queue, save, isDirty };
}
