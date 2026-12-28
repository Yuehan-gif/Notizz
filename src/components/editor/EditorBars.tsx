'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { Editor } from '@tiptap/react';
import {
  Bold, Italic, Underline as UnderlineIcon, List, ListChecks, ListOrdered, ArrowLeft, Undo2, Redo2,
} from 'lucide-react';
import { useT } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import FolderSelect from './FolderSelect';
import NoteMenu, { type NoteMenuProps } from './NoteMenu';
import ReminderPopover from './ReminderPopover';

const ToolBtn = ({
  active,
  onClick,
  children,
  label,
  disabled,
  className,
}: {
  active?: boolean;
  onClick: () => void;
  children: React.ReactNode;
  label: string;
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
          : 'text-foreground/70 hover:bg-foreground/5 hover:text-foreground',
      className,
    )}
    aria-label={label}
    title={label}
  >
    {children}
  </button>
);

interface EditorTopBarProps extends Omit<NoteMenuProps, 'onReminder'> {
  folder: string;
  onFolderChange: (folder: string) => void;
  reminder: number | null;
  onReminderChange: (reminder: number | null) => void;
  onClose: () => void;
}

export function EditorTopBar({
  folder, onFolderChange, reminder, onReminderChange, onClose, ...menu
}: EditorTopBarProps) {
  const t = useT();
  const reminderRef = useRef<HTMLButtonElement>(null);
  return (
    <div className="flex shrink-0 items-center gap-1 bg-[var(--editor-bg)] px-2 pb-1 pt-[calc(0.375rem+var(--safe-top))] md:pt-1.5">
      <ToolBtn onClick={onClose} label={t('Back')} className="w-11 shrink-0">
        <ArrowLeft size={21} />
      </ToolBtn>
      <FolderSelect value={folder} onChange={onFolderChange} className="max-w-[220px]" />
      <div className="min-w-1 flex-1" />
      <ReminderPopover reminder={reminder} onChange={onReminderChange} triggerRef={reminderRef} />
      {/* After the menu has closed, otherwise it takes the popover down with it */}
      <NoteMenu {...menu} onReminder={() => setTimeout(() => reminderRef.current?.click(), 160)} />
    </div>
  );
}

interface EditorBottomBarProps {
  editor: Editor | null;
  /** The cursor is in the text */
  isVisible: boolean;
}

export function EditorBottomBar({ editor, isVisible }: EditorBottomBarProps) {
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
    <div
      className={cn(
        'grid transition-[grid-template-rows,opacity] duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)]',
        isVisible ? 'grid-rows-[1fr]' : 'grid-rows-[0fr] opacity-0',
      )}
      inert={!isVisible}
      // Tapping a tool must not take the cursor out of the text
      onMouseDown={(e) => e.preventDefault()}
    >
    <div className="min-h-0 overflow-hidden">
    <div className="flex items-center justify-center gap-0.5 sm:gap-1.5 bg-[var(--editor-bg)] border-t border-border px-1.5 sm:px-2 pt-1 pb-[calc(0.25rem+var(--safe-bottom))] md:pb-1 shrink-0">
      {/* Text formatting */}
      <div className="flex max-w-[150px] flex-[3] items-center">
        <ToolBtn active={editor.isActive('bold')} onClick={() => editor.chain().focus().toggleBold().run()} label={t('Bold')} className="flex-1">
          <Bold size={20} />
        </ToolBtn>
        <ToolBtn active={editor.isActive('italic')} onClick={() => editor.chain().focus().toggleItalic().run()} label={t('Italic')} className="flex-1">
          <Italic size={20} />
        </ToolBtn>
        <ToolBtn active={editor.isActive('underline')} onClick={() => editor.chain().focus().toggleUnderline().run()} label={t('Underline')} className="flex-1">
          <UnderlineIcon size={20} />
        </ToolBtn>
      </div>

      <div className="h-4 w-px shrink-0 bg-border" />

      {/* List types */}
      <div className="flex max-w-[150px] flex-[3] items-center">
        <ToolBtn active={editor.isActive('taskList')} onClick={() => editor.chain().focus().toggleTaskList().run()} label={t('Checklist')} className="flex-1">
          <ListChecks size={20} />
        </ToolBtn>
        <ToolBtn active={editor.isActive('bulletList')} onClick={() => editor.chain().focus().toggleBulletList().run()} label={t('Bullet list')} className="flex-1">
          <List size={20} />
        </ToolBtn>
        <ToolBtn active={editor.isActive('orderedList')} onClick={() => editor.chain().focus().toggleOrderedList().run()} label={t('Numbered list')} className="flex-1">
          <ListOrdered size={20} />
        </ToolBtn>
      </div>

      <div className="h-4 w-px shrink-0 bg-border" />

      {/* Undo / Redo */}
      <div className="flex max-w-[100px] flex-[2] items-center">
        <ToolBtn onClick={handleUndo} disabled={!editor.can().undo()} label={t('Undo')} className="flex-1">
          <Undo2 size={20} />
        </ToolBtn>
        <ToolBtn onClick={handleRedo} disabled={!editor.can().redo()} label={t('Redo')} className="flex-1">
          <Redo2 size={20} />
        </ToolBtn>
      </div>
    </div>
    </div>
    </div>
  );
}
