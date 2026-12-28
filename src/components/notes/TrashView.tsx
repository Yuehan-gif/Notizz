'use client';

import { useState } from 'react';
import { RotateCcw, Trash2 } from 'lucide-react';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import { useT } from '@/lib/i18n';
import { countNotes, restoreFromTrash } from '@/lib/noteActions';
import { noteSearchText } from '@/lib/utils';
import { TRASH_DAYS, useStore } from '@/store/useStore';
import NoteCardContent from './NoteCardContent';

const DAY_MS = 24 * 60 * 60 * 1000;

export default function TrashView() {
  const t = useT();
  const trash = useStore((s) => s.trash);
  const query = useStore((s) => s.searchQuery.trim().toLowerCase());
  const deleteForever = useStore((s) => s.deleteForever);
  const [pendingIds, setPendingIds] = useState<string[] | null>(null);
  // Fixed while the view is open, so the remaining days do not depend on re-rendering
  const [now] = useState(() => Date.now());

  const shown = trash
    .filter((n) => !query || noteSearchText(n).includes(query))
    .sort((a, b) => b.deletedAt - a.deletedAt);

  return (
    <div data-nav-swipe className="h-full overflow-y-auto px-4 pt-4 pb-[calc(5rem+var(--safe-bottom))] md:px-6 touch-pan-y">
      {trash.length === 0 ? (
        <p className="py-20 text-center text-sm text-muted">{t('The trash is empty.')}</p>
      ) : (
        <div className="mb-4 flex items-center justify-between gap-3">
          <p className="text-xs text-muted">
            {t('Notes are deleted for good after {days} days.', { days: TRASH_DAYS })}
          </p>
          <button
            onClick={() => setPendingIds(trash.map((n) => n.id))}
            className="shrink-0 rounded-xl px-3 py-1.5 text-xs font-semibold text-red-400 hover:bg-red-500/10 active:scale-95 transition-transform"
          >
            {t('Empty')}
          </button>
        </div>
      )}
      {trash.length > 0 && shown.length === 0 && (
        <p className="py-16 text-center text-sm text-muted">{t('No matching notes found.')}</p>
      )}

      <div className="note-grid">
        {shown.map((note) => {
          const daysLeft = Math.max(1, Math.ceil((note.deletedAt - now) / DAY_MS) + TRASH_DAYS);
          return (
            <div key={note.id} className={`note-${note.color || 'default'} card-3d flex min-w-0 flex-col rounded-[1.25rem] p-4`}>
              <NoteCardContent note={note} />
              <div className="mt-3 flex items-center gap-1 border-t border-border pt-2">
                <span className="flex-1 text-[10px] text-muted">
                  {daysLeft === 1 ? t('1 day left') : t('{n} days left', { n: daysLeft })}
                </span>
                <button
                  onClick={() => restoreFromTrash([note.id])}
                  className="rounded-lg p-2 text-accent hover:bg-accent/10 active:scale-95 transition-transform"
                  aria-label={t('Restore')}
                  title={t('Restore')}
                >
                  <RotateCcw size={16} />
                </button>
                <button
                  onClick={() => setPendingIds([note.id])}
                  className="rounded-lg p-2 text-red-400 hover:bg-red-500/10 active:scale-95 transition-transform"
                  aria-label={t('Delete for good')}
                  title={t('Delete for good')}
                >
                  <Trash2 size={16} />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <ConfirmDialog
        open={pendingIds !== null}
        onOpenChange={(open) => { if (!open) setPendingIds(null); }}
        title={t('Delete {notes} for good?', { notes: countNotes(pendingIds?.length ?? 0) })}
        description={t('This cannot be undone.')}
        confirmLabel={t('Delete for good')}
        onConfirm={() => {
          deleteForever(pendingIds ?? []);
          setPendingIds(null);
        }}
      />
    </div>
  );
}
