import { useEffect } from 'react';
import { Capacitor } from '@capacitor/core';
import { useStore } from '@/store/useStore';
import { stripHtml } from '@/lib/utils';

interface UseReminderSchedulerProps {
  onOpenNote: (noteId: string) => void;
}

export function useReminderScheduler({ onOpenNote }: UseReminderSchedulerProps) {
  const notes = useStore((s) => s.notes);
  const editingNoteId = useStore((s) => s.editingNoteId);
  const updateNote = useStore((s) => s.updateNote);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const isNative = Capacitor.isNativePlatform();

    const checkReminders = () => {
      const now = Date.now();

      notes.forEach((note) => {
        if (
          note.reminder &&
          note.reminder <= now &&
          !note.reminderFired &&
          !note.isArchived
        ) {
          // Immediately mark as fired to prevent double trigger
          updateNote(note.id, { reminderFired: true });

          // On native Capacitor APK, Android LocalNotifications handles display
          if (isNative) return;

          // Trigger browser notification if allowed and note is not currently open
          if (note.id !== editingNoteId && 'Notification' in window && Notification.permission === 'granted') {
            const bodyText = stripHtml(note.content).trim();
            const snippet = bodyText
              ? bodyText.length > 100
                ? bodyText.slice(0, 100) + '…'
                : bodyText
              : 'No content';

            const notification = new Notification(note.title || 'Notizz Reminder', {
              body: snippet,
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
        }
      });
    };

    // Check immediately on load/change
    checkReminders();

    // Check every 10 seconds
    const interval = setInterval(checkReminders, 10000);

    return () => clearInterval(interval);
  }, [notes, editingNoteId, updateNote, onOpenNote]);
}
