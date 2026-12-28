'use client';

import { useMemo, useState, useEffect, useRef, useCallback } from 'react';
import {
  DndContext, PointerSensor, TouchSensor, KeyboardSensor,
  useSensor, useSensors, DragMoveEvent, DragOverlay, DragStartEvent,
} from '@dnd-kit/core';
import { useT } from '@/lib/i18n';
import { useStore, type Note } from '@/store/useStore';
import { cn, noteSearchText, noteTags, vibrate } from '@/lib/utils';
import { moveInOrder, type CardPlace, type GridOrder } from '@/lib/gridOrder';
import { useGridReflow, type Drop } from '@/lib/gridMotion';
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

/** Holding a card and moving it less than this selects it */
const DRAG_DISTANCE = 16;
/** The finger has to travel this far between two changes of the order, so cards never jump back and forth */
const REORDER_DISTANCE = 8;

/** The notes with these ids, in this order */
function pickNotes(notes: Note[], ids: string[]): Note[] {
  const byId = new Map(notes.map((n) => [n.id, n]));
  return ids.flatMap((id) => byId.get(id) ?? []);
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
  // Order of the cards while one of them is dragged
  const [dragOrder, setDragOrder] = useState<GridOrder | null>(null);
  const dragRef = useRef({ hasMoved: false, lastX: 0, lastY: 0 });
  const isMobile = useIsMobile();
  const [isNewNote, setIsNewNote] = useState(false);
  const [isEditorClosing, setIsEditorClosing] = useState(false);
  const [resolvingConflictNoteId, setResolvingConflictNoteId] = useState<string | null>(null);
  const [cardRect, setCardRect] = useState<DOMRect | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const dropRef = useRef<Drop | null>(null);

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

  const pinned = useMemo(
    () => (dragOrder ? pickNotes(filtered, dragOrder.pinned) : filtered.filter((n) => n.isPinned)),
    [filtered, dragOrder],
  );
  const others = useMemo(
    () => (dragOrder ? pickNotes(filtered, dragOrder.others) : filtered.filter((n) => !n.isPinned)),
    [filtered, dragOrder],
  );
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

    const card = document.querySelector(`[data-note-id="${CSS.escape(id)}"]`);
    setDragHeight(card ? card.getBoundingClientRect().height : null);
    setDragOrder({ pinned: pinned.map((n) => n.id), others: others.map((n) => n.id) });
    dragRef.current = { hasMoved: false, lastX: 0, lastY: 0 };
  };

  const handleDragMove = ({ active, delta }: DragMoveEvent) => {
    const drag = dragRef.current;
    if (Math.hypot(delta.x, delta.y) > DRAG_DISTANCE) drag.hasMoved = true;
    const grid = gridRef.current;
    const overlay = overlayRef.current?.getBoundingClientRect();
    if (!drag.hasMoved || !grid || !overlay || !dragOrder) return;
    if (Math.hypot(delta.x - drag.lastX, delta.y - drag.lastY) < REORDER_DISTANCE) return;

    // Places in the layout, regardless of any running animation
    const origin = grid.getBoundingClientRect();
    const cards = [...grid.querySelectorAll<HTMLElement>('[data-note-id]')].map((el): CardPlace => ({
      id: el.dataset.noteId!, left: el.offsetLeft, top: el.offsetTop, width: el.offsetWidth, height: el.offsetHeight,
    }));
    const next = moveInOrder(dragOrder, active.id as string, cards, {
      x: overlay.left + overlay.width / 2 - origin.left,
      y: overlay.top + overlay.height / 2 - origin.top,
    }, grid.querySelector<HTMLElement>('[data-grid-divider]')?.offsetTop ?? null);
    if (!next) return;
    drag.lastX = delta.x;
    drag.lastY = delta.y;
    setDragOrder(next);
  };

  /** Let the card glide from under the finger into its place */
  const finishDrag = (id: string) => {
    const overlay = overlayRef.current;
    if (overlay) {
      // The lifted card is slightly enlarged around its centre
      const rect = overlay.getBoundingClientRect();
      dropRef.current = {
        id,
        rect: {
          left: rect.left + (rect.width - overlay.offsetWidth) / 2,
          top: rect.top + (rect.height - overlay.offsetHeight) / 2,
          height: overlay.offsetHeight,
        },
      };
    }
    setActiveDragId(null);
    setDragHeight(null);
    setDragOrder(null);
  };

  const handleDragEnd = ({ active }: { active: { id: string | number } }) => {
    const id = active.id as string;
    finishDrag(id);

    if (dragRef.current.hasMoved) {
      const before = filtered.filter((n) => n.isPinned).concat(filtered.filter((n) => !n.isPinned));
      const after = [...pinned, ...others];
      const isPinned = pinned.some((n) => n.id === id);
      const wasPinned = !!notes.find((n) => n.id === id)?.isPinned;
      if (isPinned !== wasPinned || after.some((n, i) => n.id !== before[i].id)) {
        reorderNotes(after.map((n) => n.id), isPinned === wasPinned ? undefined : { id, isPinned });
      }
      return;
    }

    // Held in place without moving it → select. On desktop a drag always moves.
    if (isMobile) setSelectedNoteIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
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

  // While dragged, the card already looks the way it will in the section it is over
  const draggedNote = activeDragId ? notes.find((n) => n.id === activeDragId) : undefined;
  const isDraggedPinned = !!activeDragId && pinned.some((n) => n.id === activeDragId);
  const activeNote = useMemo(
    () => (draggedNote && draggedNote.isPinned !== isDraggedPinned ? { ...draggedNote, isPinned: isDraggedPinned } : draggedNote),
    [draggedNote, isDraggedPinned],
  );
  const selectedNotes = useMemo(
    () => notes.filter((n) => selectedNoteIds.includes(n.id)),
    [notes, selectedNoteIds],
  );

  const orderKey = `${shownPinned.map((n) => n.id).join()}|${shownOthers.map((n) => n.id).join()}`;
  useGridReflow(gridRef, orderKey, `${scope}\n${visibleCount}`, dropRef);

  const renderCard = (note: Note, index: number) => (
    <NoteCard
      key={note.id}
      note={note.id === activeDragId && activeNote ? activeNote : note}
      onOpen={handleNoteClick}
      onConflict={setResolvingConflictNoteId}
      isMobile={isMobile}
      isSelected={selectedNoteIds.includes(note.id)}
      isAnyDragging={activeDragId !== null}
      index={skipEntrance ? 0 : index}
      skipEntrance={skipEntrance}
    />
  );

  // The divider stays while the only pinned note is dragged away, so it can be put back
  const hasDivider = (pinned.length > 0 && shownOthers.length > 0) || !!draggedNote?.isPinned;
  // One list for both sections: a card that changes sides keeps its element
  const cells = [
    ...shownPinned.map(renderCard),
    hasDivider && (
      <div key="divider" data-grid-divider className="col-span-full flex items-center gap-3">
        <div className="flex-1 h-px bg-border" />
        <span className="text-[10px] font-semibold text-muted uppercase tracking-wider">{t('Others')}</span>
        <div className="flex-1 h-px bg-border" />
      </div>
    ),
    ...shownOthers.map((note, i) => renderCard(note, shownPinned.length + i)),
  ];

  const emptyText = searchQuery
    ? t('No matching notes found.')
    : activeView === 'archive' ? t('The archive is empty.') : t('No notes yet. Create one!');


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
          onDragStart={handleDragStart}
          onDragMove={handleDragMove}
          onDragEnd={handleDragEnd}
          onDragCancel={({ active }) => finishDrag(active.id as string)}
        >
          <div ref={gridRef} className="relative" onPointerDownCapture={() => { suppressClickRef.current = null; }}>
            <div className="note-grid">{cells}</div>

          {hasMore && <div ref={observeSentinel} className="h-px" />}
          </div>

          <DragOverlay dropAnimation={null}>
            {activeNote ? (
              <div
                ref={overlayRef}
                className={cn(
                  `note-${activeNote.color || 'default'}`,
                  'card-lift flex flex-col overflow-hidden rounded-2xl p-4 ring-1 ring-accent/30',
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
