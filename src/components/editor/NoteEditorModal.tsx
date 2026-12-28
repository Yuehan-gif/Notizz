'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useEditor, EditorContent } from '@tiptap/react';
import * as Dialog from '@radix-ui/react-dialog';
import SaveErrorBanner from '@/components/ui/SaveErrorBanner';
import { useChecklistSort } from '@/hooks/useChecklistSort';
import { useLatest } from '@/hooks/useLatest';
import { useNoteAutosave } from '@/hooks/useNoteAutosave';
import { useSelectionAutoScroll } from '@/hooks/useSelectionAutoScroll';
import { registerBackHandler } from '@/lib/backHandler';
import { useT } from '@/lib/i18n';
import { HIDE_CHECKED_CLASS } from '@/lib/clipboard';
import { archiveNotes, trashNotes, updateReminders } from '@/lib/noteActions';
import { isEmptyNote } from '@/lib/noteText';
import { cn } from '@/lib/utils';
import { useStore } from '@/store/useStore';
import { syncWithNextcloud } from '@/utils/nextcloudSync';
import { EditorBottomBar, EditorTopBar } from './EditorBars';
import { editorExtensions, editorProps } from './editorConfig';
import SaveIndicator from './SaveIndicator';

/** Length of the close animations in globals.css */
const CLOSE_MS = 170;

interface NoteEditorModalProps {
  noteId: string;
  isNew?: boolean;
  sourceRect?: DOMRect | null;
  onClosing?: () => void;
  onClose: () => void;
}

