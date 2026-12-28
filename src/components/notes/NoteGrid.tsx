'use client';

import { useMemo, useState, useEffect, useRef, useCallback } from 'react';
import {
  DndContext, closestCenter, PointerSensor, TouchSensor, KeyboardSensor,
  useSensor, useSensors, DragEndEvent, DragOverlay, DragStartEvent,
} from '@dnd-kit/core';
import {
  SortableContext, rectSortingStrategy, arrayMove,
} from '@dnd-kit/sortable';
import { useT } from '@/lib/i18n';
import { useStore, type Note } from '@/store/useStore';
import { cn, noteSearchText, noteTags, vibrate } from '@/lib/utils';
import { useGridReflow } from '@/lib/gridMotion';
import { useIsMobile } from '@/hooks/useIsMobile';
import { useLatest } from '@/hooks/useLatest';
import NoteCard from './NoteCard';
import NoteCardContent from './NoteCardContent';
import NoteActionBar from './NoteActionBar';
import Fab from './Fab';
import NoteEditorModal from '../editor/NoteEditorModal';
import MergeConflictModal from '../editor/MergeConflictModal';
import { registerBackHandler } from '@/lib/backHandler';
import { AlertTriangle } from 'lucide-react';

/** Cards are added in steps of this size while scrolling */
const PAGE_SIZE = 60;

/** The ids of the notes, as the same array until one of them changes */
function useStableIds(notes: Note[]): string[] {
  const ids = notes.map((n) => n.id);
  const [stable, setStable] = useState(ids);
  if (ids.join() === stable.join()) return stable;
  setStable(ids);
  return ids;
}

