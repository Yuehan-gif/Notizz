'use client';

import { useState } from 'react';
import { CheckCircle, Copy } from 'lucide-react';
import { findDuplicateNotes } from '@/lib/duplicates';
import { countNotes, updateReminders } from '@/lib/noteActions';
import { useStore } from '@/store/useStore';
import { SettingsBlock, SettingsButton, StatusLine } from './ui';

type Step =
  | { kind: 'idle' }
  | { kind: 'found'; count: number }
  | { kind: 'removed'; ids: string[] }
  | { kind: 'restored'; count: number };

/** Scan, confirm, move the copies to the trash, with undo. */
export default function DuplicateFinder() {
  const [step, setStep] = useState<Step>({ kind: 'idle' });

  const scan = () => {
    const { notes, ncSyncMap } = useStore.getState();
    setStep({ kind: 'found', count: findDuplicateNotes(notes, (id) => id in ncSyncMap).length });
  };

  const remove = () => {
    const ids = useStore.getState().deduplicateNotes();
    updateReminders(ids);
    setStep({ kind: 'removed', ids });
  };

  const undo = (ids: string[]) => {
    useStore.getState().restoreFromTrash(ids);
    updateReminders(ids);
    setStep({ kind: 'restored', count: ids.length });
  };

  return (
    <SettingsBlock icon={Copy} label="Doppelte Notizen" hint="Findet vollständig gleiche Notizen, etwa nach einem Import.">
      {step.kind === 'found' && step.count > 0 ? (
        <>
          <p className="text-xs">
            {step.count === 1 ? '1 Kopie' : `${step.count} Kopien`} gefunden. Von jeder Notiz bleibt eine erhalten.
          </p>
          <div className="flex gap-2">
            <SettingsButton onClick={() => setStep({ kind: 'idle' })}>Abbrechen</SettingsButton>
            <SettingsButton variant="primary" onClick={remove}>In den Papierkorb</SettingsButton>
          </div>
        </>
      ) : (
        <SettingsButton onClick={scan}>Suchen</SettingsButton>
      )}
      {step.kind === 'found' && step.count === 0 && (
        <StatusLine icon={CheckCircle} tone="ok">Keine doppelten Notizen gefunden.</StatusLine>
      )}
      {step.kind === 'removed' && (
        <div className="flex items-center justify-between gap-2">
          <StatusLine icon={CheckCircle} tone="ok">{countNotes(step.ids.length)} in den Papierkorb gelegt.</StatusLine>
          <button onClick={() => undo(step.ids)} className="rounded-lg px-2 py-1 text-xs font-semibold text-accent hover:bg-accent/10">
            Rückgängig
          </button>
        </div>
      )}
      {step.kind === 'restored' && (
        <StatusLine icon={CheckCircle} tone="ok">{countNotes(step.count)} wiederhergestellt.</StatusLine>
      )}
    </SettingsBlock>
  );
}
