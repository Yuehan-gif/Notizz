'use client';

import { useSyncExternalStore } from 'react';
import { AlertTriangle } from 'lucide-react';
import { getSaveStatus, subscribeSaveStatus } from '@/lib/storage/persistStorage';

/**
 * Shown for as long as changes cannot be written to storage. Sits in the
 * normal layout flow so it never covers the text being edited.
 */
export default function SaveErrorBanner() {
  const failed = useSyncExternalStore(subscribeSaveStatus, getSaveStatus, () => 'saved') === 'failed';
  if (!failed) return null;

  return (
    <div
      role="alert"
      className="fade-in flex shrink-0 items-start gap-3 bg-red-600 px-4 py-2.5 text-white"
    >
      <AlertTriangle size={16} className="mt-0.5 shrink-0" />
      <p className="text-xs font-medium leading-relaxed">
        Deine letzten Änderungen sind noch nicht gespeichert. Vielleicht ist der Speicher voll. Gib
        Platz frei und lass Notizz offen, es wird weiter versucht.
      </p>
    </div>
  );
}
