import { showToast } from '@/components/ui/Toast';
import { ghostOut } from '@/lib/gridMotion';
import { t } from '@/lib/i18n';
import { useStore } from '@/store/useStore';
import { cancelNotification, scheduleNotification } from '@/utils/notificationScheduler';

/** Archive, delete and restore with reminders, exit animation and undo, for every place that offers it. */

const UNDO_MS = 5000;

export const countNotes = (n: number) => (n === 1 ? t('1 note') : t('{n} notes', { n }));

/** Reminders only run for notes that are neither archived nor deleted. */
export function updateReminders(ids: string[]) {
  const { notes } = useStore.getState();
  for (const id of ids) {
    const note = notes.find((n) => n.id === id);
    if (note?.reminder && !note.reminderFired && !note.isArchived) void scheduleNotification(note);
    else void cancelNotification(id);
  }
}

function setArchived(ids: string[], isArchived: boolean) {
  useStore.getState().setArchived(ids, isArchived);
  updateReminders(ids);
}

function restore(ids: string[]) {
  useStore.getState().restoreFromTrash(ids);
  updateReminders(ids);
}

/** @param swipe direction the card was swiped in, if it was */
export function archiveNotes(ids: string[], isArchived: boolean, swipe = 0) {
  ghostOut(ids, swipe);
  setArchived(ids, isArchived);
  showToast({
    message: t(isArchived ? '{notes} archived' : '{notes} restored', { notes: countNotes(ids.length) }),
    action: { label: t('Undo'), onClick: () => setArchived(ids, !isArchived) },
    durationMs: UNDO_MS,
  });
}

export function trashNotes(ids: string[]) {
  ghostOut(ids);
  useStore.getState().deleteNotes(ids);
  updateReminders(ids);
  showToast({
    message: t('{notes} moved to trash', { notes: countNotes(ids.length) }),
    action: { label: t('Undo'), onClick: () => restore(ids) },
    durationMs: UNDO_MS,
  });
}

export function restoreFromTrash(ids: string[]) {
  restore(ids);
  showToast({ message: t('{notes} restored', { notes: countNotes(ids.length) }) });
}
