'use client';

import { useState, useEffect, useCallback } from 'react';
import { Editor } from '@tiptap/react';
import {
  Bold, Italic, Underline as UnderlineIcon,
  List, ListChecks, ListOrdered, Pin, Eye, EyeOff,
  Archive, ArchiveRestore, Trash2, ArrowLeft, Undo2, Redo2, RotateCcw,
} from 'lucide-react';
import { useT } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import ColorPicker from './ColorPicker';
import FolderSelect from './FolderSelect';
import ReminderPopover from './ReminderPopover';

const ToolBtn = ({
  active,
  onClick,
  children,
  label,
  danger,
  disabled,
  className,
}: {
  active?: boolean;
  onClick: () => void;
  children: React.ReactNode;
  label: string;
  danger?: boolean;
  disabled?: boolean;
  className?: string;
}) => (
  <button
    onClick={onClick}
    disabled={disabled}
    className={cn(
      'grid h-11 place-items-center rounded-full transition-all duration-150 active:scale-110',
      disabled
        ? 'text-foreground/70 cursor-not-allowed opacity-35'
        : active
          ? 'tool-active text-accent'
          : danger
            ? 'text-danger hover:bg-danger/10'
            : 'text-foreground/70 hover:bg-foreground/5 hover:text-foreground',
      className,
    )}
    aria-label={label}
    title={label}
  >
    {children}
  </button>
);

interface EditorTopBarProps {
  color: string;
  onColorChange: (color: string) => void;
  isPinned: boolean;
  isArchived: boolean;
  folder: string;
  reminder: number | null;
  onReminderChange: (reminder: number | null) => void;
  onTogglePin: () => void;
  onToggleArchive: () => void;
  onDelete: () => void;
  onFolderChange: (folder: string) => void;
  onClose: () => void;
}

export function EditorTopBar({
  color,
  onColorChange,
  isPinned,
  isArchived,
  folder,
  reminder,
  onReminderChange,
  onTogglePin,
  onToggleArchive,
  onDelete,
  onFolderChange,
  onClose,
}: EditorTopBarProps) {
  const t = useT();
  return (
      <div className="flex items-center sm:gap-1 bg-[var(--editor-bg)] border-b border-border px-2 pt-[calc(0.25rem+var(--safe-top))] pb-1 md:pt-1 shrink-0">
        {/* Left group: Back, Reminder, Folder */}
        <ToolBtn onClick={onClose} label={t('Back')} className="w-9 shrink-0 sm:w-11">
          <ArrowLeft size={19} />
        </ToolBtn>

        <ReminderPopover
          reminder={reminder}
          onChange={onReminderChange}
          className="shrink-0"
        />

        <FolderSelect
          value={folder}
          onChange={onFolderChange}
          className="mx-0.5 max-w-[220px]"
        />

        {/* Flexible spacer */}
        <div className="flex-1 min-w-1" />

        {/* Right group: Color, Pin, Archive, Delete (exact match with NoteActionBar) */}
        <ColorPicker value={color} onChange={onColorChange} className="shrink-0" />

        <ToolBtn active={isPinned} onClick={onTogglePin} label={isPinned ? t('Unpin') : t('Pin')} className="w-9 shrink-0 sm:w-11">
          <Pin size={19} className={isPinned ? 'fill-accent' : ''} />
        </ToolBtn>

        <ToolBtn active={isArchived} onClick={onToggleArchive} label={isArchived ? t('Move out of archive') : t('Move to archive')} className="w-9 shrink-0 sm:w-11">
          {isArchived ? <ArchiveRestore size={19} /> : <Archive size={19} />}
        </ToolBtn>

        <ToolBtn onClick={onDelete} label={t('Delete')} danger className="w-9 shrink-0 sm:w-11">
          <Trash2 size={19} />
        </ToolBtn>
      </div>

  );
}

interface EditorBottomBarProps {
  editor: Editor | null;
  showCheckedItems: boolean;
  hasCheckedItems: boolean;
  onToggleShowChecked: () => void;
  onUncheckAll: () => void;
}

