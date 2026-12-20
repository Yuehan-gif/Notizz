'use client';

import { useMemo, useState, useEffect, useRef, useCallback } from 'react';
import {
  DndContext, closestCenter, PointerSensor, TouchSensor, KeyboardSensor,
  useSensor, useSensors, DragEndEvent, DragOverlay, DragStartEvent,
} from '@dnd-kit/core';
import {
  SortableContext, rectSortingStrategy, arrayMove,
} from '@dnd-kit/sortable';
import { useStore } from '@/store/useStore';
import { stripHtml, extractHashtags } from '@/lib/utils';
import NoteCard from './NoteCard';
import NoteActionBar from './NoteActionBar';
import Fab from './Fab';
import NoteEditorModal from '../editor/NoteEditorModal';
import MergeConflictModal from '../editor/MergeConflictModal';
import { useNavigation } from '@/components/layout/NavigationContext';
import { registerBackHandler } from '@/lib/backHandler';
import { AlertTriangle } from 'lucide-react';

const NAV_SWIPE_THRESHOLD = 80;

export default function NoteGrid() {
  const notes = useStore((s) => s.notes);
  const activeView = useStore((s) => s.activeView);
  const searchQuery = useStore((s) => s.searchQuery);
  const reorderNotes = useStore((s) => s.reorderNotes);
  const swipeMode = useStore((s) => s.swipeMode);
  const defaultFolder = useStore((s) => s.defaultFolder);
  const showNextcloudSync = useStore((s) => s.showNextcloudSync);
  const setActiveView = useStore((s) => s.setActiveView);
  const { openSidebar, openSettings } = useNavigation();

  const editingNoteId = useStore((s) => s.editingNoteId);
  const setEditingNoteId = useStore((s) => s.setEditingNoteId);
  const [activeDragId, setActiveDragId] = useState<string | null>(null);
  const [dragHeight, setDragHeight] = useState<number | null>(null);
  const [isMobile, setIsMobile] = useState(false);
  const [isNewNote, setIsNewNote] = useState(false);
  const [isEditorClosing, setIsEditorClosing] = useState(false);
  const [resolvingConflictNoteId, setResolvingConflictNoteId] = useState<string | null>(null);
  const cardRectRef = useRef<DOMRect | null>(null);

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
  const editingNoteIdRef = useRef(editingNoteId);
  editingNoteIdRef.current = editingNoteId;
  const resolvingConflictNoteIdRef = useRef(resolvingConflictNoteId);
  resolvingConflictNoteIdRef.current = resolvingConflictNoteId;
  const selectedNoteIdsRef = useRef(selectedNoteIds);
  selectedNoteIdsRef.current = selectedNoteIds;
  const activeViewRef = useRef(activeView);
  activeViewRef.current = activeView;
  const defaultFolderRef = useRef(defaultFolder);
  defaultFolderRef.current = defaultFolder;

  // Register back handlers: conflict resolution (45), selection (40), view navigation (10)
  // NOTE: Editor (50) is NOT registered here — the NoteEditorModal manages
  // its own popstate listener so it can run cleanup (flush save, delete empty
  // notes, close animation) before unmounting.
  useEffect(() => {
    const unregConflict = registerBackHandler(45, () => {
      if (resolvingConflictNoteIdRef.current) {
        setResolvingConflictNoteId(null);
        return true;
      }
      return false;
    });
    const unregSelection = registerBackHandler(40, () => {
      if (selectedNoteIdsRef.current.length > 0) {
        setSelectedNoteIds([]);
        return true;
      }
      return false;
    });
    const unregView = registerBackHandler(10, () => {
      if (activeViewRef.current !== defaultFolderRef.current) {
        setActiveView(defaultFolderRef.current);
        return true;
      }
      return false;
    });
    return () => { unregConflict(); unregSelection(); unregView(); };
  }, [setActiveView]);

  // Track mobile breakpoint
  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < 768);
    check();
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, []);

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
        (n) => !n.isArchived && extractHashtags(n.title, n.content).includes(tagFilter)
      );
    } else {
      result = result.filter((n) => n.folder === activeView && !n.isArchived);
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      result = result.filter(
        (n) => (n.title || '').toLowerCase().includes(q) || stripHtml(n.content).toLowerCase().includes(q),
      );
    }
    return [...result].sort((a, b) => a.order - b.order);
  }, [notes, activeView, searchQuery]);

  const pinned = useMemo(() => filtered.filter((n) => n.isPinned), [filtered]);
  const others = useMemo(() => filtered.filter((n) => !n.isPinned), [filtered]);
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

    // Haptic feedback on mobile
    if (isMobile && navigator.vibrate) {
      navigator.vibrate(30);
    }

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
    setEditingNoteId(id);
  };

  const handleNoteClick = useCallback((noteId: string) => {
    // Suppress click that fires right after a dnd-kit drag/long-press
    if (suppressClickRef.current === noteId) {
      suppressClickRef.current = null;
      return;
    }

    // If action bar is open (multi-select mode)
    if (selectedNoteIds.length > 0) {
      setSelectedNoteIds((prev) =>
        prev.includes(noteId)
          ? prev.filter((id) => id !== noteId) // deselect
          : [...prev, noteId],                  // add to selection
      );
      return;
    }

    // Normal click → open editor
    const cardEl = document.querySelector(`[data-note-id="${noteId}"]`);
    cardRectRef.current = cardEl ? cardEl.getBoundingClientRect() : null;
    setEditingNoteId(noteId);
  }, [selectedNoteIds]);

  // Clicking the background deselects all
  const handleBackgroundClick = useCallback((e: React.MouseEvent) => {
    if (e.target === e.currentTarget && selectedNoteIds.length > 0) {
      setSelectedNoteIds([]);
    }
  }, [selectedNoteIds]);

  // Clear selection when view changes
  useEffect(() => {
    setSelectedNoteIds([]);
  }, [activeView]);

  // ── Container-level swipe for navigation ──
  // Mode 'both': only from empty areas (no note card ancestor)
  // Mode 'none': from anywhere (cards don't capture swipes)
  // Mode 'left-only': right swipe handled by cards, left swipe on empty → settings
  const containerTouchRef = useRef<{
    x: number;
    y: number;
    direction: 'none' | 'horizontal' | 'vertical';
  } | null>(null);

  const handleContainerTouchStart = useCallback((e: React.TouchEvent) => {
    if (activeDragId) return;
    if (e.touches.length === 1) {
      containerTouchRef.current = {
        x: e.touches[0].clientX,
        y: e.touches[0].clientY,
        direction: 'none',
      };
    }
  }, [activeDragId]);

  const handleContainerTouchMove = useCallback((e: React.TouchEvent) => {
    if (activeDragId) return;
    const start = containerTouchRef.current;
    if (!start) return;

    if (start.direction === 'none') {
      const dx = e.touches[0].clientX - start.x;
      const dy = e.touches[0].clientY - start.y;
      const absX = Math.abs(dx);
      const absY = Math.abs(dy);

      if (absX > 10 || absY > 10) {
        if (absY > absX) {
          start.direction = 'vertical';
        } else {
          start.direction = 'horizontal';
        }
      }
    }
  }, [activeDragId]);

  const handleContainerTouchEnd = useCallback((e: React.TouchEvent) => {
    if (activeDragId) {
      containerTouchRef.current = null;
      return;
    }
    const start = containerTouchRef.current;
    if (!start) return;
    containerTouchRef.current = null;

    if (start.direction !== 'horizontal') return;

    const endX = e.changedTouches[0].clientX;
    const endY = e.changedTouches[0].clientY;
    const dx = endX - start.x;
    const dy = endY - start.y;

    // Must be a horizontal swipe (not a vertical scroll)
    if (Math.abs(dx) < NAV_SWIPE_THRESHOLD || Math.abs(dy) > Math.abs(dx)) return;

    // Block navigation swipe while notes are selected (multi-select / reorder mode)
    if (selectedNoteIds.length > 0) return;

    // Check if touch originated on a note card
    const target = e.target as HTMLElement;
    const isOnCard = !!target.closest('[data-note-id]');

    // When swipe-to-archive is active on cards ('both' or 'left-only'),
    // do NOT hijack card swipes for navigation.
    // When swipeMode is 'none', cards don't capture swipes, so navigation
    // from card areas is fine.
    if (isOnCard && swipeMode !== 'none') return;

    // Trigger sidebar (right swipe) or settings (left swipe)
    if (dx > 0) openSidebar();
    else openSettings();
  }, [activeDragId, swipeMode, selectedNoteIds, openSidebar, openSettings]);

  const activeNote = activeDragId ? notes.find((n) => n.id === activeDragId) : null;
  const selectedNotes = useMemo(
    () => notes.filter((n) => selectedNoteIds.includes(n.id)),
    [notes, selectedNoteIds],
  );

  // Separate ID lists for each SortableContext
  const pinnedIds = useMemo(() => pinned.map((n) => n.id), [pinned]);
  const otherIds = useMemo(() => others.map((n) => n.id), [others]);

  const hasPinned = pinned.length > 0;
  const hasOthers = others.length > 0;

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
        className="flex-1 overflow-y-auto px-4 pt-4 pb-20 md:px-6"
        onClick={handleBackgroundClick}
        onTouchStart={isMobile ? handleContainerTouchStart : undefined}
        onTouchMove={isMobile ? handleContainerTouchMove : undefined}
        onTouchEnd={isMobile ? handleContainerTouchEnd : undefined}
      >
        {filtered.length === 0 && !hasConflicts && (
          <div className="flex flex-col items-center justify-center py-20 text-muted">
            <p className="text-sm">{searchQuery ? 'No matching notes found.' : 'No notes yet. Create one!'}</p>
          </div>
        )}

        {hasConflicts && (
          <div className="mb-4 flex items-center justify-between rounded-2xl bg-amber-500/10 border border-amber-500/25 p-4 glass shadow-lg">
            <div className="flex items-center gap-3">
              <div className="bg-amber-500/15 border border-amber-500/35 rounded-xl p-2 text-amber-400">
                <AlertTriangle size={18} className="animate-pulse" />
              </div>
              <div>
                <p className="text-sm font-bold text-foreground leading-tight">Sync Conflicts Detected</p>
                <p className="text-[11px] text-muted">
                  There are overlapping sync conflicts in {conflictedNotes.length} note{conflictedNotes.length > 1 ? 's' : ''}.
                </p>
              </div>
            </div>
            <button
              onClick={() => setResolvingConflictNoteId(conflictedNotes[0].id)}
              className="shrink-0 rounded-xl bg-amber-500 px-3.5 py-2 text-xs font-bold text-black transition-all hover:bg-amber-400 active:scale-95 shadow-[inset_0_1px_0_rgba(255,255,255,0.3),_0_2px_6px_rgba(245,158,11,0.2)]"
            >
              Resolve Now
            </button>
          </div>
        )}

        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragStart={handleDragStart}
          onDragEnd={handleDragEnd}
        >
          {/* Pinned section */}
          {hasPinned && (
            <SortableContext items={pinnedIds} strategy={rectSortingStrategy}>
              <div className="mb-2">
                <div className="note-grid">
                  {pinned.map((note, i) => (
                    <NoteCard
                      key={note.id}
                      note={note}
                      onClick={() => handleNoteClick(note.id)}
                      onConflictClick={() => setResolvingConflictNoteId(note.id)}
                      isMobile={isMobile}
                      isSelected={selectedNoteIds.includes(note.id)}
                      isAnyDragging={!!activeDragId}
                      index={i}
                      skipEntrance={skipEntrance}
                    />
                  ))}
                </div>
              </div>
            </SortableContext>
          )}

          {/* Divider */}
          {hasPinned && hasOthers && (
            <div className="flex items-center gap-3 mb-3">
              <div className="flex-1 h-px bg-border" />
              <span className="text-[10px] font-semibold text-muted/60 uppercase tracking-wider">Others</span>
              <div className="flex-1 h-px bg-border" />
            </div>
          )}

          {/* Others section */}
          {hasOthers && (
            <SortableContext items={otherIds} strategy={rectSortingStrategy}>
              <div>
                <div className="note-grid">
                  {others.map((note, i) => (
                    <NoteCard
                      key={note.id}
                      note={note}
                      onClick={() => handleNoteClick(note.id)}
                      onConflictClick={() => setResolvingConflictNoteId(note.id)}
                      isMobile={isMobile}
                      isSelected={selectedNoteIds.includes(note.id)}
                      isAnyDragging={!!activeDragId}
                      index={pinned.length + i}
                      skipEntrance={skipEntrance}
                    />
                  ))}
                </div>
              </div>
            </SortableContext>
          )}

          <DragOverlay dropAnimation={null}>
            {activeNote ? (
              <div
                className="opacity-80"
                style={dragHeight ? { minHeight: dragHeight } : undefined}
              >
                <NoteCard note={activeNote} onClick={() => {}} isDragOverlay />
              </div>
            ) : null}
          </DragOverlay>
        </DndContext>
      </div>

      {filtered.length === 0 && hasConflicts && (
        <div className="flex flex-col items-center justify-center py-12 text-muted pointer-events-none">
          <p className="text-sm">{searchQuery ? 'No matching notes found.' : 'No notes yet. Create one!'}</p>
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
          noteId={editingNoteId}
          isNew={isNewNote}
          sourceRect={cardRectRef.current}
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
