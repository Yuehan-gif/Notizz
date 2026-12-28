'use client';

import * as Popover from '@radix-ui/react-popover';
import { Archive, ArchiveRestore, Palette, Pin, Trash2, X } from 'lucide-react';
import FolderSelect from '@/components/editor/FolderSelect';
import { archiveNotes, trashNotes } from '@/lib/noteActions';
import { cn } from '@/lib/utils';
import { useStore, type Note } from '@/store/useStore';
import ColorGrid from './ColorGrid';

interface NoteActionBarProps {
  notes: Note[];
  onClose: () => void;
}

const btnClass = 'rounded-xl p-2 hover:bg-surface-hover transition-all duration-100 active:scale-95';

export default function NoteActionBar({ notes, onClose }: NoteActionBarProps) {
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
    <div className="fixed top-0 left-0 right-0 z-50 flex h-14 items-center gap-1.5 bg-surface border-x-0 border-t-0 border-b border-accent/25 px-2 shadow-lg slide-up-enter">
      <button onClick={onClose} className={cn(btnClass, 'text-muted hover:text-foreground')} aria-label="Auswahl aufheben">
        <X size={20} />
      </button>
      <span className="text-sm font-semibold text-accent min-w-[20px] text-center">{notes.length}</span>

      <FolderSelect
        value={isMixedFolder ? '' : first.folder}
        onChange={(folder) => ids.forEach((id) => updateNote(id, { folder }))}
        isMixed={isMixedFolder}
        expand
        className="max-w-[160px] sm:max-w-[200px]"
      />
      <div className="flex-1 min-w-1" />

      <Popover.Root>
        <Popover.Trigger asChild>
          <button className={cn(btnClass, 'text-muted hover:text-foreground')} aria-label="Farbe" title="Farbe">
            <Palette size={19} />
          </button>
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Content className="z-[70] rounded-2xl p-3 shadow-xl fade-in menu-surface" sideOffset={8} collisionPadding={8}>
            <ColorGrid value={sharedColor} onChange={(color) => ids.forEach((id) => updateNote(id, { color }))} />
            <Popover.Arrow className="fill-[var(--glass-border)]" />
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>

      <button
        onClick={closeAfter(() => notes.filter((n) => n.isPinned === allPinned).forEach((n) => togglePin(n.id)))}
        className={cn(btnClass, allPinned ? 'text-accent' : 'text-muted hover:text-foreground')}
        aria-label={allPinned ? 'Lösen' : 'Anpinnen'}
        title={allPinned ? 'Lösen' : 'Anpinnen'}
      >
        <Pin size={19} className={allPinned ? 'fill-accent' : ''} />
      </button>
      <button
        onClick={closeAfter(() => archiveNotes(ids, !anyArchived))}
        className={cn(btnClass, 'text-muted hover:text-foreground')}
        aria-label={anyArchived ? 'Aus dem Archiv holen' : 'Archivieren'}
        title={anyArchived ? 'Aus dem Archiv holen' : 'Archivieren'}
      >
        {anyArchived ? <ArchiveRestore size={19} /> : <Archive size={19} />}
      </button>
      <button
        onClick={closeAfter(() => trashNotes(ids))}
        className={cn(btnClass, 'text-red-400 hover:text-red-300')}
        aria-label="Löschen"
        title="Löschen"
      >
        <Trash2 size={19} />
      </button>
    </div>
  );
}
