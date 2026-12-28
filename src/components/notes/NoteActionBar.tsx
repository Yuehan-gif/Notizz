'use client';

import * as Popover from '@radix-ui/react-popover';
import { Archive, ArchiveRestore, Palette, Pin, Trash2, X } from 'lucide-react';
import FolderSelect from '@/components/editor/FolderSelect';
import { useT } from '@/lib/i18n';
import { archiveNotes, trashNotes } from '@/lib/noteActions';
import { cn } from '@/lib/utils';
import { useStore, type Note } from '@/store/useStore';
import ColorGrid from './ColorGrid';

interface NoteActionBarProps {
  notes: Note[];
  onClose: () => void;
}

const btnClass = 'grid h-11 w-9 sm:w-11 shrink-0 place-items-center rounded-full hover:bg-surface-hover transition-all duration-150 active:scale-110';

export default function NoteActionBar({ notes, onClose }: NoteActionBarProps) {
  const t = useT();
  const updateNote = useStore((s) => s.updateNote);
  const togglePin = useStore((s) => s.togglePin);

  const ids = notes.map((n) => n.id);
  const [first] = notes;
  const isMixedFolder = notes.some((n) => n.folder !== first.folder);
  const sharedColor = notes.every((n) => n.color === first.color) ? first.color : null;
  const allPinned = notes.every((n) => n.isPinned);
  const anyArchived = notes.some((n) => n.isArchived);

  const closeAfter = (action: () => void) => () => {
    action();
    onClose();
  };

  return (
    <div className="fixed top-0 left-0 right-0 z-50 flex top-bar items-center gap-0.5 bg-background border-b border-border px-2 fade-in">
      <button onClick={onClose} className={cn(btnClass, 'text-muted hover:text-foreground')} aria-label={t('Clear selection')}>
        <X size={20} />
      </button>
      <span className="mr-1.5 min-w-5 text-center text-base font-semibold tabular-nums">{notes.length}</span>

      <FolderSelect
        value={isMixedFolder ? '' : first.folder}
        onChange={(folder) => ids.forEach((id) => updateNote(id, { folder }))}
        isMixed={isMixedFolder}
        className="max-w-[220px]"
      />
      <div className="flex-1 min-w-1" />

      <Popover.Root>
        <Popover.Trigger asChild>
          <button className={cn(btnClass, 'text-muted hover:text-foreground')} aria-label={t('Color')} title={t('Color')}>
            <Palette size={19} />
          </button>
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Content className="z-[70] rounded-3xl p-2 shadow-xl fade-in menu-surface" sideOffset={8} collisionPadding={8}>
            <ColorGrid value={sharedColor} onChange={(color) => ids.forEach((id) => updateNote(id, { color }))} />
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>

      <button
        onClick={closeAfter(() => notes.filter((n) => n.isPinned === allPinned).forEach((n) => togglePin(n.id)))}
        className={cn(btnClass, allPinned ? 'text-accent' : 'text-muted hover:text-foreground')}
        aria-label={allPinned ? t('Unpin') : t('Pin')}
        title={allPinned ? t('Unpin') : t('Pin')}
      >
        <Pin size={19} className={allPinned ? 'fill-accent' : ''} />
      </button>
      <button
        onClick={closeAfter(() => archiveNotes(ids, !anyArchived))}
        className={cn(btnClass, 'text-muted hover:text-foreground')}
        aria-label={anyArchived ? t('Move out of archive') : t('Move to archive')}
        title={anyArchived ? t('Move out of archive') : t('Move to archive')}
      >
        {anyArchived ? <ArchiveRestore size={19} /> : <Archive size={19} />}
      </button>
      <button
        onClick={closeAfter(() => trashNotes(ids))}
        className={cn(btnClass, 'text-danger')}
        aria-label={t('Delete')}
        title={t('Delete')}
      >
        <Trash2 size={19} />
      </button>
    </div>
  );
}
