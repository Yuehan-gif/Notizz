'use client';

import { useEffect, useRef, useMemo, useCallback, useState } from 'react';
import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import TaskList from '@tiptap/extension-task-list';
import TaskItem from '@tiptap/extension-task-item';
import Underline from '@tiptap/extension-underline';
import Placeholder from '@tiptap/extension-placeholder';
import { DOMSerializer, Slice } from '@tiptap/pm/model';
import * as Dialog from '@radix-ui/react-dialog';
import { useStore } from '@/store/useStore';
import { cn } from '@/lib/utils';
import { syncWithNextcloud } from '@/utils/nextcloudSync';
import { ListDragHandle } from '@/lib/listDragHandle';
import { AndroidGboardGuard } from '@/lib/androidGboardGuard';
import { registerBackHandler } from '@/lib/backHandler';
import { useSelectionAutoScroll } from '@/hooks/useSelectionAutoScroll';
import { EditorTopBar, EditorBottomBar } from './EditorBars';
import { scheduleNotification, cancelNotification } from '@/utils/notificationScheduler';
import { showToast } from '@/components/ui/Toast';

interface NoteEditorModalProps {
  noteId: string;
  isNew?: boolean;
  sourceRect?: DOMRect | null;
  onClosing?: () => void;
  onClose: () => void;
}

