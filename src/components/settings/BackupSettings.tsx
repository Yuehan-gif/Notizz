'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { AlertCircle, Check, Download, FileJson, FileText, History, Upload } from 'lucide-react';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import { listBackups, restoreFromBackup } from '@/lib/backup';
import { formatDateTime, useT } from '@/lib/i18n';
import { countNotes, updateReminders } from '@/lib/noteActions';
import type { Backup } from '@/lib/storage/db';
import { useStore } from '@/store/useStore';
import { exportNotesAsJson, exportNotesAsMarkdown } from '@/utils/noteExport';
import { parseImportFiles } from '@/utils/noteImport';
import { SettingsBlock, SettingsButton, SettingsGroup, StatusLine } from './ui';

type Status = { tone: 'ok' | 'error'; text: string } | null;

const formatDate = (ts: number) =>
  formatDateTime(ts, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

function StatusMessage({ status }: { status: Status }) {
  if (!status) return null;
  return <StatusLine icon={status.tone === 'ok' ? Check : AlertCircle} tone={status.tone}>{status.text}</StatusLine>;
}

function AutomaticBackups() {
  const t = useT();
  const [backups, setBackups] = useState<Backup[]>([]);
  const [selected, setSelected] = useState<Backup | null>(null);
  const [status, setStatus] = useState<Status>(null);

  const refresh = useCallback(() => {
    listBackups().then(setBackups, () => setStatus({ tone: 'error', text: t('Backups could not be read.') }));
  }, [t]);
  useEffect(refresh, [refresh]);

  const restore = async (backup: Backup) => {
    setSelected(null);
    const before = useStore.getState().notes.map((n) => n.id);
    try {
      await restoreFromBackup(backup);
      updateReminders([...new Set([...before, ...backup.data.notes.map((n) => n.id)])]);
      setStatus({ tone: 'ok', text: t('Restored the backup from {date}.', { date: formatDate(backup.createdAt) }) });
    } catch {
      setStatus({ tone: 'error', text: t('Restoring failed. Nothing was changed.') });
    }
    refresh();
  };

  return (
    <SettingsBlock
      icon={History}
      label={t('Automatic backups')}
      hint={
        Capacitor.isNativePlatform()
          ? t('Once a day, also as a file in Documents/Notizz. The last 7 are kept.')
          : t('Once a day in this browser, the last 7 are kept. Only an export helps if the browser data is deleted.')
      }
    >
      {backups.length === 0 && <p className="text-xs text-muted">{t('No backup yet.')}</p>}
      <ul className="space-y-1">
        {backups.map((backup) => (
          <li key={backup.id} className="flex items-center gap-2 text-xs">
            <span className="flex-1">
              {formatDate(backup.createdAt)}
              <span className="text-muted">
                {' · '}{countNotes(backup.data.notes.length)}
                {backup.reason === 'before-restore' && ` · ${t('before restoring')}`}
              </span>
            </span>
            <button
              onClick={() => setSelected(backup)}
              className="rounded-lg px-2 py-1.5 font-semibold text-accent hover:bg-accent/10"
            >
              {t('Bring back')}
            </button>
          </li>
        ))}
      </ul>
      <StatusMessage status={status} />

      <ConfirmDialog
        open={selected !== null}
        onOpenChange={(open) => { if (!open) setSelected(null); }}
        title={selected ? t('Bring back the backup from {date}?', { date: formatDate(selected.createdAt) }) : ''}
        description={t('All notes and folders are replaced by this backup. Your current notes are backed up first and then appear in the list.')}
        confirmLabel={t('Bring back')}
        onConfirm={() => { if (selected) void restore(selected); }}
      />
    </SettingsBlock>
  );
}

function ExportNotes() {
  const t = useT();
  const [status, setStatus] = useState<Status>(null);
  const run = (exporter: () => Promise<void>) => () => {
    setStatus(null);
    exporter().catch(() => setStatus({ tone: 'error', text: t('Export failed.') }));
  };

  return (
    <SettingsBlock
      icon={Download}
      label={t('Export')}
      hint={t('JSON is a complete backup, Markdown a readable copy.')}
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
  const t = useT();
  const importNotes = useStore((s) => s.importNotes);
  const [status, setStatus] = useState<Status>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleFiles = async (files: FileList) => {
    try {
      const { notes, folders } = await parseImportFiles(files);
      if (notes.length === 0) {
        setStatus({ tone: 'error', text: t('No notes were found in the files.') });
        return;
      }
      const { added, skipped } = importNotes(notes, folders);
      updateReminders(notes.filter((n) => n.reminder).map((n) => n.id));
      setStatus({
        tone: 'ok',
        text: [
          t('{notes} imported.', { notes: countNotes(added) }),
          skipped > 0 && t('{n} already there.', { n: skipped }),
        ].filter(Boolean).join(' '),
      });
    } catch {
      setStatus({ tone: 'error', text: t('Import failed. Please check the files.') });
    }
  };

  return (
    <SettingsBlock
      icon={Upload}
      label={t('Import')}
      hint={t('Backups from Notizz or files from Google Keep (Takeout). Existing notes are not overwritten.')}
    >
      <SettingsButton onClick={() => inputRef.current?.click()}><Upload size={16} /> {t('Choose files')}</SettingsButton>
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
  const t = useT();
  return (
    <SettingsGroup title={t('Backup')}>
      <AutomaticBackups />
      <ExportNotes />
      <ImportNotes />
    </SettingsGroup>
  );
}
