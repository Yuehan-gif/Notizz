'use client';

import { useRef, useMemo } from 'react';
import { useSortable } from '@dnd-kit/sortable';
import { Note, useStore } from '@/store/useStore';
import type { SwipeMode } from '@/store/useStore';
import { Pin, Square, CheckSquare, AlertTriangle } from 'lucide-react';
import { motion, PanInfo } from 'framer-motion';
import { cn, abbreviateText, highlightText, highlightHtml } from '@/lib/utils';
import { showToast } from '@/components/ui/Toast';
import { useNavigation } from '@/components/layout/NavigationContext';
import { scheduleNotification, cancelNotification } from '@/utils/notificationScheduler';

interface NoteCardProps {
  note: Note;
  onClick: () => void;
  onConflictClick?: () => void;
  isDragOverlay?: boolean;
  isMobile?: boolean;
  isSelected?: boolean;
  /** true when ANY card is being dragged via dnd-kit — disables swipe on all cards */
  isAnyDragging?: boolean;
  index?: number;
  /** Skip the entrance fade-in animation (after initial mount) */
  skipEntrance?: boolean;
}

/* ── Preview block types ── */

type ChecklistBlock = {
  kind: 'checklist';
  items: { text: string; checked: boolean }[];
};

type ListBlock = {
  kind: 'bullet' | 'ordered';
  items: { html: string }[];
};

type TextBlock = {
  kind: 'text';
  /** Sanitised HTML snippet preserving <strong>, <em>, <u>, <s> */
  html: string;
};

type PreviewBlock = ChecklistBlock | ListBlock | TextBlock;

/* ── Allowed inline tags for formatting ── */

const ALLOWED_INLINE_TAGS = new Set(['STRONG', 'B', 'EM', 'I', 'U', 'S', 'DEL', 'MARK', 'CODE', 'SPAN', 'BR']);

/**
 * Recursively serialise an element's children, keeping only whitelisted inline
 * formatting tags and stripping everything else down to text.
 */
function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitiseInlineHtml(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) return escapeHtml(node.textContent || '');
  if (node.nodeType !== Node.ELEMENT_NODE) return '';

  const el = node as Element;
  const tag = el.tagName;

  // BR → newline
  if (tag === 'BR') return '\n';

  const inner = Array.from(el.childNodes).map(sanitiseInlineHtml).join('');

  if (ALLOWED_INLINE_TAGS.has(tag)) {
    const lowerTag = tag.toLowerCase();
    return `<${lowerTag}>${inner}</${lowerTag}>`;
  }

  // Unknown tag: return inner text only
  return inner;
}

/**
 * Walk the top-level children of the note HTML **in document order** and
 * produce an ordered list of preview blocks.
 */
function parsePreviewBlocks(
  html: string,
  showCheckedItems: boolean,
): PreviewBlock[] | null {
  if (typeof document === 'undefined') return null;

  const doc = new DOMParser().parseFromString(html, 'text/html');
  const body = doc.body;
  const blocks: PreviewBlock[] = [];

  for (const child of Array.from(body.children)) {
    if (
      child.tagName === 'UL' &&
      child.getAttribute('data-type') === 'taskList'
    ) {
      const items: { text: string; checked: boolean }[] = [];
      child.querySelectorAll('li[data-type="taskItem"]').forEach((li) => {
        const checked = li.getAttribute('data-checked') === 'true';
        if (!showCheckedItems && checked) return;
        const text = (li.textContent || '').trim();
        if (text) items.push({ checked, text });
      });
      if (items.length > 0) {
        blocks.push({ kind: 'checklist', items: items.slice(0, 8) });
      }
      continue;
    }

    if (child.tagName === 'UL' || child.tagName === 'OL') {
      const items: { html: string }[] = [];
      Array.from(child.children)
        .filter((el) => el.tagName === 'LI')
        .forEach((li) => {
          const text = (li.textContent || '').trim();
          if (!text) return;
          items.push({ html: sanitiseInlineHtml(li).trim() });
        });
      if (items.length > 0) {
        blocks.push({
          kind: child.tagName === 'OL' ? 'ordered' : 'bullet',
          items: items.slice(0, 8),
        });
      }
      continue;
    }

    const text = (child.textContent || '').trim();
    if (child.tagName === 'P' && text === '') {
      blocks.push({ kind: 'text', html: '' });
      continue;
    }
    if (text) {
      const sanitised = sanitiseInlineHtml(child).trim();
      blocks.push({ kind: 'text', html: sanitised });
    }
  }

  return blocks.length > 0 ? blocks : null;
}

