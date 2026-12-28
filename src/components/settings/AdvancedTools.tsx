'use client';

import { useState, useMemo } from 'react';
import {
  PauseCircle, PlayCircle, StopCircle, History, BarChart3,
  AlertTriangle, Trash2, RotateCcw, CheckCircle, AlertCircle,
  XCircle, FileText, Folder, Pin, Archive, Link2, Clock, Cloud,
} from 'lucide-react';
import { formatDateTime, type TextKey, useT } from '@/lib/i18n';
import { useStore } from '@/store/useStore';
import { SettingsRow, Toggle } from './ui';
import { countNotes } from '@/lib/noteActions';
import type { SyncLogEntry } from '@/store/useStore';
import { cancelSync, syncWithNextcloud } from '@/utils/nextcloudSync';

/* ------------------------------------------------------------------ */
/*  Sync Control                                                       */
/* ------------------------------------------------------------------ */

function SyncControl() {
  const t = useT();
  const syncPaused = useStore((s) => s.syncPaused);
  const setSyncPaused = useStore((s) => s.setSyncPaused);
  const syncStatus = useStore((s) => s.syncStatus);
  const syncCursor = useStore((s) => s.syncCursor);
  const setSyncCursor = useStore((s) => s.setSyncCursor);

  return (
    <div className="space-y-3">
      <h4 className="text-xs font-semibold text-muted uppercase tracking-wider">{t('Sync control')}</h4>

      {/* Pause / Resume toggle */}
      <div className="relative flex min-h-11 items-center justify-between">
        <div className="flex items-center gap-2.5">
          {syncPaused ? <PauseCircle size={16} className="text-amber-400" /> : <PlayCircle size={16} className="text-emerald-400" />}
          <span className="text-sm font-medium">{t('Pause sync')}</span>
        </div>
        <Toggle label={t('Pause sync')} checked={syncPaused} onChange={setSyncPaused} />
      </div>
      {syncPaused && (
        <p className="text-xs text-amber-400/80">{t('Nothing is being synced.')}</p>
      )}

      {/* Cancel running sync */}
      {syncStatus === 'syncing' && (
        <button
          onClick={() => cancelSync()}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2 text-sm font-medium text-red-400 transition-all duration-100 hover:bg-red-500/20 active:scale-[0.98]"
        >
          <StopCircle size={16} />
          {t('Cancel running sync')}
        </button>
      )}

      {/* Resume available */}
      {syncCursor && syncStatus !== 'syncing' && (
        <div className="space-y-2 rounded-xl border border-violet-500/20 bg-violet-500/5 p-3">
          <p className="text-xs text-violet-300">
            {t('Interrupted sync: {n} entries left', { n: syncCursor.pendingIds.length })}
          </p>
          <div className="flex gap-2">
            <button
              onClick={() => setSyncCursor(null)}
              className="flex-1 rounded-xl border border-border px-3 py-1.5 text-xs text-muted hover:bg-surface-hover active:scale-95 transition-transform duration-100"
            >
              {t('Discard')}
            </button>
            <button
              onClick={() => syncWithNextcloud().catch(() => {})}
              className="flex-1 rounded-xl bg-violet-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-violet-500 active:scale-95 transition-transform duration-100"
            >
              {t('Continue')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Sync Logs                                                          */
/* ------------------------------------------------------------------ */

function formatDuration(ms: number): string {
  if (ms < 1000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}

function formatTime(ts: number): string {
  return formatDateTime(ts, {
    month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit',
  });
}

const STATUS_CONFIG: Record<SyncLogEntry['status'], { icon: typeof CheckCircle; color: string; label: TextKey }> = {
  success: { icon: CheckCircle, color: 'text-emerald-400', label: 'Successful' },
  error: { icon: AlertCircle, color: 'text-red-400', label: 'Error' },
  cancelled: { icon: XCircle, color: 'text-amber-400', label: 'Cancelled' },
};

function SyncLogs() {
  const t = useT();
  const syncLogs = useStore((s) => s.syncLogs);
  const clearSyncLogs = useStore((s) => s.clearSyncLogs);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h4 className="flex items-center gap-1.5 text-xs font-semibold text-muted uppercase tracking-wider">
          <History size={14} />
          {t('Sync history')}
        </h4>
        {syncLogs.length > 0 && (
          <button onClick={clearSyncLogs} className="text-xs text-muted hover:text-foreground transition-colors">
            {t('Empty')}
          </button>
        )}
      </div>

      {syncLogs.length === 0 ? (
        <p className="text-xs text-muted/60 italic">{t('No history yet.')}</p>
      ) : (
        <div className="max-h-48 space-y-1.5 overflow-y-auto pr-1">
          {syncLogs.map((log, i) => {
            const cfg = STATUS_CONFIG[log.status];
            const Icon = cfg.icon;
            return (
              <div key={i} className="rounded-xl shadow-sm glass bg-black/5 px-3 py-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <Icon size={12} className={cfg.color} />
                    <span className={`text-xs font-medium ${cfg.color}`}>{t(cfg.label)}</span>
                  </div>
                  <span className="text-[10px] text-muted">{formatTime(log.timestamp)}</span>
                </div>
                <div className="mt-1 flex items-center gap-3 text-[11px] text-muted">
                  <span className="flex items-center gap-1"><Clock size={10} />{formatDuration(log.durationMs)}</span>
                  <span>↑{log.pushed}</span>
                  <span>↓{log.pulled}</span>
                  {log.deleted > 0 && <span>🗑{log.deleted}</span>}
                </div>
                {log.errors.length > 0 && (
                  <p className="mt-1 text-[10px] text-red-400/70 truncate" title={log.errors.join(', ')}>
                    {log.errors[0]}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  App Statistics                                                     */
/* ------------------------------------------------------------------ */

function AppStats() {
  const t = useT();
  const notes = useStore((s) => s.notes);
  const folders = useStore((s) => s.folders);
  const ncSyncMap = useStore((s) => s.ncSyncMap);
  const ncLastSync = useStore((s) => s.ncLastSync);
  const pendingDeletes = useStore((s) => s.pendingDeletes);
  const showNextcloudSync = useStore((s) => s.showNextcloudSync);

  const stats = useMemo(() => {
    const total = notes.length;
    const archived = notes.filter((n) => n.isArchived).length;
    const pinned = notes.filter((n) => n.isPinned).length;
    const withChecklists = notes.filter((n) => n.content.includes('data-type="taskList"')).length;
    const linkedNotes = Object.keys(ncSyncMap).length;

    return { total, archived, pinned, withChecklists, folders: folders.length, linkedNotes, pendingDeletes: pendingDeletes.length };
  }, [notes, folders, ncSyncMap, pendingDeletes]);

  const items = [
    { icon: FileText, label: t('Notes'), value: stats.total },
    { icon: Archive, label: t('Archived'), value: stats.archived },
    { icon: Pin, label: t('Pinned'), value: stats.pinned },
    { icon: Folder, label: t('Folders'), value: stats.folders },
    { icon: CheckCircle, label: t('With checklist'), value: stats.withChecklists },
    ...(showNextcloudSync ? [{ icon: Link2, label: t('Synced'), value: stats.linkedNotes }] : []),
  ];

  return (
    <div className="space-y-3">
      <h4 className="flex items-center gap-1.5 text-xs font-semibold text-muted uppercase tracking-wider">
        <BarChart3 size={14} />
        {t('Statistics')}
      </h4>
      <div className="grid grid-cols-3 gap-2">
        {items.map(({ icon: Icon, label, value }) => (
          <div key={label} className="flex flex-col items-center rounded-xl shadow-sm glass bg-black/5 px-2 py-2.5">
            <Icon size={14} className="mb-1 text-accent" />
            <span className="text-lg font-bold text-foreground">{value}</span>
            <span className="text-[10px] text-muted text-center leading-tight">{label}</span>
          </div>
        ))}
      </div>
      <div className="flex items-center justify-between text-xs text-muted">
        {showNextcloudSync && <span>{t('Last sync:')} {ncLastSync ? formatTime(ncLastSync) : t('never')}</span>}
      </div>
      {showNextcloudSync && stats.pendingDeletes > 0 && (
        <p className="text-xs text-amber-400/80">{t('Notes to be deleted with the next sync: {n}', { n: stats.pendingDeletes })}</p>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Danger Zone                                                        */
/* ------------------------------------------------------------------ */

function DangerZone() {
  const t = useT();
  const resetSyncMap = useStore((s) => s.resetSyncMap);
  const purgePendingDeletes = useStore((s) => s.purgePendingDeletes);
  const clearAllData = useStore((s) => s.clearAllData);
  const pendingDeletes = useStore((s) => s.pendingDeletes);
  const showNextcloudSync = useStore((s) => s.showNextcloudSync);

  const [confirmResetSync, setConfirmResetSync] = useState(false);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [deleteInput, setDeleteInput] = useState('');

  const handleResetSync = () => {
    if (confirmResetSync) {
      resetSyncMap();
      setConfirmResetSync(false);
    } else {
      setConfirmResetSync(true);
    }
  };

  const handleClearAll = () => {
    if (deleteInput === t('DELETE')) {
      clearAllData();
      setConfirmClearAll(false);
      setDeleteInput('');
    }
  };

  return (
    <div className="space-y-3">
      <h4 className="flex items-center gap-1.5 text-xs font-semibold text-red-400 uppercase tracking-wider">
        <AlertTriangle size={14} />
        {t('Danger zone')}
      </h4>

      {/* Reset Sync Map */}
      {showNextcloudSync && (
        <div>
          {confirmResetSync ? (
            <div className="space-y-2 rounded-xl border border-amber-500/20 bg-amber-500/5 p-3">
              <p className="text-xs text-amber-300">{t('All notes are disconnected from Nextcloud and matched again with the next sync. Continue?')}</p>
              <div className="flex gap-2">
                <button onClick={() => setConfirmResetSync(false)} className="flex-1 rounded-xl border border-border px-3 py-1.5 text-xs text-muted hover:bg-surface-hover active:scale-95 transition-transform duration-100">
                  {t('Cancel')}
                </button>
                <button onClick={handleResetSync} className="flex-1 rounded-xl bg-amber-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-amber-500 active:scale-95 transition-transform duration-100">
                  {t('Reset')}
                </button>
              </div>
            </div>
          ) : (
            <button
              onClick={handleResetSync}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-border px-4 py-2 text-sm font-medium text-muted transition-all duration-100 hover:bg-surface-hover hover:text-foreground active:scale-[0.98]"
            >
              <RotateCcw size={14} />
              {t('Reset sync matching')}
            </button>
          )}
        </div>
      )}

      {/* Purge Pending Deletes */}
      {showNextcloudSync && pendingDeletes.length > 0 && (
        <button
          onClick={purgePendingDeletes}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-border px-4 py-2 text-sm font-medium text-muted transition-all duration-100 hover:bg-surface-hover hover:text-foreground active:scale-[0.98]"
        >
          <Trash2 size={14} />
          {t('Discard pending deletions ({n})', { n: pendingDeletes.length })}
        </button>
      )}

      {/* Clear Archive */}
      <ClearArchiveButton />

      {/* Clear All Data */}
      <div>
        {confirmClearAll ? (
          <div className="space-y-2 rounded-xl border border-red-500/20 bg-red-500/5 p-3">
            <p className="text-xs text-red-300">
              <strong>{t('All notes, folders, the trash and the backups in the app')}</strong>{' '}
              {t('will be deleted for good. Files in Documents/Notizz are kept.')}
            </p>
            <p className="text-xs text-red-300/70">{t('To confirm, type')} <strong>{t('DELETE')}</strong></p>
            <input
              type="text"
              value={deleteInput}
              onChange={(e) => setDeleteInput(e.target.value)}
              placeholder={t('DELETE')}
              className="w-full rounded-xl border border-red-500/30 bg-black/10 dark:bg-black/20 px-3 py-2 text-sm text-red-300 outline-none placeholder:text-red-400/30 focus:border-red-500 focus:ring-1 focus:ring-red-500/30 shadow-[inset_0_1px_3px_rgba(0,0,0,0.1)]"
              autoComplete="off"
            />
            <div className="flex gap-2">
              <button onClick={() => { setConfirmClearAll(false); setDeleteInput(''); }} className="flex-1 rounded-xl border border-border px-3 py-1.5 text-xs text-muted hover:bg-surface-hover active:scale-95 transition-transform duration-100">
                {t('Cancel')}
              </button>
              <button
                onClick={handleClearAll}
                disabled={deleteInput !== t('DELETE')}
                className="flex-1 rounded-xl bg-red-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-500 disabled:opacity-50 disabled:cursor-not-allowed active:scale-95 disabled:active:scale-100 transition-all duration-100 shadow-[inset_0_1px_0_rgba(255,255,255,0.2),_0_2px_4px_rgba(0,0,0,0.15)]"
              >
                {t('Delete everything')}
              </button>
            </div>
          </div>
        ) : (
          <button
            onClick={() => setConfirmClearAll(true)}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-red-500/30 px-4 py-2 text-sm font-medium text-red-400 transition-all duration-100 hover:bg-red-500/10 active:scale-[0.98]"
          >
            <Trash2 size={14} />
            {t('Delete everything')}
          </button>
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Clear Archive Button (used inside DangerZone)                      */
/* ------------------------------------------------------------------ */

function ClearArchiveButton() {
  const t = useT();
  const notes = useStore((s) => s.notes);
  const clearArchive = useStore((s) => s.clearArchive);
  const [confirm, setConfirm] = useState(false);

  const archivedCount = useMemo(() => notes.filter((n) => n.isArchived).length, [notes]);

  if (archivedCount === 0) return null;

  return (
    <div>
      {confirm ? (
        <div className="space-y-2 rounded-xl border border-amber-500/20 bg-amber-500/5 p-3">
          <p className="text-xs text-amber-300">
            {t('Move {notes} from the archive to the trash?', { notes: countNotes(archivedCount) })}
          </p>
          <div className="flex gap-2">
            <button
              onClick={() => setConfirm(false)}
              className="flex-1 rounded-xl border border-border px-3 py-1.5 text-xs text-muted hover:bg-surface-hover active:scale-95 transition-transform duration-100"
            >
              {t('Cancel')}
            </button>
            <button
              onClick={() => { clearArchive(); setConfirm(false); }}
              className="flex-1 rounded-xl bg-amber-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-amber-500 active:scale-95 transition-transform duration-100"
            >
              {t('Move to trash')}
            </button>
          </div>
        </div>
      ) : (
        <button
          onClick={() => setConfirm(true)}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-border px-4 py-2 text-sm font-medium text-muted transition-all duration-100 hover:bg-surface-hover hover:text-foreground active:scale-[0.98]"
        >
          <Archive size={14} />
          {t('Empty archive ({n})', { n: archivedCount })}
        </button>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Optional Nextcloud Sync Visibility                                 */
/* ------------------------------------------------------------------ */

function NextcloudToggle() {
  const t = useT();
  const showNextcloudSync = useStore((s) => s.showNextcloudSync);
  const setShowNextcloudSync = useStore((s) => s.setShowNextcloudSync);

  return (
    <div className="-mx-4">
      <SettingsRow icon={Cloud} label={t('Show Nextcloud sync')} hint={t('Only works in the web version with your own server')}>
        <Toggle label={t('Show Nextcloud sync')} checked={showNextcloudSync} onChange={setShowNextcloudSync} />
      </SettingsRow>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Main Export                                                         */
/* ------------------------------------------------------------------ */

export default function AdvancedTools() {
  const showNextcloudSync = useStore((s) => s.showNextcloudSync);

  return (
    <div className="space-y-4">
      <NextcloudToggle />
      {showNextcloudSync && (
        <>
          <hr className="border-t border-border/10" />
          <SyncControl />
          <hr className="border-t border-border/10" />
          <SyncLogs />
        </>
      )}
      <hr className="border-t border-border/10" />
      <AppStats />
      <hr className="border-t border-border/10" />
      <DangerZone />
    </div>
  );
}
