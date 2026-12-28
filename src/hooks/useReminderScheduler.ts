import { useEffect } from 'react';
import { Capacitor } from '@capacitor/core';
import { t } from '@/lib/i18n';
import { stripHtml, truncate } from '@/lib/utils';
import { useStore, type Note } from '@/store/useStore';

const CHECK_MS = 10_000;

function showBrowserNotification(note: Note, onOpenNote: (noteId: string) => void) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  const notification = new Notification(note.title || t('Reminder'), {
    body: truncate(stripHtml(note.content), 100) || t('No content'),
    tag: `reminder-${note.id}`,
    icon: '/icon-192x192.png',
    data: { noteId: note.id },
  });
  notification.onclick = () => {
    window.focus();
    onOpenNote(note.id);
    notification.close();
  };
}

/** Fires due reminders while the app is open. In the Android app the system shows them itself. */
export function useReminderScheduler(onOpenNote: (noteId: string) => void) {
  useEffect(() => {
    const check = () => {
      const { notes, editingNoteId, updateNoteFromSync } = useStore.getState();
      const now = Date.now();
      for (const note of notes) {
        if (!note.reminder || note.reminder > now || note.reminderFired || note.isArchived) continue;
        // Not an edit by the user, so the modification date stays
        updateNoteFromSync(note.id, { reminderFired: true });
        if (!Capacitor.isNativePlatform() && note.id !== editingNoteId) {
          showBrowserNotification(note, onOpenNote);
        }
      }
    };

    check();
    const interval = setInterval(check, CHECK_MS);
    return () => clearInterval(interval);
  }, [onOpenNote]);
}
