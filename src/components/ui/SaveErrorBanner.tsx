'use client';

import { useSyncExternalStore } from 'react';
import { AlertTriangle } from 'lucide-react';
import { useT } from '@/lib/i18n';
import { getSaveStatus, subscribeSaveStatus } from '@/lib/storage/persistStorage';

/**
 * Shown for as long as changes cannot be written to storage. Sits in the
 * normal layout flow so it never covers the text being edited.
 */
export default function SaveErrorBanner() {
  const t = useT();
  const failed = useSyncExternalStore(subscribeSaveStatus, getSaveStatus, () => 'saved') === 'failed';
  if (!failed) return null;

  return (
    <div
      role="alert"
      className="fade-in flex shrink-0 items-start gap-3 bg-red-600 px-4 py-2.5 text-white"
    >
      <AlertTriangle size={16} className="mt-0.5 shrink-0" />
      <p className="text-xs font-medium leading-relaxed">
        {t('Your latest changes are not saved yet. The storage may be full. Free up some space and keep Notizz open, it will keep trying.')}
      </p>
    </div>
  );
}