export default function NoteEditorModal({ noteId, isNew, sourceRect, onClosing, onClose }: NoteEditorModalProps) {
  const note = useStore((s) => s.notes.find((n) => n.id === noteId));
  const updateNote = useStore((s) => s.updateNote);
  const deleteNote = useStore((s) => s.deleteNote);
  const togglePin = useStore((s) => s.togglePin);
  const toggleArchive = useStore((s) => s.toggleArchive);
  const checkboxSortMode = useStore((s) => s.checkboxSortMode);

  const titleRef = useRef<HTMLTextAreaElement>(null);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastSavedContentRef = useRef(note?.content ?? '');
  const containerRef = useRef<HTMLDivElement>(null);
  const scrollAreaRef = useRef<HTMLDivElement>(null);

  // Track whether checked items are hidden — used by copy/cut handlers
  // to exclude hidden checked items from clipboard output.
  const hideCheckedRef = useRef(!note?.showCheckedItems);
  hideCheckedRef.current = !note?.showCheckedItems;

  // Controlled auto-scroll during touch-based text selection
  useSelectionAutoScroll(scrollAreaRef);

  // Track whether the note is empty on close so we can auto-delete
  const isNewRef = useRef(isNew ?? false);

  // Close animation state
  const [isClosing, setIsClosing] = useState(false);
  const isClosingRef = useRef(false);

  // FLIP animation: store the card rect for close animation
  // On open, this is the sourceRect passed in. On close, re-captured from the DOM.
  const flipRectRef = useRef<DOMRect | null>(sourceRect ?? null);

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
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
        bulletList: {},
        orderedList: {},
        trailingNode: false,
      }),
      TaskList,
      TaskItem.configure({ nested: false }),
      Underline,
      Placeholder.configure({
        placeholder: 'Start typing…',
      }),
      AndroidGboardGuard,
      ListDragHandle,
    ],
    content: note?.content ?? '',
    immediatelyRender: false,
    editorProps: {
      attributes: {
        class: cn(
          'tiptap',
          note && !note.showCheckedItems && 'hide-checked',
        ),
      },
      handleDOMEvents: {
        // ── Copy / Cut: write both text/html and text/plain ──
        // On many mobile browsers (especially Android), the default
        // ProseMirror clipboard only writes plain text. We intercept
        // copy and cut to explicitly write the rich HTML so formatting
        // (bold, italic, underline, lists etc.) is preserved on paste.
        copy: (view, event) => {
          const { state } = view;
          if (state.selection.empty) return false;
          const clipboardEvent = event as ClipboardEvent;
          const slice = state.selection.content();
          const serializer = DOMSerializer.fromSchema(state.schema);
          const container = document.createElement('div');
          container.appendChild(serializer.serializeFragment(slice.content));
          // Remove checked taskItems from clipboard when they are hidden
          if (hideCheckedRef.current) {
            container.querySelectorAll('li[data-checked="true"]').forEach((el) => el.remove());
          }
          const html = container.innerHTML;
          const text = (view.props.clipboardTextSerializer as ((slice: Slice) => string))?.(slice)
            ?? container.textContent ?? '';
          clipboardEvent.preventDefault();
          clipboardEvent.clipboardData?.setData('text/html', html);
          clipboardEvent.clipboardData?.setData('text/plain', text);
          return true;
        },
        cut: (view, event) => {
          const { state } = view;
          if (state.selection.empty) return false;
          const clipboardEvent = event as ClipboardEvent;
          const slice = state.selection.content();
          const serializer = DOMSerializer.fromSchema(state.schema);
          const container = document.createElement('div');
          container.appendChild(serializer.serializeFragment(slice.content));
          if (hideCheckedRef.current) {
            container.querySelectorAll('li[data-checked="true"]').forEach((el) => el.remove());
          }
          const html = container.innerHTML;
          const text = (view.props.clipboardTextSerializer as ((slice: Slice) => string))?.(slice)
            ?? container.textContent ?? '';
          clipboardEvent.preventDefault();
          clipboardEvent.clipboardData?.setData('text/html', html);
          clipboardEvent.clipboardData?.setData('text/plain', text);
          // Delete the selected content (cut)
          view.dispatch(state.tr.deleteSelection().scrollIntoView());
          return true;
        },
        mousedown: (view, event) => {
          const target = event.target as HTMLElement;
          if (target.tagName === 'INPUT' && target.getAttribute('type') === 'checkbox') {
            event.preventDefault();
            event.stopPropagation();
            if (view.dom instanceof HTMLElement) {
              view.dom.blur();
            }
            const pos = view.posAtDOM(target, 0);
            const node = view.state.doc.resolve(pos);
            for (let d = node.depth; d > 0; d--) {
              const ancestor = node.node(d);
              if (ancestor.type.name === 'taskItem') {
                const ancestorPos = node.before(d);
                const tr = view.state.tr.setNodeMarkup(ancestorPos, undefined, {
                  ...ancestor.attrs,
                  checked: !ancestor.attrs.checked,
                });
                view.dispatch(tr);
                if (typeof navigator !== 'undefined' && navigator.vibrate) {
                  navigator.vibrate(15);
                }
                break;
              }
            }
            return true;
          }
          return false;
        },
        touchend: (view, event) => {
          const target = event.target as HTMLElement;
          if (target.tagName === 'INPUT' && target.getAttribute('type') === 'checkbox') {
            event.preventDefault();
            event.stopPropagation();
            if (view.dom instanceof HTMLElement) {
              view.dom.blur();
            }
            const pos = view.posAtDOM(target, 0);
            const node = view.state.doc.resolve(pos);
            for (let d = node.depth; d > 0; d--) {
              const ancestor = node.node(d);
              if (ancestor.type.name === 'taskItem') {
                const ancestorPos = node.before(d);
                const tr = view.state.tr.setNodeMarkup(ancestorPos, undefined, {
                  ...ancestor.attrs,
                  checked: !ancestor.attrs.checked,
                });
                view.dispatch(tr);
                if (typeof navigator !== 'undefined' && navigator.vibrate) {
                  navigator.vibrate(15);
                }
                break;
              }
            }
            return true;
          }
          return false;
        },
        click: (view, event) => {
          const target = event.target as HTMLElement;
          if (target.tagName === 'INPUT' && target.getAttribute('type') === 'checkbox') {
            event.preventDefault();
            event.stopPropagation();
            if (view.dom instanceof HTMLElement) {
              view.dom.blur();
            }
            return true;
          }
          return false;
        },
      },
      // Custom clipboard text serializer — prevents extra blank lines
      // when copying. ProseMirror's default uses double newlines between
      // paragraphs; we use single newlines to match what the user sees.
      clipboardTextSerializer: (slice) => {
        const lines: string[] = [];
        slice.content.forEach((node) => {
          if (node.type.name === 'paragraph') {
            lines.push(node.textContent);
          } else if (node.type.name === 'heading') {
            lines.push(node.textContent);
          } else if (node.type.name === 'taskList') {
            node.forEach((item) => {
              if (item.type.name === 'taskItem') {
                // Skip checked items when they are hidden
                if (hideCheckedRef.current && item.attrs.checked) return;
                lines.push(item.textContent);
              }
            });
          } else if (node.type.name === 'bulletList') {
            node.forEach((item) => {
              lines.push('• ' + item.textContent);
            });
          } else if (node.type.name === 'orderedList') {
            let idx = 1;
            node.forEach((item) => {
              lines.push(`${idx}. ` + item.textContent);
              idx++;
            });
          } else {
            lines.push(node.textContent);
          }
        });
        return lines.join('\n');
      },
    },
    onUpdate: ({ editor: ed }) => {
      const html = ed.getHTML();
      // Debounced save
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      saveTimerRef.current = setTimeout(() => {
        lastSavedContentRef.current = html;
        updateNote(noteId, { content: html });
      }, 300);
    },
  });

  // Sync showCheckedItems class on the editor root
  const showCheckedItems = note?.showCheckedItems ?? true;
  useEffect(() => {
    if (!editor) return;
    const el = editor.view.dom;
    if (showCheckedItems) {
      el.classList.remove('hide-checked');
    } else {
      el.classList.add('hide-checked');
    }
  }, [editor, showCheckedItems]);

  // Sort checked items to bottom when checkboxSortMode is 'move'
  useEffect(() => {
    if (!editor || checkboxSortMode !== 'move') return;

    let isSorting = false; // Guard against recursive transactions

    const handleTransaction = ({ transaction }: { transaction: { docChanged: boolean } }) => {
      if (isSorting || !transaction.docChanged) return; // Skip cursor/meta-only transactions

      const { doc } = editor.state;
      let needsSort = false;

      doc.descendants((node) => {
        if (node.type.name === 'taskList') {
          let lastChecked = false;
          node.forEach((child) => {
            if (child.type.name === 'taskItem') {
              const checked = child.attrs.checked;
              if (!checked && lastChecked) {
                needsSort = true;
              }
              lastChecked = checked;
            }
          });
        }
      });

      if (needsSort) {
        // Use setTimeout to avoid recursive transaction
        setTimeout(() => {
          isSorting = true;
          try {
            const { tr } = editor.state;
            let modified = false;

            editor.state.doc.descendants((node, pos) => {
              if (node.type.name === 'taskList') {
                const unchecked: typeof node[] = [];
                const checked: typeof node[] = [];

                node.forEach((child) => {
                  if (child.type.name === 'taskItem') {
                    if (child.attrs.checked) {
                      checked.push(child);
                    } else {
                      unchecked.push(child);
                    }
                  }
                });

                if (checked.length > 0 && unchecked.length > 0) {
                  const sorted = [...unchecked, ...checked];
                  const fragment = editor.schema.nodes.taskList.create(
                    node.attrs,
                    sorted,
                  );
                  tr.replaceWith(pos, pos + node.nodeSize, fragment);
                  modified = true;
                }
              }
            });

            if (modified) {
              editor.view.dispatch(tr);
            }
          } finally {
            isSorting = false;
          }
        }, 0);
      }
    };

    editor.on('transaction', handleTransaction);
    return () => {
      editor.off('transaction', handleTransaction);
    };
  }, [editor, checkboxSortMode]);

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

  // Auto-delete empty notes on close
  const handleDeleteEmptyNote = useCallback(() => {
    const currentNote = useStore.getState().notes.find((n) => n.id === noteId);
    if (currentNote) {
      const hasTitle = (currentNote.title || '').trim().length > 0;
      const content = editor?.getHTML() ?? currentNote.content;
      const hasContent = content.replace(/<[^>]*>/g, '').trim().length > 0;
      if (!hasTitle && !hasContent) {
        deleteNote(noteId);
      }
    }
  }, [noteId, editor, deleteNote]);

  // ── Close logic ref — used by back handler and close button ──
  const handleCloseRef = useRef<() => void>(() => {});

  useEffect(() => {
    handleCloseRef.current = () => {
      // Prevent double-close
      if (isClosingRef.current) return;
      isClosingRef.current = true;

      // Flush any pending save
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      if (editor) {
        const html = editor.getHTML();
        if (html !== lastSavedContentRef.current) {
          updateNote(noteId, { content: html });
        }
      }

      // Auto-delete empty notes (not just new ones)
      handleDeleteEmptyNote();

      // Trigger sync on editor close if enabled and configured
      const { showNextcloudSync, syncInterval, ncServerUrl, ncUsername, ncAppPassword, syncPaused } = useStore.getState();
      if (showNextcloudSync && syncInterval === 'onExit' && ncServerUrl && ncUsername && ncAppPassword && !syncPaused) {
        syncWithNextcloud().catch(() => {});
      }

      // Re-capture card position for accurate close animation
      const cardEl = document.querySelector(`[data-note-id="${noteId}"]`);
      if (cardEl) {
        flipRectRef.current = cardEl.getBoundingClientRect();
      } else {
        flipRectRef.current = null;
      }

      // Signal parent to start card fade-in, then play close animation
      onClosing?.();
      setIsClosing(true);
      setTimeout(() => {
        onClose();
      }, 310);
    };
  }, [editor, noteId, note, updateNote, deleteNote, onClosing, onClose, handleDeleteEmptyNote]);

  // ── Register as a back handler (priority 50) so the centralized system
  // in AppShell calls our cleanup when Android back button is pressed ──
  useEffect(() => {
    const unregister = registerBackHandler(50, () => {
      handleCloseRef.current();
      return true;
    });

    return () => {
      unregister();
    };
  }, []);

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

  // Detect whether note has any checked task items
  const hasCheckedItems = useMemo(() => {
    if (!note) return false;
    return note.content.includes('data-checked="true"');
  }, [note]);

  // Detect whether note has any task list at all (checked or unchecked)
  const hasTaskList = useMemo(() => {
    if (!note) return false;
    return note.content.includes('data-type="taskList"');
  }, [note]);

  const handleTitleChange = useCallback(
    (e: React.ChangeEvent<HTMLTextAreaElement>) => {
      updateNote(noteId, { title: e.target.value });
    },
    [noteId, updateNote],
  );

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
      // Save immediately
      const html = editor.getHTML();
      lastSavedContentRef.current = html;
      updateNote(noteId, { content: html });
    }
  }, [editor, noteId, updateNote]);

  const handleReminderChange = useCallback(
    (reminder: number | null) => {
      updateNote(noteId, { reminder, reminderFired: false });
      if (reminder) {
        const currentNote = useStore.getState().notes.find((n) => n.id === noteId);
        if (currentNote) {
          scheduleNotification({ ...currentNote, reminder, reminderFired: false });
        }
      } else {
        cancelNotification(noteId);
      }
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

  const handleDelete = useCallback(() => {
    const currentNote = note;
    if (currentNote) {
      cancelNotification(noteId);
      deleteNote(noteId);
      showToast({
        message: 'Note deleted',
        action: {
          label: 'Undo',
          onClick: () => {
            useStore.getState().restoreNotes([currentNote]);
            if (currentNote.reminder && !currentNote.reminderFired && !currentNote.isArchived) {
              void scheduleNotification(currentNote);
            }
          },
        },
        durationMs: 5000,
      });
    } else {
      cancelNotification(noteId);
      deleteNote(noteId);
    }
    // Directly run close logic (skip the empty-note check since we just deleted)
    isClosingRef.current = true;
    flipRectRef.current = null; // Note deleted — no card to animate back to
    onClosing?.();
    setIsClosing(true);
    setTimeout(() => { onClose(); }, 310);
  }, [noteId, note, deleteNote, onClosing, onClose]);

  const handleTogglePin = useCallback(() => {
    togglePin(noteId);
  }, [noteId, togglePin]);

  const handleToggleArchive = useCallback(() => {
    // Flush any pending save before archiving/unarchiving and closing
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    if (editor) {
      const html = editor.getHTML();
      if (html !== lastSavedContentRef.current) {
        lastSavedContentRef.current = html;
        updateNote(noteId, { content: html });
      }
    }

    const wasArchived = note?.isArchived;
    toggleArchive(noteId);
    if (!wasArchived) {
      void cancelNotification(noteId);
    } else if (note?.reminder && !note.reminderFired) {
      void scheduleNotification({ ...note, isArchived: false });
    }
    showToast({
      message: wasArchived ? 'Note restored' : 'Note archived',
      action: {
        label: 'Undo',
        onClick: () => {
          useStore.getState().toggleArchive(noteId);
          const latest = useStore.getState().notes.find((n) => n.id === noteId);
          if (latest?.isArchived) {
            void cancelNotification(noteId);
          } else if (latest?.reminder && !latest.reminderFired) {
            void scheduleNotification(latest);
          }
        },
      },
      durationMs: 5000,
    });

    // Return to previous view when archiving/restoring from fullscreen editor
    isClosingRef.current = true;
    flipRectRef.current = null;
    onClosing?.();
    setIsClosing(true);
    setTimeout(() => { onClose(); }, 310);
  }, [editor, noteId, note, updateNote, toggleArchive, onClosing, onClose]);

  const handleClose = useCallback(() => {
    // Run close cleanup (flush save, delete empty notes, animation)
    handleCloseRef.current();
  }, []);

  if (!note) return null;

  const colorClass = `note-${note.color || 'default'}`;
  const bgStyle = note.color && note.color !== 'default' ? 'var(--note-bg)' : 'var(--bg)';

  // FLIP animation: On open we use sourceRect, on close we re-capture from the DOM
  const activeFlipRect = isClosing ? flipRectRef.current : sourceRect;
  // Only use FLIP on mobile — desktop md:inset-6 would conflict with inset keyframes
  const hasFlip = !!activeFlipRect && typeof window !== 'undefined' && window.innerWidth < 768;

  // CSS custom properties for inset-based FLIP
  const vw = typeof window !== 'undefined' ? window.innerWidth : 0;
  const vh = viewportHeight ?? (typeof window !== 'undefined' ? window.innerHeight : 0);
  const flipVars: React.CSSProperties = hasFlip && activeFlipRect
    ? {
        '--flip-y': `${activeFlipRect.top}px`,
        '--flip-x': `${activeFlipRect.left}px`,
        '--flip-r': `${vw - activeFlipRect.left - activeFlipRect.width}px`,
        '--flip-b': `${vh - activeFlipRect.top - activeFlipRect.height}px`,
      } as React.CSSProperties
    : {};

  // Inner content size: always fullscreen so text never reflows during animation
  const innerStyle: React.CSSProperties = hasFlip
    ? { width: `${vw}px`, height: `${vh}px` }
    : viewportHeight != null
      ? { height: `${viewportHeight}px`, maxHeight: `${viewportHeight}px` }
      : {};

  const hasTitle = Boolean(note.title && note.title.trim().length > 0);

  return (
    <Dialog.Root open onOpenChange={(open) => { if (!open) handleClose(); }}>
      <Dialog.Portal>
        <Dialog.Overlay className={cn(
          'fixed inset-0 z-50 bg-black/40 backdrop-blur-md',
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
          style={{ background: bgStyle, ...flipVars }}
          onOpenAutoFocus={(e) => e.preventDefault()}
        >
          <Dialog.Title className="sr-only">Edit note</Dialog.Title>
          <Dialog.Description className="sr-only">
            Edit the title and content of your note
          </Dialog.Description>

          {/* Inner content wrapper — always fullscreen-sized so text stays at normal size.
              The outer container clips it via overflow:hidden + animated insets. */}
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
                onTogglePin={handleTogglePin}
                onToggleArchive={handleToggleArchive}
                onDelete={handleDelete}
                onFolderChange={handleFolderChange}
                onClose={handleClose}
              />
            </div>

            {/* Scrollable editor area */}
            <div
              ref={scrollAreaRef}
              className="flex-1 overflow-y-auto min-h-0 px-4 md:px-6 cursor-text"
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
                  value={note.title}
                  onChange={handleTitleChange}
                  onKeyDown={handleTitleKeyDown}
                  placeholder="Title"
                  rows={1}
                  className={cn(
                    'mt-4 w-full resize-none bg-transparent text-xl font-bold',
                    'placeholder:text-muted/40 outline-none',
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
              <EditorBottomBar
                editor={editor}
                showCheckedItems={note.showCheckedItems}
                hasCheckedItems={hasCheckedItems}
                hasTaskList={hasTaskList}
                onToggleShowChecked={handleToggleShowChecked}
                onUncheckAll={handleUncheckAll}
              />
            </div>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

