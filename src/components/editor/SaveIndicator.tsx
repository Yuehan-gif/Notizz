'use client';

import { useSyncExternalStore } from 'react';
import { Check, Loader2, TriangleAlert } from 'lucide-react';
import { formatDateTime, useT } from '@/lib/i18n';
import { getSaveStatus, subscribeSaveStatus } from '@/lib/storage/persistStorage';

interface SaveIndicatorProps {
  /** There are edits the store does not have yet */
  isDirty: boolean;
  updatedAt: number;
}

/** Only says "saved" once the note has reached the device storage. */
export default function SaveIndicator({ isDirty, updatedAt }: SaveIndicatorProps) {
  const t = useT();
  const status = useSyncExternalStore(subscribeSaveStatus, getSaveStatus, () => 'saved' as const);

  let content;
  if (status === 'failed') {
    content = <><TriangleAlert size={11} className="text-red-400" /> {t('Not saved')}</>;
  } else if (isDirty || status === 'saving') {
    content = <><Loader2 size={11} className="animate-spin" /> {t('Saving …')}</>;
  } else {
    const time = formatDateTime(updatedAt);
    content = <><Check size={11} className="text-accent" /> {t('Saved')} · {time}</>;
  }

  return (
    <div className="flex h-6 items-center justify-center gap-1 bg-[var(--note-bg)] text-[10px] text-muted tabular-nums">
      {content}
    </div>
  );
}