export default function NoteEditorModal({ noteId, isNew, sourceRect, onClosing, onClose }: NoteEditorModalProps) {
  const t = useT();
  const liveNote = useStore((s) => s.notes.find((n) => n.id === noteId));
  // A deleted note stays on screen until the close animation is over
  const [lastNote, setLastNote] = useState(liveNote);
  if (liveNote && liveNote !== lastNote) setLastNote(liveNote);
  const note = liveNote ?? lastNote;

  const updateNote = useStore((s) => s.updateNote);
  const togglePin = useStore((s) => s.togglePin);
  const checkboxSortMode = useStore((s) => s.checkboxSortMode);

  const titleRef = useRef<HTMLTextAreaElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const scrollAreaRef = useRef<HTMLDivElement>(null);

  const { queue, save, isDirty } = useNoteAutosave(noteId);
  const [title, setTitle] = useState(note?.title ?? '');

  // Controlled auto-scroll during touch-based text selection
  useSelectionAutoScroll(scrollAreaRef);

  // Track whether the note is empty on close so we can auto-delete
  const isNewRef = useRef(isNew ?? false);

  // Close animation state
  const [isClosing, setIsClosing] = useState(false);
  const isClosingRef = useRef(false);

  // Where the note shrinks to on close. Null if there is no card to return to.
  const [closeRect, setCloseRect] = useState<DOMRect | null>(null);

  // Track visual viewport height for mobile keyboard handling
  const [viewportHeight, setViewportHeight] = useState<number | null>(() => {
    if (typeof window !== 'undefined' && window.visualViewport) {
      return window.visualViewport.height;
    }
    return null;
  });

  // ── Lock body scroll to prevent entire page from shifting ──
  useEffect(() => {
    const html = document.documentElement;
    const body = document.body;

    // Save current styles
    const prevHtmlOverflow = html.style.overflow;
    const prevBodyOverflow = body.style.overflow;
    const prevBodyPosition = body.style.position;
    const prevBodyTop = body.style.top;
    const prevBodyLeft = body.style.left;
    const prevBodyRight = body.style.right;

    // Lock body so the browser can't scroll the document when keyboard opens
    html.style.overflow = 'hidden';
    body.style.overflow = 'hidden';
    body.style.position = 'fixed';
    body.style.top = '0';
    body.style.left = '0';
    body.style.right = '0';

    return () => {
      html.style.overflow = prevHtmlOverflow;
      body.style.overflow = prevBodyOverflow;
      body.style.position = prevBodyPosition;
      body.style.top = prevBodyTop;
      body.style.left = prevBodyLeft;
      body.style.right = prevBodyRight;
    };
  }, []);

  const editor = useEditor({
    extensions: editorExtensions,
    editorProps,
    content: note?.content ?? '',
    immediatelyRender: false,
    onUpdate: ({ editor: ed }) => queue({ editor: ed }),
  });

  // Sync showCheckedItems class on the editor root
  const showCheckedItems = note?.showCheckedItems ?? true;
  useEffect(() => {
    if (!editor) return;
    const el = editor.view.dom;
    el.classList.toggle(HIDE_CHECKED_CLASS, !showCheckedItems);
  }, [editor, showCheckedItems]);

  // The tools are only there while writing. Reading and ticking off need the space.
  const [isWriting, setIsWriting] = useState(false);
  useEffect(() => {
    if (!editor) return;
    const show = () => setIsWriting(true);
    const hide = () => setIsWriting(false);
    editor.on('focus', show);
    editor.on('blur', hide);
    return () => {
      editor.off('focus', show);
      editor.off('blur', hide);
    };
  }, [editor]);

  useChecklistSort(editor, checkboxSortMode === 'move');

  // Auto-focus title for new notes
  useEffect(() => {
    if (isNewRef.current && titleRef.current) {
      titleRef.current.focus({ preventScroll: true });
    }
  }, []);

  // Auto-focus editor for new notes (open keyboard)
  useEffect(() => {
    if (isNewRef.current && editor) {
      setTimeout(() => {
        editor.commands.focus('start');
      }, 100);
    }
  }, [editor]);

  /** Play the close animation, then unmount. */
  const animateClose = useCallback((rect: DOMRect | null) => {
    isClosingRef.current = true;
    setCloseRect(rect);
    onClosing?.();
    setIsClosing(true);
    setTimeout(onClose, CLOSE_MS);
  }, [onClosing, onClose]);

  const handleClose = useCallback(() => {
    if (isClosingRef.current) return;
    save();

    const { notes, deleteNotes, showNextcloudSync, syncInterval, ncServerUrl, ncUsername, ncAppPassword, syncPaused } =
      useStore.getState();
    const current = notes.find((n) => n.id === noteId);
    if (current && isEmptyNote(current)) deleteNotes([noteId]);

    if (showNextcloudSync && syncInterval === 'onExit' && ncServerUrl && ncUsername && ncAppPassword && !syncPaused) {
      syncWithNextcloud().catch(() => {});
    }

    const card = document.querySelector(`[data-note-id="${noteId}"]`);
    animateClose(card?.getBoundingClientRect() ?? null);
  }, [noteId, save, animateClose]);

  // Android back button
  const handleCloseRef = useLatest(handleClose);
  useEffect(
    () => registerBackHandler(50, () => {
      handleCloseRef.current();
      return true;
    }),
    [handleCloseRef],
  );

  // ── Mobile keyboard: track visualViewport to keep bottom bar visible ──
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;

    const onViewportChange = () => {
      setViewportHeight(vv.height);
      // Counteract any viewport offset the browser applies
      if (containerRef.current && vv.offsetTop !== 0) {
        containerRef.current.style.top = `${vv.offsetTop}px`;
      } else if (containerRef.current) {
        containerRef.current.style.top = '0px';
      }
    };

    vv.addEventListener('resize', onViewportChange);
    vv.addEventListener('scroll', onViewportChange);
    return () => {
      vv.removeEventListener('resize', onViewportChange);
      vv.removeEventListener('scroll', onViewportChange);
    };
  }, []);

  const hasCheckedItems = !!note?.content.includes('data-checked="true"');

  const handleTitleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setTitle(e.target.value);
    queue({ title: e.target.value });
  };

  const handleTitleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        editor?.commands.focus('start');
      }
    },
    [editor],
  );

  const handleToggleShowChecked = useCallback(() => {
    if (!note) return;
    updateNote(noteId, { showCheckedItems: !note.showCheckedItems });
  }, [noteId, note, updateNote]);

  const handleUncheckAll = useCallback(() => {
    if (!editor) return;
    const { tr } = editor.state;
    let modified = false;

    editor.state.doc.descendants((node, pos) => {
      if (node.type.name === 'taskItem' && node.attrs.checked) {
        tr.setNodeMarkup(pos, undefined, { ...node.attrs, checked: false });
        modified = true;
      }
    });

    if (modified) {
      editor.view.dispatch(tr);
      save();
    }
  }, [editor, save]);

  const handleReminderChange = useCallback(
    (reminder: number | null) => {
      updateNote(noteId, { reminder, reminderFired: false });
      updateReminders([noteId]);
    },
    [noteId, updateNote]
  );

  const handleFolderChange = useCallback(
    (folder: string) => {
      updateNote(noteId, { folder });
    },
    [noteId, updateNote],
  );

  const handleColorChange = useCallback(
    (color: string) => {
      updateNote(noteId, { color });
    },
    [noteId, updateNote],
  );

  const handleDelete = () => {
    if (isClosingRef.current) return;
    save(); // so that undo brings back the very latest text
    trashNotes([noteId]);
    animateClose(null);
  };

  const handleToggleArchive = () => {
    if (isClosingRef.current || !note) return;
    save();
    archiveNotes([noteId], !note.isArchived);
    animateClose(null);
  };

  // The note is gone: deleted in another tab, or a reminder for a deleted note
  const isGone = !liveNote && !isClosing;
  useLayoutEffect(() => {
    if (isGone) onClose();
  }, [isGone, onClose]);

  if (!note) return null;

  const colorClass = `note-${note.color || 'default'}`;
  const bgStyle = note.color && note.color !== 'default' ? 'var(--note-bg)' : 'var(--bg)';

  // On phones the note grows out of its card and shrinks back into it. The
  // editor has its final size all along and is only clipped, which is cheap.
  const cardRect = isClosing ? closeRect : sourceRect;
  const hasFlip = !!cardRect && window.innerWidth < 768;
  const vw = document.documentElement.clientWidth;
  const flipVars = (hasFlip
    ? {
        '--flip-x': `${cardRect.left}px`,
        '--flip-y': `${cardRect.top}px`,
        '--flip-r': `${vw - cardRect.right}px`,
        '--flip-b': `${window.innerHeight - cardRect.bottom}px`,
      }
    : {}) as React.CSSProperties;

  // Inner content size: always fullscreen so text never reflows during animation
  const innerStyle: React.CSSProperties = hasFlip
    ? { width: '100%', height: `${viewportHeight ?? window.innerHeight}px` }
    : viewportHeight != null
      ? { height: `${viewportHeight}px`, maxHeight: `${viewportHeight}px` }
      : {};

  const hasTitle = title.trim().length > 0;

  return (
    <Dialog.Root open onOpenChange={(open) => { if (!open) handleClose(); }}>
      <Dialog.Portal>
        <Dialog.Overlay className={cn(
          'fixed inset-0 z-50 bg-black/40 md:backdrop-blur-md',
          isClosing ? 'note-editor-overlay-closing' : 'note-editor-overlay',
        )} />
        <Dialog.Content
          className={cn(
            colorClass,
            'fixed inset-x-0 top-0 bottom-0 z-50 overflow-hidden',
            hasFlip
              ? (isClosing ? 'note-editor-collapse-flip' : 'note-editor-expand-flip')
              : (isClosing ? 'note-editor-collapse' : 'note-editor-expand'),
            'md:inset-6 md:rounded-3xl card-3d md:shadow-2xl',
          )}
          style={{ background: bgStyle, '--editor-bg': bgStyle, ...flipVars } as React.CSSProperties}
          data-note-editor
          onOpenAutoFocus={(e) => e.preventDefault()}
          // Tapping a toast must not close the note
          onInteractOutside={(e) => {
            if ((e.target as Element).closest('[data-toast]')) e.preventDefault();
          }}
        >
          <Dialog.Title className="sr-only">{t('Edit note')}</Dialog.Title>
          <Dialog.Description className="sr-only">{t('Edit the title and content of the note')}</Dialog.Description>

          {/* Inner content wrapper — always fullscreen-sized so text stays at normal size.
              The outer container clips it with an animated clip-path. */}
          <div
            ref={containerRef}
            className={cn(
              'flex flex-col',
              hasFlip
                ? cn('absolute top-0 left-0', isClosing ? 'note-flip-content-out' : 'note-flip-content-in')
                : 'h-full w-full',
            )}
            style={innerStyle}
          >
            {/* Top bar — present during open animation; disappears immediately when close starts */}
            <div className={cn(
              'shrink-0 sticky top-0 z-10',
              isClosing && 'note-topbar-hidden',
            )}>
              <EditorTopBar
                color={note.color}
                onColorChange={handleColorChange}
                isPinned={note.isPinned}
                isArchived={note.isArchived}
                folder={note.folder}
                reminder={note.reminder}
                onReminderChange={handleReminderChange}
                onTogglePin={() => togglePin(noteId)}
                onToggleArchive={handleToggleArchive}
                onDelete={handleDelete}
                onFolderChange={handleFolderChange}
                hasCheckedItems={hasCheckedItems}
                showCheckedItems={note.showCheckedItems}
                onToggleShowChecked={handleToggleShowChecked}
                onUncheckAll={handleUncheckAll}
                onClose={handleClose}
              />
            </div>

            {!isClosing && <SaveErrorBanner />}

            {/* Scrollable editor area */}
            <div
              ref={scrollAreaRef}
              className="flex-1 overflow-x-hidden overflow-y-auto min-h-0 px-4 md:px-6 cursor-text"
              onClick={(e) => {
                const target = e.target as HTMLElement;
                const titleEl = titleRef.current;
                if (
                  titleEl &&
                  !titleEl.contains(target) &&
                  !target.closest('.tiptap') &&
                  !target.closest('button') &&
                  !target.closest('input')
                ) {
                  const editorEl = editor?.view.dom;
                  if (editor && editorEl) {
                    const editorRect = editorEl.getBoundingClientRect();
                    const clickY = e.clientY;

                    if (clickY <= editorRect.bottom && clickY >= editorRect.top) {
                      const pos = editor.view.posAtCoords({
                        left: editorRect.left + 1,
                        top: clickY,
                      });
                      if (pos) {
                        editor.commands.focus();
                        editor.commands.setTextSelection(pos.pos);
                      } else {
                        editor.commands.focus('start');
                      }
                    } else {
                      editor.commands.focus('end');
                    }
                  } else {
                    editor?.commands.focus('end');
                  }
                }
              }}
            >
              {/* Title — present during open animation; omitted on close if note has no title so body text aligns with card preview */}
              {(hasTitle || !isClosing) && (
                <textarea
                  ref={titleRef}
                  value={title}
                  onChange={handleTitleChange}
                  onKeyDown={handleTitleKeyDown}
                  placeholder={t('Title')}
                  rows={1}
                  className={cn(
                    'mt-1 w-full resize-none bg-transparent text-2xl font-bold tracking-tight',
                    'placeholder:text-muted/60 outline-none',
                    'leading-snug px-0',
                  )}
                  style={{ fieldSizing: 'content' } as React.CSSProperties}
                />
              )}

              {/* TipTap editor */}
              <EditorContent editor={editor} />
            </div>

            {/* Bottom bar — present during open animation; disappears immediately when close starts */}
            <div className={cn(
              'shrink-0 sticky bottom-0 z-10',
              isClosing && 'note-topbar-hidden',
            )}>
              <SaveIndicator isDirty={isDirty} />
              <EditorBottomBar editor={editor} isVisible={isWriting} />
            </div>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

