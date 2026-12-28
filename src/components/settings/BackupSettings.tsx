'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { AlertCircle, Check, Download, FileJson, FileText, History, Upload } from 'lucide-react';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import { listBackups, restoreFromBackup } from '@/lib/backup';
import { countNotes, updateReminders } from '@/lib/noteActions';
import type { Backup } from '@/lib/storage/db';
import { useStore } from '@/store/useStore';
import { exportNotesAsJson, exportNotesAsMarkdown } from '@/utils/noteExport';
import { parseImportFiles } from '@/utils/noteImport';
import { SettingsBlock, SettingsButton, SettingsGroup, StatusLine } from './ui';

type Status = { tone: 'ok' | 'error'; text: string } | null;

const formatDate = (ts: number) =>
  new Date(ts).toLocaleString('de-DE', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

function StatusMessage({ status }: { status: Status }) {
  if (!status) return null;
  return <StatusLine icon={status.tone === 'ok' ? Check : AlertCircle} tone={status.tone}>{status.text}</StatusLine>;
}

function AutomaticBackups() {
  const [backups, setBackups] = useState<Backup[]>([]);
  const [selected, setSelected] = useState<Backup | null>(null);
  const [status, setStatus] = useState<Status>(null);

  const refresh = useCallback(() => {
    listBackups().then(setBackups, () => setStatus({ tone: 'error', text: 'Backups konnten nicht gelesen werden.' }));
  }, []);
  useEffect(refresh, [refresh]);

  const restore = async (backup: Backup) => {
    setSelected(null);
    const before = useStore.getState().notes.map((n) => n.id);
    try {
      await restoreFromBackup(backup);
      updateReminders([...new Set([...before, ...backup.data.notes.map((n) => n.id)])]);
      setStatus({ tone: 'ok', text: `Stand vom ${formatDate(backup.createdAt)} wiederhergestellt.` });
    } catch {
      setStatus({ tone: 'error', text: 'Wiederherstellen fehlgeschlagen. Es wurde nichts geändert.' });
    }
    refresh();
  };

  return (
    <SettingsBlock
      icon={History}
      label="Automatische Backups"
      hint={
        Capacitor.isNativePlatform()
          ? 'Einmal am Tag, auch als Datei unter Dokumente/Notizz. Die letzten 7 bleiben erhalten.'
          : 'Einmal am Tag in diesem Browser, die letzten 7 bleiben erhalten. Gegen gelöschte Browserdaten hilft nur ein Export.'
      }
    >
      {backups.length === 0 && <p className="text-xs text-muted">Noch kein Backup vorhanden.</p>}
      <ul className="space-y-1">
        {backups.map((backup) => (
          <li key={backup.id} className="flex items-center gap-2 text-xs">
            <span className="flex-1">
              {formatDate(backup.createdAt)}
              <span className="text-muted">
                {' · '}{countNotes(backup.data.notes.length)}
                {backup.reason === 'before-restore' && ' · vor Wiederherstellung'}
              </span>
            </span>
            <button
              onClick={() => setSelected(backup)}
              className="rounded-lg px-2 py-1.5 font-semibold text-accent hover:bg-accent/10"
            >
              Zurückholen
            </button>
          </li>
        ))}
      </ul>
      <StatusMessage status={status} />

      <ConfirmDialog
        open={selected !== null}
        onOpenChange={(open) => { if (!open) setSelected(null); }}
        title={selected ? `Stand vom ${formatDate(selected.createdAt)} zurückholen?` : ''}
        description="Alle Notizen und Ordner werden durch diesen Stand ersetzt. Dein jetziger Stand wird vorher gesichert und steht danach in der Liste."
        confirmLabel="Zurückholen"
        onConfirm={() => { if (selected) void restore(selected); }}
      />
    </SettingsBlock>
  );
}

function ExportNotes() {
  const [status, setStatus] = useState<Status>(null);
  const run = (exporter: () => Promise<void>) => () => {
    setStatus(null);
    exporter().catch(() => setStatus({ tone: 'error', text: 'Export fehlgeschlagen.' }));
  };

  return (
    <SettingsBlock
      icon={Download}
      label="Exportieren"
      hint="JSON ist ein vollständiges Backup, Markdown eine lesbare Kopie."
    >
      <div className="flex gap-2">
        <SettingsButton onClick={run(exportNotesAsJson)}><FileJson size={16} /> JSON</SettingsButton>
        <SettingsButton onClick={run(exportNotesAsMarkdown)}><FileText size={16} /> Markdown</SettingsButton>
      </div>
      <StatusMessage status={status} />
    </SettingsBlock>
  );
}

function ImportNotes() {
  const importNotes = useStore((s) => s.importNotes);
  const [status, setStatus] = useState<Status>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleFiles = async (files: FileList) => {
    try {
      const { notes, folders } = await parseImportFiles(files);
      if (notes.length === 0) {
        setStatus({ tone: 'error', text: 'In den Dateien wurden keine Notizen gefunden.' });
        return;
      }
      const { added, skipped } = importNotes(notes, folders);
      updateReminders(notes.filter((n) => n.reminder).map((n) => n.id));
      setStatus({
        tone: 'ok',
        text: `${countNotes(added)} importiert.${skipped ? ` ${skipped} schon vorhanden.` : ''}`,
      });
    } catch {
      setStatus({ tone: 'error', text: 'Import fehlgeschlagen. Bitte prüf die Dateien.' });
    }
  };

  return (
    <SettingsBlock
      icon={Upload}
      label="Importieren"
      hint="Backups aus Notizz oder Dateien aus Google Notizen (Takeout). Vorhandene Notizen werden nicht überschrieben."
    >
      <SettingsButton onClick={() => inputRef.current?.click()}><Upload size={16} /> Dateien wählen</SettingsButton>
      <input
        ref={inputRef}
        type="file"
        accept=".json,application/json"
        multiple
        hidden
        onChange={async (e) => {
          const { files } = e.target;
          if (files?.length) await handleFiles(files);
          if (inputRef.current) inputRef.current.value = '';
        }}
      />
      <StatusMessage status={status} />
    </SettingsBlock>
  );
}

export default function BackupSettings() {
  return (
    <SettingsGroup title="Backup">
      <AutomaticBackups />
      <ExportNotes />
      <ImportNotes />
    </SettingsGroup>
  );
}
