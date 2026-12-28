'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import { TriangleAlert } from 'lucide-react';
import { useT } from '@/lib/i18n';
import { getSaveStatus, subscribeSaveStatus } from '@/lib/storage/persistStorage';

/** Saving normally takes a moment. Only say something if it takes longer than this. */
const PATIENCE_MS = 3000;

/** Says nothing as long as everything reaches the device storage. */
export default function SaveIndicator({ isDirty }: { /** There are edits the store does not have yet */ isDirty: boolean }) {
  const t = useT();
  const status = useSyncExternalStore(subscribeSaveStatus, getSaveStatus, () => 'saved' as const);
  const isPending = isDirty || status === 'saving';

  const [isLate, setIsLate] = useState(false);
  if (!isPending && isLate) setIsLate(false);
  useEffect(() => {
    if (!isPending) return;
    const timer = setTimeout(() => setIsLate(true), PATIENCE_MS);
    return () => clearTimeout(timer);
  }, [isPending]);

  if (status !== 'failed' && !isLate) return null;
  return (
    <div role="status" className="fade-in flex h-8 items-center justify-center gap-1.5 bg-[var(--editor-bg)] text-[13px] text-foreground">
      <TriangleAlert size={15} className={status === 'failed' ? 'text-red-400' : 'text-amber-400'} />
      {status === 'failed' ? t('Not saved') : t('Not saved yet …')}
    </div>
  );
}
