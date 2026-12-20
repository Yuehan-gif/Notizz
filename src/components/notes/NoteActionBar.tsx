import { useState } from 'react';
import { Note, useStore } from '@/store/useStore';
import { X, Pin, Archive, ArchiveRestore, Trash2, Palette, Check } from 'lucide-react';
import * as Popover from '@radix-ui/react-popover';
import { cn } from '@/lib/utils';
import { showToast } from '@/components/ui/Toast';
import FolderSelect from '@/components/editor/FolderSelect';
import ConfirmDeleteDialog from '@/components/ui/ConfirmDeleteDialog';
import { scheduleNotification, cancelNotification } from '@/utils/notificationScheduler';

const COLORS = [
  { key: 'default', label: 'Default' },
  { key: 'coral', label: 'Coral' },
  { key: 'peach', label: 'Peach' },
  { key: 'sand', label: 'Sand' },
  { key: 'mint', label: 'Mint' },
  { key: 'sage', label: 'Sage' },
  { key: 'fog', label: 'Fog' },
  { key: 'storm', label: 'Storm' },
];

const PREVIEW_COLORS: Record<string, string> = {
  default: '#8b8b9e',
  coral: '#ec5c5c',
  peach: '#e98b3c',
  sand: '#d1b838',
  mint: '#3cbd8c',
  sage: '#64b446',
  fog: '#508cdc',
  storm: '#9664dc',
};

interface NoteActionBarProps {
  notes: Note[];
  onClose: () => void;
}