export default function NoteGrid() {
  const t = useT();
  const notes = useStore((s) => s.notes);
  const activeView = useStore((s) => s.activeView);
  const searchQuery = useStore((s) => s.searchQuery);
  const reorderNotes = useStore((s) => s.reorderNotes);
  const showNextcloudSync = useStore((s) => s.showNextcloudSync);
  const setActiveView = useStore((s) => s.setActiveView);

  const editingNoteId = useStore((s) => s.editingNoteId);
  const setEditingNoteId = useStore((s) => s.setEditingNoteId);
  const [activeDragId, setActiveDragId] = useState<string | null>(null);
  const [dragHeight, setDragHeight] = useState<number | null>(null);
  const isMobile = useIsMobile();
  const [isNewNote, setIsNewNote] = useState(false);
  const [isEditorClosing, setIsEditorClosing] = useState(false);
  const [resolvingConflictNoteId, setResolvingConflictNoteId] = useState<string | null>(null);
  const [cardRect, setCardRect] = useState<DOMRect | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const skipReflowRef = useRef(false);

  // Check URL query parameters on mount to auto-open note from background click
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const openNoteId = params.get('openNoteId');
      if (openNoteId) {
        setEditingNoteId(openNoteId);
        // Clear query parameter from URL bar to avoid reopening on reload
        const newUrl = window.location.pathname;
        window.history.replaceState({}, '', newUrl);
      }
    }
  }, [setEditingNoteId]);
  const [selectedNoteIds, setSelectedNoteIds] = useState<string[]>([]);

  // After the initial entrance animation completes (~600ms with stagger),
  // flip this flag so NoteCards skip the fade-in on subsequent re-renders
  // (e.g. selecting, reordering). This prevents the flickering.
  const [skipEntrance, setSkipEntrance] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSkipEntrance(true), 600);
    return () => clearTimeout(timer);
  }, []);

  // Ref to suppress click after a dnd-kit drag interaction
  const suppressClickRef = useRef<string | null>(null);

  // ── Refs for back handlers (always read latest state) ──
  const conflictOpenRef = useLatest(resolvingConflictNoteId !== null);
  const selectionRef = useLatest(selectedNoteIds);

  // Register back handlers: conflict resolution (45), selection (40), view navigation (10)
  // NOTE: Editor (50) is NOT registered here — the NoteEditorModal manages
  // its own popstate listener so it can run cleanup (flush save, delete empty
  // notes, close animation) before unmounting.
  useEffect(() => {
    const unregConflict = registerBackHandler(45, () => {
      if (conflictOpenRef.current) {
        setResolvingConflictNoteId(null);
        return true;
      }
      return false;
    });
    const unregSelection = registerBackHandler(40, () => {
      if (selectionRef.current.length > 0) {
        setSelectedNoteIds([]);
        return true;
      }
      return false;
    });
    const unregView = registerBackHandler(10, () => {
      const { activeView: view, defaultFolder } = useStore.getState();
      if (view !== defaultFolder) {
        setActiveView(defaultFolder);
        return true;
      }
      return false;
    });
    return () => { unregConflict(); unregSelection(); unregView(); };
  }, [setActiveView, conflictOpenRef, selectionRef]);

  // DnD sensors — always active
  // Mobile: long-press (500ms) to drag. tolerance: 10px ensures quick swipes cancel dnd-kit.
  // Desktop: click-and-drag (distance 10px) for reordering.
  const pointerSensor = useSensor(PointerSensor, {
    activationConstraint: { distance: 10 },
  });
  const touchSensor = useSensor(TouchSensor, {
    activationConstraint: { delay: 500, tolerance: 10 },
  });
  const keyboardSensor = useSensor(KeyboardSensor);

  const sensors = useSensors(
    isMobile ? touchSensor : pointerSensor,
    keyboardSensor,
  );

  // Filtered + sorted notes
  const filtered = useMemo(() => {
    let result = notes;
    if (activeView === 'archive') {
      result = result.filter((n) => n.isArchived);
    } else if (activeView === 'all') {
      result = result.filter((n) => !n.isArchived);
    } else if (activeView.startsWith('tag:')) {
      const tagFilter = activeView.slice(4).toLowerCase();
      result = result.filter(
        (n) => !n.isArchived && noteTags(n).includes(tagFilter)
      );
    } else {
      result = result.filter((n) => n.folder === activeView && !n.isArchived);
    }
    const query = searchQuery.trim().toLowerCase();
    if (query) result = result.filter((n) => noteSearchText(n).includes(query));
    return [...result].sort((a, b) => a.order - b.order);
  }, [notes, activeView, searchQuery]);

  // Only as many cards as needed for the scroll position are rendered
  const scope = `${activeView}\n${searchQuery}`;
  const [paging, setPaging] = useState({ scope, count: PAGE_SIZE });
  const visibleCount = paging.scope === scope ? paging.count : PAGE_SIZE;
  const hasMore = filtered.length > visibleCount;

  const pinned = useMemo(() => filtered.filter((n) => n.isPinned), [filtered]);
  const others = useMemo(() => filtered.filter((n) => !n.isPinned), [filtered]);
  const shownPinned = pinned.slice(0, visibleCount);
  const shownOthers = others.slice(0, Math.max(0, visibleCount - pinned.length));

  const observeSentinel = useCallback((sentinel: HTMLDivElement | null) => {
    if (!sentinel) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) setPaging({ scope, count: visibleCount + PAGE_SIZE });
      },
      { root: scrollRef.current, rootMargin: '800px' },
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [scope, visibleCount]);

  const conflictedNotes = useMemo(
    () => (showNextcloudSync ? notes.filter((n) => n.conflict !== null) : []),
    [notes, showNextcloudSync],
  );
  const hasConflicts = conflictedNotes.length > 0;

  // DnD handlers
  const handleDragStart = (e: DragStartEvent) => {
    const id = e.active.id as string;
    setActiveDragId(id);
    suppressClickRef.current = id;

    if (isMobile) vibrate(30);

    // Capture the rendered height of the card
    const el = document.querySelector(`[data-note-id="${id}"]`);
    if (el) {
      setDragHeight(el.getBoundingClientRect().height);
    } else {
      setDragHeight(null);
    }
  };

  const handleDragEnd = (e: DragEndEvent) => {
    setActiveDragId(null);
    setDragHeight(null);
    const { active, over } = e;

    // If card was actually dropped on a different position → reorder
    if (over && active.id !== over.id) {
      const activeInPinned = pinned.some((n) => n.id === active.id);
      const overInPinned = pinned.some((n) => n.id === over.id);

      // Prevent cross-section drops (e.g. unpinned → pinned)
      if (activeInPinned === overInPinned) {
        const section = activeInPinned ? pinned : others;
        const oldIndex = section.findIndex((n) => n.id === active.id);
        const newIndex = section.findIndex((n) => n.id === over.id);
        if (oldIndex !== -1 && newIndex !== -1) {
          const reordered = arrayMove(section, oldIndex, newIndex);
          const otherSection = activeInPinned ? others : pinned;
          const allOrdered = activeInPinned ? [...reordered, ...otherSection] : [...otherSection, ...reordered];
          skipReflowRef.current = true; // the drag already moved the cards into place
          reorderNotes(allOrdered.map((n) => n.id));
        }
      }
      // After a real reorder, don't show action bar
      return;
    }

    // Card was NOT moved (released in place) → add to selection (show action bar)
    // Only on mobile (desktop click-drag doesn't trigger this because of distance constraint)
    if (isMobile) {
      const id = active.id as string;
      setSelectedNoteIds((prev) =>
        prev.includes(id) ? prev : [...prev, id],
      );
    }
  };

  const handleCreateNote = () => {
    const id = useStore.getState().addNote();
    setIsNewNote(true);
    setCardRect(null);
    setEditingNoteId(id);
  };

  const handleNoteClick = useCallback((noteId: string) => {
    // Suppress click that fires right after a dnd-kit drag/long-press
    if (suppressClickRef.current === noteId) {
      suppressClickRef.current = null;
      return;
    }

    // If action bar is open (multi-select mode)
    if (selectionRef.current.length > 0) {
      setSelectedNoteIds((prev) =>
        prev.includes(noteId)
          ? prev.filter((id) => id !== noteId) // deselect
          : [...prev, noteId],                  // add to selection
      );
      return;
    }

    // Normal click → open editor
    const cardEl = document.querySelector(`[data-note-id="${noteId}"]`);
    setCardRect(cardEl ? cardEl.getBoundingClientRect() : null);
    setEditingNoteId(noteId);
  }, [selectionRef, setEditingNoteId]);

  // Clicking the background deselects all
  const handleBackgroundClick = useCallback((e: React.MouseEvent) => {
    if (e.target === e.currentTarget && selectedNoteIds.length > 0) {
      setSelectedNoteIds([]);
    }
  }, [selectedNoteIds]);

  // Clear selection when view changes
  const [selectionView, setSelectionView] = useState(activeView);
  if (selectionView !== activeView) {
    setSelectionView(activeView);
    setSelectedNoteIds([]);
  }

  const activeNote = activeDragId ? notes.find((n) => n.id === activeDragId) : null;
  const selectedNotes = useMemo(
    () => notes.filter((n) => selectedNoteIds.includes(n.id)),
    [notes, selectedNoteIds],
  );

  // The lists passed to dnd-kit only change when the ids do. Otherwise every
  // edit of a note would re-render all cards.
  const pinnedIds = useStableIds(shownPinned);
  const otherIds = useStableIds(shownOthers);

  useGridReflow(gridRef, `${pinnedIds.join()}|${otherIds.join()}`, `${scope}\n${visibleCount}`, skipReflowRef);

  const renderCard = (note: Note, index: number) => (
    <NoteCard
      key={note.id}
      note={note}
      onOpen={handleNoteClick}
      onConflict={setResolvingConflictNoteId}
      isMobile={isMobile}
      isSelected={selectedNoteIds.includes(note.id)}
      isAnyDragging={activeDragId !== null}
      index={index}
      skipEntrance={skipEntrance}
    />
  );

  const emptyText = searchQuery
    ? t('No matching notes found.')
    : activeView === 'archive' ? t('The archive is empty.') : t('No notes yet. Create one!');

  const hasPinned = pinned.length > 0;
  const hasOthers = shownOthers.length > 0;

  return (
    <div className="relative flex flex-col h-full">
      {/* Action bar — overlays the header when notes are selected */}
      {selectedNotes.length > 0 && (
        <NoteActionBar
          notes={selectedNotes}
          onClose={() => setSelectedNoteIds([])}
        />
      )}

      {/* Scrollable area */}
      <div
        ref={scrollRef}
        data-nav-swipe={selectedNoteIds.length === 0 && !activeDragId ? '' : undefined}
        className="flex-1 overflow-x-hidden overflow-y-auto px-4 pt-4 pb-[calc(5rem+var(--safe-bottom))] md:px-6 touch-pan-y"
        onClick={handleBackgroundClick}
      >
        {filtered.length === 0 && !hasConflicts && (
          <div className="flex flex-col items-center justify-center py-20 text-muted">
            <p className="text-sm">{emptyText}</p>
          </div>
        )}

        {hasConflicts && (
          <div className="mb-4 flex items-center justify-between rounded-2xl bg-amber-500/10 border border-amber-500/25 p-4 glass shadow-lg">
            <div className="flex items-center gap-3">
              <div className="bg-amber-500/15 border border-amber-500/35 rounded-xl p-2 text-amber-400">
                <AlertTriangle size={18} className="animate-pulse" />
              </div>
              <div>
                <p className="text-sm font-bold text-foreground leading-tight">{t('Sync conflicts found')}</p>
                <p className="text-[11px] text-muted">
                  {conflictedNotes.length === 1
                    ? t('1 note was changed in two places.')
                    : t('{n} notes were changed in two places.', { n: conflictedNotes.length })}
                </p>
              </div>
            </div>
            <button
              onClick={() => setResolvingConflictNoteId(conflictedNotes[0].id)}
              className="shrink-0 rounded-xl bg-amber-500 px-3.5 py-2 text-xs font-bold text-black transition-all hover:bg-amber-400 active:scale-95 shadow-[inset_0_1px_0_rgba(255,255,255,0.3),_0_2px_6px_rgba(245,158,11,0.2)]"
            >
              {t('Resolve now')}
            </button>
          </div>
        )}

        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragStart={handleDragStart}
          onDragEnd={handleDragEnd}
        >
          <div ref={gridRef} className="relative">
          {/* Pinned section */}
          {hasPinned && (
            <SortableContext items={pinnedIds} strategy={rectSortingStrategy}>
              <div className="mb-2">
                <div className="note-grid">
                  {shownPinned.map(renderCard)}
                </div>
              </div>
            </SortableContext>
          )}

          {/* Divider */}
          {hasPinned && hasOthers && (
            <div className="flex items-center gap-3 mb-3">
              <div className="flex-1 h-px bg-border" />
              <span className="text-[10px] font-semibold text-muted/60 uppercase tracking-wider">{t('Others')}</span>
              <div className="flex-1 h-px bg-border" />
            </div>
          )}

          {/* Others section */}
          {hasOthers && (
            <SortableContext items={otherIds} strategy={rectSortingStrategy}>
              <div>
                <div className="note-grid">
                  {shownOthers.map((note, i) => renderCard(note, shownPinned.length + i))}
                </div>
              </div>
            </SortableContext>
          )}

          {hasMore && <div ref={observeSentinel} className="h-px" />}
          </div>

          <DragOverlay dropAnimation={null}>
            {activeNote ? (
              <div
                className={cn(
                  `note-${activeNote.color || 'default'}`,
                  'flex flex-col overflow-hidden rounded-2xl p-4 opacity-90 ring-2 ring-accent/20',
                  activeNote.isPinned ? 'card-pinned-3d' : 'card-3d',
                )}
                style={dragHeight ? { minHeight: dragHeight } : undefined}
              >
                <NoteCardContent note={activeNote} />
              </div>
            ) : null}
          </DragOverlay>
        </DndContext>
      </div>

      {filtered.length === 0 && hasConflicts && (
        <div className="flex flex-col items-center justify-center py-12 text-muted pointer-events-none">
          <p className="text-sm">{emptyText}</p>
        </div>
      )}

      <Fab onClick={handleCreateNote} />

      {/* Crossfade: card fades out on open (cardFadeOut), fades back in on close (cardFadeIn) */}
      {editingNoteId && (
        <style>{`[data-note-id="${editingNoteId}"] {
          animation: ${isEditorClosing ? 'none' : 'cardFadeOut 200ms ease-out forwards'} !important;
          ${isEditorClosing ? 'opacity: 1 !important;' : ''}
        }`}</style>
      )}

      {editingNoteId && (
        <NoteEditorModal
          key={editingNoteId}
          noteId={editingNoteId}
          isNew={isNewNote}
          sourceRect={cardRect}
          onClosing={() => setIsEditorClosing(true)}
          onClose={() => {
            setEditingNoteId(null);
            setIsNewNote(false);
            setIsEditorClosing(false);
          }}
        />
      )}

      {resolvingConflictNoteId && (
        <MergeConflictModal
          noteId={resolvingConflictNoteId}
          onClose={() => setResolvingConflictNoteId(null)}
        />
      )}
    </div>
  );
}