export function EditorBottomBar({
  editor,
  showCheckedItems,
  hasCheckedItems,
  onToggleShowChecked,
  onUncheckAll,
}: EditorBottomBarProps) {
  const t = useT();
  // Force re-render when editor transaction fires so formatting and
  // undo/redo disabled states update reactively
  const [, setTick] = useState(0);

  useEffect(() => {
    if (!editor) return;
    const handler = () => setTick((t) => t + 1);
    editor.on('transaction', handler);
    return () => { editor.off('transaction', handler); };
  }, [editor]);

  // Undo/Redo handlers: do NOT call .focus() to avoid keyboard popup on mobile
  const handleUndo = useCallback(() => {
    if (!editor) return;
    editor.chain().undo().run();
  }, [editor]);

  const handleRedo = useCallback(() => {
    if (!editor) return;
    editor.chain().redo().run();
  }, [editor]);

  if (!editor) return null;

  return (
    <div className="flex items-center justify-center gap-0.5 sm:gap-1.5 bg-[var(--editor-bg)] border-t border-border px-1.5 sm:px-2 pt-1 pb-[calc(0.25rem+var(--safe-bottom))] md:pb-1 shrink-0">
      {/* Text formatting */}
      <div className="flex max-w-[132px] flex-[3] items-center">
        <ToolBtn active={editor.isActive('bold')} onClick={() => editor.chain().focus().toggleBold().run()} label={t('Bold')} className="flex-1">
          <Bold size={18} />
        </ToolBtn>
        <ToolBtn active={editor.isActive('italic')} onClick={() => editor.chain().focus().toggleItalic().run()} label={t('Italic')} className="flex-1">
          <Italic size={18} />
        </ToolBtn>
        <ToolBtn active={editor.isActive('underline')} onClick={() => editor.chain().focus().toggleUnderline().run()} label={t('Underline')} className="flex-1">
          <UnderlineIcon size={18} />
        </ToolBtn>
      </div>

      <div className="h-4 w-px shrink-0 bg-border" />

      {/* List types */}
      <div className="flex max-w-[132px] flex-[3] items-center">
        <ToolBtn active={editor.isActive('taskList')} onClick={() => editor.chain().focus().toggleTaskList().run()} label={t('Checklist')} className="flex-1">
          <ListChecks size={18} />
        </ToolBtn>
        <ToolBtn active={editor.isActive('bulletList')} onClick={() => editor.chain().focus().toggleBulletList().run()} label={t('Bullet list')} className="flex-1">
          <List size={18} />
        </ToolBtn>
        <ToolBtn active={editor.isActive('orderedList')} onClick={() => editor.chain().focus().toggleOrderedList().run()} label={t('Numbered list')} className="flex-1">
          <ListOrdered size={18} />
        </ToolBtn>
      </div>

      <div className="h-4 w-px shrink-0 bg-border" />

      {/* Checked items tools */}
      <div className="flex max-w-[88px] flex-[2] items-center">
        <ToolBtn
          active={!showCheckedItems}
          onClick={onToggleShowChecked}
          label={showCheckedItems ? t('Hide checked items') : t('Show checked items')}
          className="flex-1"
        >
          {showCheckedItems ? <Eye size={18} /> : <EyeOff size={18} />}
        </ToolBtn>

        <ToolBtn
          onClick={onUncheckAll}
          disabled={!hasCheckedItems}
          label={t('Uncheck all')}
          className="flex-1"
        >
          <RotateCcw size={18} />
        </ToolBtn>
      </div>

      <div className="h-4 w-px shrink-0 bg-border" />

      {/* Undo / Redo */}
      <div className="flex max-w-[88px] flex-[2] items-center">
        <ToolBtn onClick={handleUndo} disabled={!editor.can().undo()} label={t('Undo')} className="flex-1">
          <Undo2 size={18} />
        </ToolBtn>
        <ToolBtn onClick={handleRedo} disabled={!editor.can().redo()} label={t('Redo')} className="flex-1">
          <Redo2 size={18} />
        </ToolBtn>
      </div>
    </div>
  );
}
