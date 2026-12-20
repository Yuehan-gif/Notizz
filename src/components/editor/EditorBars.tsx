'use client';

import { useState, useEffect, useCallback } from 'react';
import { Editor } from '@tiptap/react';
import {
  Bold, Italic, Underline as UnderlineIcon,
  List, ListChecks, ListOrdered, Pin, Eye, EyeOff,
  Archive, ArchiveRestore, Trash2, ArrowLeft, Undo2, Redo2, RotateCcw,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import ColorPicker from './ColorPicker';
import FolderSelect from './FolderSelect';
import ReminderPopover from './ReminderPopover';
import ConfirmDeleteDialog from '@/components/ui/ConfirmDeleteDialog';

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
      'rounded-xl p-2 transition-all duration-100 active:scale-95 shrink-0',
      disabled
        ? 'text-muted/50 cursor-not-allowed opacity-50'
        : active
          ? 'bg-accent/15 text-accent shadow-[inset_0_1px_0_rgba(255,255,255,0.1),_0_2px_4px_rgba(0,0,0,0.15)] border border-accent/20'
          : danger
            ? 'text-red-400 border border-transparent hover:bg-red-500/15 hover:text-red-300'
            : 'text-muted border border-transparent hover:bg-surface-hover hover:text-foreground',
      className,
    )}
    aria-label={label}
    title={label}
  >
    {children}
  </button>
);

interface EditorTopBarProps {
  editor: Editor | null;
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
  editor,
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
  // Force re-render when editor transaction fires so undo/redo disabled
  // state updates reactively
  const [, setTick] = useState(0);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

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

  const handleConfirmDelete = useCallback(() => {
    setConfirmDeleteOpen(false);
    onDelete();
  }, [onDelete]);

  return (
    <>
      <div className="flex items-center gap-0.5 sm:gap-1 bg-surface border-x-0 border-t-0 border-b border-border/30 px-1.5 sm:px-2 py-1.5 shrink-0 shadow-down-md">
        {/* Left group: Back, Reminder, Folder */}
        <ToolBtn onClick={onClose} label="Back" className="p-1.5 sm:p-2">
          <ArrowLeft size={18} />
        </ToolBtn>

        <ReminderPopover
          reminder={reminder}
          onChange={onReminderChange}
          className="p-1.5 sm:p-2 shrink-0"
        />

        <FolderSelect
          value={folder}
          onChange={onFolderChange}
          expand
          className="min-w-0 max-w-[140px] sm:max-w-[180px]"
        />

        {/* Flexible spacer */}
        <div className="flex-1 min-w-1" />

        {/* Center/Right group: Undo, Redo, Color, Pin, Archive, Delete (mirrors NoteActionBar) */}
        <ToolBtn onClick={handleUndo} disabled={!editor || !editor.can().undo()} label="Undo" className="p-1.5 sm:p-2">
          <Undo2 size={16} />
        </ToolBtn>
        <ToolBtn onClick={handleRedo} disabled={!editor || !editor.can().redo()} label="Redo" className="p-1.5 sm:p-2">
          <Redo2 size={16} />
        </ToolBtn>

        <ColorPicker value={color} onChange={onColorChange} className="p-1.5 sm:p-2 shrink-0" />

        <ToolBtn active={isPinned} onClick={onTogglePin} label={isPinned ? 'Unpin' : 'Pin'} className="p-1.5 sm:p-2">
          <Pin size={17} className={isPinned ? 'fill-accent' : ''} />
        </ToolBtn>

        <ToolBtn active={isArchived} onClick={onToggleArchive} label={isArchived ? 'Unarchive' : 'Archive'} className="p-1.5 sm:p-2">
          {isArchived ? <ArchiveRestore size={17} /> : <Archive size={17} />}
        </ToolBtn>

        <ToolBtn onClick={() => setConfirmDeleteOpen(true)} label="Delete permanently" danger className="p-1.5 sm:p-2">
          <Trash2 size={17} />
        </ToolBtn>
      </div>

      <ConfirmDeleteDialog
        open={confirmDeleteOpen}
        onOpenChange={setConfirmDeleteOpen}
        count={1}
        onConfirm={handleConfirmDelete}
      />
    </>
  );
}

interface EditorBottomBarProps {
  editor: Editor | null;
  showCheckedItems: boolean;
  hasCheckedItems: boolean;
  hasTaskList: boolean;
  onToggleShowChecked: () => void;
  onUncheckAll: () => void;
}

export function EditorBottomBar({
  editor,
  showCheckedItems,
  hasCheckedItems,
  hasTaskList,
  onToggleShowChecked,
  onUncheckAll,
}: EditorBottomBarProps) {
  // Force re-render when editor transaction fires so formatting state
  // updates reactively
  const [, setTick] = useState(0);

  useEffect(() => {
    if (!editor) return;
    const handler = () => setTick((t) => t + 1);
    editor.on('transaction', handler);
    return () => { editor.off('transaction', handler); };
  }, [editor]);

  if (!editor) return null;

  return (
    <div className="flex items-center justify-center bg-surface border-x-0 border-b-0 border-t border-border/30 px-2 py-1.5 shrink-0 shadow-up-md">
      {/* Text formatting */}
      <div className="flex items-center gap-0.5">
        <ToolBtn active={editor.isActive('bold')} onClick={() => editor.chain().focus().toggleBold().run()} label="Bold">
          <Bold size={16} />
        </ToolBtn>
        <ToolBtn active={editor.isActive('italic')} onClick={() => editor.chain().focus().toggleItalic().run()} label="Italic">
          <Italic size={16} />
        </ToolBtn>
        <ToolBtn active={editor.isActive('underline')} onClick={() => editor.chain().focus().toggleUnderline().run()} label="Underline">
          <UnderlineIcon size={16} />
        </ToolBtn>
      </div>

      <div className="mx-1 h-1.5 w-1.5 rounded-full bg-muted/40 flex-shrink-0" />

      {/* List types */}
      <div className="flex items-center gap-0.5">
        <ToolBtn active={editor.isActive('taskList')} onClick={() => editor.chain().focus().toggleTaskList().run()} label="Toggle checklist">
          <ListChecks size={16} />
        </ToolBtn>
        <ToolBtn active={editor.isActive('bulletList')} onClick={() => editor.chain().focus().toggleBulletList().run()} label="Toggle bullet list">
          <List size={16} />
        </ToolBtn>
        <ToolBtn active={editor.isActive('orderedList')} onClick={() => editor.chain().focus().toggleOrderedList().run()} label="Toggle numbered list">
          <ListOrdered size={16} />
        </ToolBtn>
      </div>

      <div className="mx-1 h-1.5 w-1.5 rounded-full bg-muted/40 flex-shrink-0" />

      {/* Checked items tools */}
      <div className="flex items-center gap-0.5">
        <ToolBtn
          active={!showCheckedItems && hasTaskList}
          onClick={onToggleShowChecked}
          disabled={!hasCheckedItems}
          label={showCheckedItems ? 'Hide checked items' : 'Show checked items'}
        >
          {showCheckedItems ? <Eye size={16} /> : <EyeOff size={16} />}
        </ToolBtn>

        <ToolBtn
          onClick={onUncheckAll}
          disabled={!hasCheckedItems}
          label="Uncheck all"
        >
          <RotateCcw size={16} />
        </ToolBtn>
      </div>
    </div>
  );
}