export default function NoteActionBar({ notes, onClose }: NoteActionBarProps) {
  const updateNote = useStore((s) => s.updateNote);
  const togglePin = useStore((s) => s.togglePin);
  const toggleArchive = useStore((s) => s.toggleArchive);
  const deleteNote = useStore((s) => s.deleteNote);

  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  const count = notes.length;
  const single = count === 1 ? notes[0] : null;

  // For single selection, show the note's current color/folder for active indicator
  const currentColor = single?.color || null;
  const firstFolder = notes[0]?.folder || '';
  const isMixedFolder = notes.some((n) => (n.folder || '') !== firstFolder);
  const currentFolder = isMixedFolder ? '' : firstFolder;

  const handleColorChange = (color: string) => {
    notes.forEach((n) => updateNote(n.id, { color }));
  };

  const handleFolderChange = (folder: string) => {
    notes.forEach((n) => updateNote(n.id, { folder }));
  };

  const handlePin = () => {
    notes.forEach((n) => togglePin(n.id));
    onClose();
  };

  const handleArchive = () => {
    const notesSnapshot = [...notes];
    const ids = notesSnapshot.map((n) => n.id);
    const anyArchived = notesSnapshot.some((n) => n.isArchived);
    notesSnapshot.forEach((n) => {
      toggleArchive(n.id);
      if (!n.isArchived) {
        void cancelNotification(n.id);
      } else if (n.reminder && !n.reminderFired) {
        void scheduleNotification({ ...n, isArchived: false });
      }
    });
    showToast({
      message: anyArchived ? `${count} note${count > 1 ? 's' : ''} restored` : `${count} note${count > 1 ? 's' : ''} archived`,
      action: {
        label: 'Undo',
        onClick: () => {
          ids.forEach((id) => {
            toggleArchive(id);
            const latest = useStore.getState().notes.find((n) => n.id === id);
            if (latest?.isArchived) {
              void cancelNotification(id);
            } else if (latest?.reminder && !latest.reminderFired) {
              void scheduleNotification(latest);
            }
          });
        },
      },
      durationMs: 5000,
    });
    onClose();
  };

  const handleConfirmDelete = () => {
    setConfirmDeleteOpen(false);
    const notesToDelete = [...notes];
    notesToDelete.forEach((n) => {
      void cancelNotification(n.id);
      deleteNote(n.id);
    });
    onClose();
    showToast({
      message: count === 1 ? 'Note deleted' : `${count} notes deleted`,
      action: {
        label: 'Undo',
        onClick: () => {
          useStore.getState().restoreNotes(notesToDelete);
          notesToDelete.forEach((n) => {
            if (n.reminder && !n.reminderFired && !n.isArchived) {
              void scheduleNotification(n);
            }
          });
        },
      },
      durationMs: 5000,
    });
  };

  // Pin state: all pinned, none pinned, or mixed
  const allPinned = notes.every((n) => n.isPinned);
  const anyArchived = notes.some((n) => n.isArchived);

  const btnClass = 'rounded-xl p-2 hover:bg-surface-hover transition-all duration-100 active:scale-95';

  return (
    <>
      <div className="fixed top-0 left-0 right-0 z-50 flex h-14 items-center gap-1.5 bg-surface border-x-0 border-t-0 border-b border-accent/25 px-2 shadow-lg slide-up-enter">
        {/* Close */}
        <button
          onClick={onClose}
          className={cn(btnClass, 'text-muted hover:text-foreground')}
          aria-label="Deselect"
        >
          <X size={20} />
        </button>

        {/* Count badge */}
        <span className="text-sm font-semibold text-accent min-w-[20px] text-center">
          {count}
        </span>

        {/* Prominent Folder Selector */}
        <FolderSelect
          value={currentFolder}
          onChange={handleFolderChange}
          isMixed={isMixedFolder}
          expand
          className="max-w-[160px] sm:max-w-[200px]"
        />

        {/* Flexible Spacer */}
        <div className="flex-1 min-w-1" />

        {/* Color picker */}
        <Popover.Root>
          <Popover.Trigger asChild>
            <button className={cn(btnClass, 'text-muted hover:text-foreground')} title="Color">
              <Palette size={19} />
            </button>
          </Popover.Trigger>
          <Popover.Portal>
            <Popover.Content
              className="z-[70] rounded-2xl p-3 shadow-xl fade-in menu-surface"
              sideOffset={8}
              align="center"
            >
              <div className="grid grid-cols-4 gap-2">
                {COLORS.map((c) => (
                  <button
                    key={c.key}
                    onClick={() => handleColorChange(c.key)}
                    className={cn(
                      'h-9 w-9 rounded-full border-2 transition-transform hover:scale-110 shadow-md flex items-center justify-center relative',
                      `note-${c.key}`,
                      currentColor === c.key
                        ? 'ring-2 ring-white scale-105 z-10'
                        : 'opacity-85 hover:opacity-100',
                    )}
                    style={{
                      backgroundColor: 'var(--note-bg)',
                      borderColor: PREVIEW_COLORS[c.key],
                    }}
                    title={c.label}
                  >
                    {currentColor === c.key && (
                      <Check size={14} className="text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.6)]" />
                    )}
                  </button>
                ))}
              </div>
              <Popover.Arrow className="fill-[var(--glass-border)]" />
            </Popover.Content>
          </Popover.Portal>
        </Popover.Root>

        {/* Pin / Unpin */}
        <button
          onClick={handlePin}
          className={cn(btnClass, allPinned ? 'text-accent' : 'text-muted hover:text-foreground')}
          title={allPinned ? 'Unpin' : 'Pin'}
        >
          <Pin size={19} className={allPinned ? 'fill-accent' : ''} />
        </button>

        {/* Archive / Unarchive */}
        <button
          onClick={handleArchive}
          className={cn(btnClass, 'text-muted hover:text-foreground')}
          title={anyArchived ? 'Unarchive' : 'Archive'}
        >
          {anyArchived ? <ArchiveRestore size={19} /> : <Archive size={19} />}
        </button>

        {/* Delete button opens confirmation dialog */}
        <button
          onClick={() => setConfirmDeleteOpen(true)}
          className={cn(btnClass, 'text-red-400 hover:text-red-300')}
          title="Delete"
        >
          <Trash2 size={19} />
        </button>
      </div>

      {/* Delete Confirmation Dialog */}
      <ConfirmDeleteDialog
        open={confirmDeleteOpen}
        onOpenChange={setConfirmDeleteOpen}
        count={count}
        onConfirm={handleConfirmDelete}
      />
    </>
  );
}
