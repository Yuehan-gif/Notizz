'use client';

import { DatabaseBackup, RefreshCw, TriangleAlert } from 'lucide-react';
import { useT } from '@/lib/i18n';
import { exportRawData } from '@/lib/storage/rawExport';

/** Shown instead of the app when the notes cannot be read. Nothing is overwritten in this state. */
export default function LoadErrorScreen({ error }: { error: Error }) {
  const t = useT();
  return (
    <div className="flex h-dvh flex-col items-center justify-center gap-4 p-8 text-center">
      <TriangleAlert size={32} className="text-amber-400" />
      <h1 className="text-lg font-semibold">{t('Your notes could not be loaded')}</h1>
      <p className="max-w-sm text-sm text-muted">
        {t('Nothing was deleted or overwritten. Please try again. If it still does not work, save the stored data as a file.')}
      </p>
      <p className="max-w-sm break-words font-mono text-xs text-muted">{error.message}</p>
      <div className="flex flex-wrap justify-center gap-2">
        <button
          onClick={() => window.location.reload()}
          className="flex items-center gap-2 rounded-xl bg-accent px-4 py-2 text-sm font-medium text-accent-fg active:scale-95 transition-transform"
        >
          <RefreshCw size={16} /> {t('Try again')}
        </button>
        <button
          onClick={() => void exportRawData()}
          className="flex items-center gap-2 rounded-xl border border-border px-4 py-2 text-sm font-medium active:scale-95 transition-transform"
        >
          <DatabaseBackup size={16} /> {t('Save data')}
        </button>
      </div>
    </div>
  );
}
