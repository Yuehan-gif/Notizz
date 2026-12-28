'use client';

import { useState } from 'react';
import { CheckCircle, Copy } from 'lucide-react';
import { findDuplicateNotes } from '@/lib/duplicates';
import { useT } from '@/lib/i18n';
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
  const t = useT();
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
    <SettingsBlock icon={Copy} label={t('Duplicate notes')} hint={t('Finds notes that are exactly the same, for example after an import.')}>
      {step.kind === 'found' && step.count > 0 ? (
        <>
          <p className="text-xs">
            {step.count === 1
              ? t('1 copy found. One of each note is kept.')
              : t('{n} copies found. One of each note is kept.', { n: step.count })}
          </p>
          <div className="flex gap-2">
            <SettingsButton onClick={() => setStep({ kind: 'idle' })}>{t('Cancel')}</SettingsButton>
            <SettingsButton variant="primary" onClick={remove}>{t('Move to trash')}</SettingsButton>
          </div>
        </>
      ) : (
        <SettingsButton onClick={scan}>{t('Search')}</SettingsButton>
      )}
      {step.kind === 'found' && step.count === 0 && (
        <StatusLine icon={CheckCircle} tone="ok">{t('No duplicate notes found.')}</StatusLine>
      )}
      {step.kind === 'removed' && (
        <div className="flex items-center justify-between gap-2">
          <StatusLine icon={CheckCircle} tone="ok">{t('{notes} moved to trash', { notes: countNotes(step.ids.length) })}</StatusLine>
          <button onClick={() => undo(step.ids)} className="rounded-lg px-2 py-1 text-xs font-semibold text-accent hover:bg-accent/10">
            {t('Undo')}
          </button>
        </div>
      )}
      {step.kind === 'restored' && (
        <StatusLine icon={CheckCircle} tone="ok">{t('{notes} restored', { notes: countNotes(step.count) })}</StatusLine>
      )}
    </SettingsBlock>
  );
}
