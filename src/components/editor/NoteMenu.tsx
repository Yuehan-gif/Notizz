'use client';

import { useState } from 'react';
import * as Popover from '@radix-ui/react-popover';
import {
  Archive, ArchiveRestore, Bell, Eye, EyeOff, MoreVertical, Pin, PinOff, RotateCcw, Trash2, type LucideIcon,
} from 'lucide-react';
import ColorGrid from '@/components/notes/ColorGrid';
import { useT } from '@/lib/i18n';
import { cn } from '@/lib/utils';

export interface NoteMenuProps {
  color: string;
  onColorChange: (color: string) => void;
  isPinned: boolean;
  onTogglePin: () => void;
  isArchived: boolean;
  onToggleArchive: () => void;
  onReminder: () => void;
  onDelete: () => void;
  hasCheckedItems: boolean;
  showCheckedItems: boolean;
  onToggleShowChecked: () => void;
  onUncheckAll: () => void;
}

/** Everything about a note that is not writing */
export default function NoteMenu(props: NoteMenuProps) {
  const t = useT();
  const [open, setOpen] = useState(false);

  const row = (Icon: LucideIcon, label: string, action: () => void, danger = false) => (
    <button
      type="button"
      onClick={() => {
        setOpen(false);
        action();
      }}
      className={cn(
        'flex h-11 w-full items-center gap-3 rounded-full px-3.5 text-left text-[15px] transition-colors',
        danger ? 'text-danger hover:bg-danger/10 active:bg-danger/10' : 'hover:bg-surface-hover active:bg-surface-hover',
      )}
    >
      <Icon size={19} className="shrink-0" />
      {label}
    </button>
  );

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <button
          type="button"
          className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-foreground/70 transition-all duration-150 hover:bg-foreground/5 active:scale-110"
          aria-label={t('Options')}
        >
          <MoreVertical size={21} strokeWidth={2.5} />
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          className="menu-surface menu-pop soft-menu z-[70] w-[16.5rem] max-w-[calc(100vw-1rem)] p-2 shadow-xl outline-none"
          sideOffset={4}
          collisionPadding={8}
          align="end"
          onOpenAutoFocus={(e) => e.preventDefault()}
          onCloseAutoFocus={(e) => e.preventDefault()}
        >
          <div className="flex justify-center pb-1.5">
            <ColorGrid value={props.color} onChange={props.onColorChange} />
          </div>
          {row(props.isPinned ? PinOff : Pin, props.isPinned ? t('Unpin') : t('Pin'), props.onTogglePin)}
          {row(Bell, t('Reminder'), props.onReminder)}
          {(props.hasCheckedItems || !props.showCheckedItems) && row(
            props.showCheckedItems ? EyeOff : Eye,
            props.showCheckedItems ? t('Hide checked items') : t('Show checked items'),
            props.onToggleShowChecked,
          )}
          {props.hasCheckedItems && row(RotateCcw, t('Uncheck all'), props.onUncheckAll)}
          {row(
            props.isArchived ? ArchiveRestore : Archive,
            props.isArchived ? t('Move out of archive') : t('Move to archive'),
            props.onToggleArchive,
          )}
          {row(Trash2, t('Delete'), props.onDelete, true)}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
