'use client';

import { memo, useRef, useState } from 'react';
import { useDraggable } from '@dnd-kit/core';
import { Archive, ArchiveRestore } from 'lucide-react';
import { motion, useMotionValue, useMotionValueEvent, useTransform, type MotionValue, type PanInfo } from 'framer-motion';
import { archiveNotes } from '@/lib/noteActions';
import { cn, vibrate } from '@/lib/utils';
import { useStore, type Note } from '@/store/useStore';
import NoteCardContent from './NoteCardContent';

/** Card has to be dragged this far for the swipe to count */
const ARCHIVE_DISTANCE = 100;

interface NoteCardProps {
  note: Note;
  onOpen: (id: string) => void;
  onConflict: (id: string) => void;
  isMobile: boolean;
  isSelected: boolean;
  /** Any card is being moved with drag and drop */
  isAnyDragging: boolean;
  index: number;
  /** No entrance animation once the first screen is there */
  skipEntrance: boolean;
}

/** Colour and icon behind a card while it is swiped. Changes once letting go would archive. */
function SwipeBackdrop({ x, isArchived, leftOnly }: { x: MotionValue<number>; isArchived: boolean; leftOnly: boolean }) {
  const [armed, setArmed] = useState(false);
  const [toRight, setToRight] = useState(false);
  const opacity = useTransform(x, (v) => (leftOnly && v > 0 ? 0 : Math.min(1, Math.abs(v) / 24)));
  const Icon = isArchived ? ArchiveRestore : Archive;

  useMotionValueEvent(x, 'change', (v) => {
    const nowArmed = Math.abs(v) > ARCHIVE_DISTANCE;
    if (nowArmed && !armed) vibrate(10);
    setArmed(nowArmed);
    setToRight(v > 0);
  });

  return (
    <motion.div
      aria-hidden
      style={{ opacity }}
      className={cn(
        'absolute inset-0 flex items-center rounded-2xl px-5 transition-colors duration-150',
        toRight ? 'justify-start' : 'justify-end',
        armed ? 'bg-accent text-accent-fg' : 'bg-surface-hover text-muted',
      )}
    >
      <Icon size={22} className={cn('transition-transform duration-150', armed && 'scale-125')} />
    </motion.div>
  );
}

function NoteCard({
  note, onOpen, onConflict, isMobile, isSelected, isAnyDragging, index, skipEntrance,
}: NoteCardProps) {
  const swipeMode = useStore((s) => s.swipeMode);
  const swipedRef = useRef(false);
  const x = useMotionValue(0);

  // NoteGrid lays the cards out in their new order while one is dragged
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: note.id });

  const canSwipe = isMobile && !isAnyDragging && swipeMode !== 'none';
  const leftOnly = swipeMode === 'left-only';

  const handleClick = () => {
    if (swipedRef.current) {
      swipedRef.current = false;
      return;
    }
    if (note.conflict) onConflict(note.id);
    else onOpen(note.id);
  };

  const handleSwipeEnd = (_: unknown, { offset }: PanInfo) => {
    // framer-motion keeps watching the finger while the card is moved by drag and drop
    if (!canSwipe || Math.abs(offset.y) > Math.abs(offset.x)) return;
    if (offset.x < -ARCHIVE_DISTANCE || (!leftOnly && offset.x > ARCHIVE_DISTANCE)) {
      swipedRef.current = true;
      vibrate(25);
      archiveNotes([note.id], !note.isArchived, offset.x);
    }
  };

  return (
    <div
      ref={setNodeRef}
      data-note-id={note.id}
      {...attributes}
      {...listeners}
      onPointerDownCapture={() => { swipedRef.current = false; }}
      onClick={handleClick}
      className={cn('relative flex min-w-0 cursor-pointer select-none rounded-2xl', !skipEntrance && 'note-card-enter')}
      style={{
        opacity: isDragging ? 0 : 1,
        animationDelay: skipEntrance ? undefined : `${Math.min(index * 30, 300)}ms`,
      }}
    >
      {canSwipe && <SwipeBackdrop x={x} isArchived={note.isArchived} leftOnly={leftOnly} />}
      <motion.div
        data-card-face
        className={cn(
          `note-${note.color || 'default'}`,
          'relative flex w-full min-w-0 flex-col overflow-hidden rounded-2xl p-4',
          note.isPinned ? 'card-pinned-3d' : 'card-3d',
          isSelected && '!border-accent/90 !border-2',
        )}
        style={{ x, backgroundColor: 'var(--note-bg)' }}
        initial={false}
        animate={{ y: note.isPinned ? -4 : 0 }}
        whileHover={isMobile ? undefined : { scale: 1.025, y: note.isPinned ? -6 : -2 }}
        whileTap={{ scale: 0.97 }}
        transition={{ type: 'spring', stiffness: 380, damping: 26 }}
        drag={canSwipe ? 'x' : false}
        dragDirectionLock
        dragConstraints={{ left: 0, right: 0 }}
        dragElastic={leftOnly ? { left: 1, right: 0 } : 1}
        onDragEnd={handleSwipeEnd}
      >
        <NoteCardContent note={note} />
      </motion.div>
    </div>
  );
}

export default memo(NoteCard);
