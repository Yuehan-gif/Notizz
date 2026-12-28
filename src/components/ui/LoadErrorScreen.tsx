'use client';

import { DatabaseBackup, RefreshCw, TriangleAlert } from 'lucide-react';
import { exportRawData } from '@/lib/storage/rawExport';

/** Shown instead of the app when the notes cannot be read. Nothing is overwritten in this state. */
export default function LoadErrorScreen({ error }: { error: Error }) {
  return (
    <div className="flex h-dvh flex-col items-center justify-center gap-4 p-8 text-center">
      <TriangleAlert size={32} className="text-amber-400" />
      <h1 className="text-lg font-semibold">Deine Notizen konnten nicht geladen werden</h1>
      <p className="max-w-sm text-sm text-muted">
        Es wurde nichts gelöscht oder überschrieben. Versuch es noch einmal. Klappt es weiterhin nicht,
        sichere die gespeicherten Daten als Datei.
      </p>
      <p className="max-w-sm break-words font-mono text-xs text-muted">{error.message}</p>
      <div className="flex flex-wrap justify-center gap-2">
        <button
          onClick={() => window.location.reload()}
          className="flex items-center gap-2 rounded-xl bg-accent px-4 py-2 text-sm font-medium text-accent-fg active:scale-95 transition-transform"
        >
          <RefreshCw size={16} /> Erneut versuchen
        </button>
        <button
          onClick={() => void exportRawData()}
          className="flex items-center gap-2 rounded-xl border border-border px-4 py-2 text-sm font-medium active:scale-95 transition-transform"
        >
          <DatabaseBackup size={16} /> Daten sichern
        </button>
      </div>
    </div>
  );
}