/* ── Swipe helpers ── */

function getDragElastic(swipeMode: SwipeMode) {
  if (swipeMode === 'left-only') return { left: 0.3, right: 0.06 };
  return 0.3; // 'both'
}

export default function NoteCard({
  note,
  onClick,
  onConflictClick,
  isDragOverlay,
  isMobile,
  isSelected,
  isAnyDragging,
  index = 0,
  skipEntrance,
}: NoteCardProps) {
  const toggleArchive = useStore((s) => s.toggleArchive);
  const useAbbreviations = useStore((s) => s.useAbbreviations);
  const swipeMode = useStore((s) => s.swipeMode);
  const activeView = useStore((s) => s.activeView);
  const searchQuery = useStore((s) => s.searchQuery);
  const { openSidebar } = useNavigation();
  const swipeRef = useRef(false);

  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    isDragging,
  } = useSortable({
    id: note.id,
    disabled: !!isDragOverlay,
  });

  // Merge dnd-kit displacement into framer-motion's animate prop
  // instead of using inline style.transform (which framer-motion overrides).
  const dndX = transform?.x ?? 0;
  const dndY = transform?.y ?? 0;

  const dndStyle: React.CSSProperties = {
    opacity: isDragging ? 0 : 1,
    backgroundColor: 'var(--note-bg)',
  };

  const previewBlocks = useMemo(
    () => parsePreviewBlocks(note.content, note.showCheckedItems),
    [note.content, note.showCheckedItems],
  );
  const colorClass = `note-${note.color || 'default'}`;

  const handleClick = () => {
    if (swipeRef.current) {
      swipeRef.current = false;
      return;
    }
    if (note.conflict) {
      onConflictClick?.();
      return;
    }
    onClick();
  };

  const hasTitle = !!note.title;
  const hasContent = previewBlocks && previewBlocks.length > 0;

  // Swipe enabled when mobile + not dragging + mode is not 'none'
  const enableSwipe = !!isMobile && !isDragOverlay && !isAnyDragging && !isDragging && swipeMode !== 'none';

  const handleSwipeEnd = (_: unknown, info: PanInfo) => {
    if (!enableSwipe || isDragging || isAnyDragging) return;
    const ox = info.offset.x;
    const oy = info.offset.y;

    // Ignore movement if predominantly vertical (e.g. reordering notes up/down)
    if (Math.abs(oy) > Math.abs(ox)) return;

    if (swipeMode === 'both') {
      // Archive on either direction
      if (Math.abs(ox) > 100) {
        swipeRef.current = true;
        const wasArchived = note.isArchived;
        toggleArchive(note.id);
        if (!wasArchived) {
          void cancelNotification(note.id);
        } else if (note.reminder && !note.reminderFired) {
          void scheduleNotification({ ...note, isArchived: false });
        }
        if (typeof navigator !== 'undefined' && navigator.vibrate) {
          navigator.vibrate(25);
        }
        showToast({
          message: wasArchived ? 'Note restored' : 'Note archived',
          action: {
            label: 'Undo',
            onClick: () => {
              toggleArchive(note.id);
              const latest = useStore.getState().notes.find((n) => n.id === note.id);
              if (latest?.isArchived) {
                void cancelNotification(note.id);
              } else if (latest?.reminder && !latest.reminderFired) {
                void scheduleNotification(latest);
              }
            },
          },
          durationMs: 5000,
        });
      }
    } else if (swipeMode === 'left-only') {
      // Left swipe → archive
      if (ox < -100) {
        swipeRef.current = true;
        const wasArchived = note.isArchived;
        toggleArchive(note.id);
        if (!wasArchived) {
          void cancelNotification(note.id);
        } else if (note.reminder && !note.reminderFired) {
          void scheduleNotification({ ...note, isArchived: false });
        }
        if (typeof navigator !== 'undefined' && navigator.vibrate) {
          navigator.vibrate(25);
        }
        showToast({
          message: wasArchived ? 'Note restored' : 'Note archived',
          action: {
            label: 'Undo',
            onClick: () => {
              toggleArchive(note.id);
              const latest = useStore.getState().notes.find((n) => n.id === note.id);
              if (latest?.isArchived) {
                void cancelNotification(note.id);
              } else if (latest?.reminder && !latest.reminderFired) {
                void scheduleNotification(latest);
              }
            },
          },
          durationMs: 5000,
        });
      }
      // Right swipe → open sidebar
      if (ox > 60) {
        swipeRef.current = true;
        openSidebar();
        if (typeof navigator !== 'undefined' && navigator.vibrate) {
          navigator.vibrate(10);
        }
      }
    }
  };

  return (
    <motion.div
      ref={setNodeRef}
      data-note-id={note.id}
      {...attributes}
      {...(isDragOverlay ? {} : listeners)}
      className={cn(
        colorClass,
        'group cursor-pointer select-none rounded-2xl p-4',
        'flex flex-col relative overflow-hidden',
        note.isPinned ? 'card-pinned-3d' : 'card-3d',
        isDragOverlay && 'ring-2 ring-accent/20 z-50',
        isSelected && !isDragOverlay && '!border-accent/90 !border-2',
        // Disable entrance animation during drag to prevent transform conflicts
        !isDragOverlay && !isDragging && !isAnyDragging && !skipEntrance && 'note-card-enter',
      )}
      style={{
        ...dndStyle,
        animationDelay: !isDragOverlay ? `${Math.min(index * 30, 300)}ms` : undefined,
      }}
      onClick={handleClick}
      /* Swipe */
      drag={enableSwipe ? 'x' : false}
      dragConstraints={{ left: 0, right: 0 }}
      dragElastic={getDragElastic(swipeMode)}
      onDragEnd={enableSwipe ? handleSwipeEnd : undefined}
      /* Spring Animations — merge dnd-kit displacement into framer-motion */
      animate={
        isDragOverlay || isDragging
          ? undefined
          : {
              x: dndX,
              y: (note.isPinned ? -4 : 0) + dndY,
            }
      }
      whileHover={isDragOverlay ? undefined : { scale: 1.025, y: note.isPinned ? -6 : -2 }}
      whileTap={isDragOverlay ? undefined : { scale: 0.97, y: 0 }}
      transition={
        isAnyDragging
          ? { type: 'tween', duration: 0.2 }
          : {
              x: { duration: 0 },
              y: { duration: 0 },
              scale: { type: 'spring', stiffness: 380, damping: 20 },
            }
      }
    >

      <div className="flex flex-col flex-1 min-h-0">
        {/* Conflict Warning Badge */}
        {note.conflict && (
          <div className="mb-2 flex items-center gap-1 rounded-lg bg-amber-500/15 border border-amber-500/25 px-2 py-0.5 text-[9px] font-bold text-amber-400 self-start z-10">
            <AlertTriangle size={10} className="animate-pulse" />
            Sync Conflict
          </div>
        )}

        {/* Pin indicator (no title) — own row */}
        {note.isPinned && !hasTitle && (
          <div className="mb-1.5 flex justify-end">
            <Pin size={12} className="text-accent fill-accent" />
          </div>
        )}

        {/* Title (with optional inline pin) */}
        {hasTitle && (
          <div className="flex items-start gap-1.5 mb-1.5">
            <h3
              className="text-base font-bold leading-snug break-words flex-1 line-clamp-2"
              title={note.title}
            >
              {highlightText(useAbbreviations ? abbreviateText(note.title) : note.title, searchQuery)}
            </h3>
            {note.isPinned && (
              <Pin size={12} className="text-accent fill-accent mt-1 shrink-0" />
            )}
          </div>
        )}

        {/* Content preview — blocks rendered in original document order */}
        {hasContent && (
          <div className={cn('overflow-hidden', hasTitle ? 'max-h-[7rem]' : 'max-h-[9.5rem]')}>
            {previewBlocks!.map((block, bIdx) => {
              if (block.kind === 'checklist') {
                return (
                  <ul key={bIdx} className="space-y-1 mb-1.5">
                    {block.items.map((item, i) => (
                      <li key={i} className="flex items-start gap-2 text-sm">
                        {item.checked ? (
                          <CheckSquare size={14} className="mt-0.5 flex-shrink-0 text-accent/60" />
                        ) : (
                          <Square size={14} className="mt-0.5 flex-shrink-0 text-muted" />
                        )}
                        <span className={cn(
                          'leading-snug break-words truncate',
                          item.checked && 'line-through opacity-50',
                        )}>
                          {highlightText(item.text.length > 40 ? item.text.slice(0, 40) + '…' : item.text, searchQuery)}
                        </span>
                      </li>
                    ))}
                  </ul>
                );
              }

              if (block.kind !== 'text') {
                const Tag = block.kind === 'ordered' ? 'ol' : 'ul';
                return (
                  <Tag key={bIdx} className="space-y-1 mb-1.5">
                    {block.items.map((item, i) => (
                      <li key={i} className="flex items-start gap-2 text-sm">
                        {block.kind === 'ordered' ? (
                          <span className="mt-px w-4 flex-shrink-0 text-right text-xs font-medium text-muted tabular-nums">
                            {i + 1}.
                          </span>
                        ) : (
                          <span
                            className="mt-[0.45rem] h-1.5 w-1.5 flex-shrink-0 rounded-full bg-muted"
                            aria-hidden
                          />
                        )}
                        <span
                          className="leading-snug break-words truncate"
                          dangerouslySetInnerHTML={{ __html: highlightHtml(item.html, searchQuery) }}
                        />
                      </li>
                    ))}
                  </Tag>
                );
              }

              // Text block — render with preserved inline formatting
              if (!block.html) {
                // Empty paragraph break
                return <div key={bIdx} className="h-2" />;
              }

              return (
                <p
                  key={bIdx}
                  className={cn(
                    'text-sm leading-relaxed break-words mb-1',
                    hasTitle ? 'line-clamp-4' : 'line-clamp-6',
                  )}
                  dangerouslySetInnerHTML={{ __html: highlightHtml(block.html, searchQuery) }}
                />
              );
            })}
          </div>
        )}

        {/* Empty state */}
        {!hasTitle && !hasContent && (
          <p className="text-sm text-muted/40 italic">Empty note</p>
        )}

        {/* Folder tag — only shown in All Notes or Archive views */}
        {note.folder && (activeView === 'all' || activeView === 'archive') && (
          <div className="mt-auto pt-2 flex">
            <span
              className="inline-block rounded-full px-2.5 py-0.5 text-[10px] font-medium text-accent/90 max-w-full truncate"
              style={{
                background: 'var(--glass-bg)',
                border: '1px solid var(--glass-border)',
                backdropFilter: 'blur(8px)',
                WebkitBackdropFilter: 'blur(8px)',
              }}
              title={note.folder}
            >
              {useAbbreviations ? abbreviateText(note.folder) : note.folder}
            </span>
          </div>
        )}
      </div>
    </motion.div>
  );
}
