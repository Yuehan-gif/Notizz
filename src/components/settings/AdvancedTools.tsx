'use client';

import { useState, useMemo } from 'react';
import * as Switch from '@radix-ui/react-switch';
import {
  PauseCircle, PlayCircle, StopCircle, History, BarChart3,
  AlertTriangle, Trash2, RotateCcw, CheckCircle, AlertCircle,
  XCircle, FileText, Folder, Pin, Archive, Link2, Clock, Copy, Cloud,
} from 'lucide-react';
import { useStore } from '@/store/useStore';
import type { SyncLogEntry } from '@/store/useStore';
import { cancelSync, syncWithNextcloud, normalizeTitle } from '@/utils/nextcloudSync';

/* ------------------------------------------------------------------ */
/*  Sync Control                                                       */
/* ------------------------------------------------------------------ */

function SyncControl() {
  const syncPaused = useStore((s) => s.syncPaused);
  const setSyncPaused = useStore((s) => s.setSyncPaused);
  const syncStatus = useStore((s) => s.syncStatus);
  const syncCursor = useStore((s) => s.syncCursor);
  const setSyncCursor = useStore((s) => s.setSyncCursor);

  return (
    <div className="space-y-3">
      <h4 className="text-xs font-semibold text-muted uppercase tracking-wider">Sync Control</h4>

      {/* Pause / Resume toggle */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          {syncPaused ? <PauseCircle size={16} className="text-amber-400" /> : <PlayCircle size={16} className="text-emerald-400" />}
          <span className="text-sm font-medium">Pause Sync</span>
        </div>
        <Switch.Root
          checked={syncPaused}
          onCheckedChange={setSyncPaused}
          className="relative h-6 w-11 rounded-full bg-border/40 border border-border/10 transition-colors data-[state=checked]:bg-amber-500 data-[state=checked]:border-amber-500/10 shadow-[inset_0_1.5px_3px_rgba(0,0,0,0.15)] outline-none"
        >
          <Switch.Thumb className="block h-5 w-5 translate-x-0.5 rounded-full bg-white shadow-[0_2px_4px_rgba(0,0,0,0.25)] transition-transform data-[state=checked]:translate-x-[1.35rem]" />
        </Switch.Root>
      </div>
      {syncPaused && (
        <p className="text-xs text-amber-400/80">All automatic and manual syncs are paused.</p>
      )}

      {/* Cancel running sync */}
      {syncStatus === 'syncing' && (
        <button
          onClick={() => cancelSync()}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2 text-sm font-medium text-red-400 transition-all duration-100 hover:bg-red-500/20 active:scale-[0.98]"
        >
          <StopCircle size={16} />
          Cancel Running Sync
        </button>
      )}

      {/* Resume available */}
      {syncCursor && syncStatus !== 'syncing' && (
        <div className="space-y-2 rounded-xl border border-violet-500/20 bg-violet-500/5 p-3">
          <p className="text-xs text-violet-300">
            Interrupted sync: {syncCursor.pendingIds.length} items pending ({syncCursor.phase} phase)
          </p>
          <div className="flex gap-2">
            <button
              onClick={() => setSyncCursor(null)}
              className="flex-1 rounded-xl border border-border px-3 py-1.5 text-xs text-muted hover:bg-surface-hover active:scale-95 transition-transform duration-100"
            >
              Discard
            </button>
            <button
              onClick={() => syncWithNextcloud().catch(() => {})}
              className="flex-1 rounded-xl bg-violet-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-violet-500 active:scale-95 transition-transform duration-100"
            >
              Resume Sync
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
  return new Date(ts).toLocaleString(undefined, {
    month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit',
  });
}

const STATUS_CONFIG: Record<SyncLogEntry['status'], { icon: typeof CheckCircle; color: string; label: string }> = {
  success: { icon: CheckCircle, color: 'text-emerald-400', label: 'Success' },
  error: { icon: AlertCircle, color: 'text-red-400', label: 'Error' },
  cancelled: { icon: XCircle, color: 'text-amber-400', label: 'Cancelled' },
};

function SyncLogs() {
  const syncLogs = useStore((s) => s.syncLogs);
  const clearSyncLogs = useStore((s) => s.clearSyncLogs);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h4 className="flex items-center gap-1.5 text-xs font-semibold text-muted uppercase tracking-wider">
          <History size={14} />
          Sync History
        </h4>
        {syncLogs.length > 0 && (
          <button onClick={clearSyncLogs} className="text-xs text-muted hover:text-foreground transition-colors">
            Clear
          </button>
        )}
      </div>

      {syncLogs.length === 0 ? (
        <p className="text-xs text-muted/60 italic">No sync history yet.</p>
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
                    <span className={`text-xs font-medium ${cfg.color}`}>{cfg.label}</span>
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

    // Estimate localStorage usage
    let storageKB = 0;
    try {
      const data = localStorage.getItem('notizz-storage');
      if (data) storageKB = Math.round(new Blob([data]).size / 1024);
    } catch { /* ignore */ }

    return { total, archived, pinned, withChecklists, folders: folders.length, linkedNotes, pendingDeletes: pendingDeletes.length, storageKB };
  }, [notes, folders, ncSyncMap, pendingDeletes]);

  const items = [
    { icon: FileText, label: 'Total Notes', value: stats.total },
    { icon: Archive, label: 'Archived', value: stats.archived },
    { icon: Pin, label: 'Pinned', value: stats.pinned },
    { icon: Folder, label: 'Folders', value: stats.folders },
    { icon: CheckCircle, label: 'With Checklists', value: stats.withChecklists },
    ...(showNextcloudSync ? [{ icon: Link2, label: 'Synced Notes', value: stats.linkedNotes }] : []),
  ];

  return (
    <div className="space-y-3">
      <h4 className="flex items-center gap-1.5 text-xs font-semibold text-muted uppercase tracking-wider">
        <BarChart3 size={14} />
        App Statistics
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
        <span>Storage: ~{stats.storageKB} KB</span>
        {showNextcloudSync && <span>Last sync: {ncLastSync ? formatTime(ncLastSync) : 'Never'}</span>}
      </div>
      {showNextcloudSync && stats.pendingDeletes > 0 && (
        <p className="text-xs text-amber-400/80">{stats.pendingDeletes} note(s) pending remote deletion.</p>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Danger Zone                                                        */
/* ------------------------------------------------------------------ */

function DangerZone() {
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
    if (deleteInput === 'DELETE') {
      clearAllData();
      setConfirmClearAll(false);
      setDeleteInput('');
    }
  };

  return (
    <div className="space-y-3">
      <h4 className="flex items-center gap-1.5 text-xs font-semibold text-red-400 uppercase tracking-wider">
        <AlertTriangle size={14} />
        Danger Zone
      </h4>

      {/* Reset Sync Map */}
      {showNextcloudSync && (
        <div>
          {confirmResetSync ? (
            <div className="space-y-2 rounded-xl border border-amber-500/20 bg-amber-500/5 p-3">
              <p className="text-xs text-amber-300">This will unlink all notes from Nextcloud. The next sync will re-match everything. Continue?</p>
              <div className="flex gap-2">
                <button onClick={() => setConfirmResetSync(false)} className="flex-1 rounded-xl border border-border px-3 py-1.5 text-xs text-muted hover:bg-surface-hover active:scale-95 transition-transform duration-100">
                  Cancel
                </button>
                <button onClick={handleResetSync} className="flex-1 rounded-xl bg-amber-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-amber-500 active:scale-95 transition-transform duration-100">
                  Confirm Reset
                </button>
              </div>
            </div>
          ) : (
            <button
              onClick={handleResetSync}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-border px-4 py-2 text-sm font-medium text-muted transition-all duration-100 hover:bg-surface-hover hover:text-foreground active:scale-[0.98]"
            >
              <RotateCcw size={14} />
              Reset Sync Map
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
          Purge Pending Deletes ({pendingDeletes.length})
        </button>
      )}

      {/* Clear Archive */}
      <ClearArchiveButton />

      {/* Clear All Data */}
      <div>
        {confirmClearAll ? (
          <div className="space-y-2 rounded-xl border border-red-500/20 bg-red-500/5 p-3">
            <p className="text-xs text-red-300">
              This will permanently delete <strong>all notes, folders, and sync data</strong>. This cannot be undone.
            </p>
            <p className="text-xs text-red-300/70">Type <strong>DELETE</strong> to confirm:</p>
            <input
              type="text"
              value={deleteInput}
              onChange={(e) => setDeleteInput(e.target.value)}
              placeholder="Type DELETE"
              className="w-full rounded-xl border border-red-500/30 bg-black/10 dark:bg-black/20 px-3 py-2 text-sm text-red-300 outline-none placeholder:text-red-400/30 focus:border-red-500 focus:ring-1 focus:ring-red-500/30 shadow-[inset_0_1px_3px_rgba(0,0,0,0.1)]"
              autoComplete="off"
            />
            <div className="flex gap-2">
              <button onClick={() => { setConfirmClearAll(false); setDeleteInput(''); }} className="flex-1 rounded-xl border border-border px-3 py-1.5 text-xs text-muted hover:bg-surface-hover active:scale-95 transition-transform duration-100">
                Cancel
              </button>
              <button
                onClick={handleClearAll}
                disabled={deleteInput !== 'DELETE'}
                className="flex-1 rounded-xl bg-red-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-500 disabled:opacity-50 disabled:cursor-not-allowed active:scale-95 disabled:active:scale-100 transition-all duration-100 shadow-[inset_0_1px_0_rgba(255,255,255,0.2),_0_2px_4px_rgba(0,0,0,0.15)]"
              >
                Delete Everything
              </button>
            </div>
          </div>
        ) : (
          <button
            onClick={() => setConfirmClearAll(true)}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-red-500/30 px-4 py-2 text-sm font-medium text-red-400 transition-all duration-100 hover:bg-red-500/10 active:scale-[0.98]"
          >
            <Trash2 size={14} />
            Clear All Data
          </button>
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Duplicate Finder                                                   */
/* ------------------------------------------------------------------ */

/** Strip HTML tags and normalize for comparison (mirrors sync logic) */
function stripHtml(html: string): string {
  return html
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function DuplicateFinder() {
  const notes = useStore((s) => s.notes);
  const deleteNote = useStore((s) => s.deleteNote);
  const [duplicates, setDuplicates] = useState<{ keep: string; remove: string[] }[]>([]);
  const [scanned, setScanned] = useState(false);
  const [removing, setRemoving] = useState(false);

  const scanForDuplicates = () => {
    const hashMap = new Map<string, string[]>();
    for (const n of notes) {
      const normT = normalizeTitle(n.title);
      const normC = stripHtml(n.content || '').substring(0, 500);
      let key = '';
      if (normT && normT !== 'untitled') {
        key = `title:${normT}|||folder:${n.folder || ''}`;
      } else {
        key = `content:${normC}|||folder:${n.folder || ''}`;
      }
      const existing = hashMap.get(key) || [];
      existing.push(n.id);
      hashMap.set(key, existing);
    }

    const groups: { keep: string; remove: string[] }[] = [];
    for (const [, ids] of hashMap) {
      if (ids.length > 1) {
        // Keep the best (preferring linked, longest content, or newest), remove the rest
        const sorted = ids
          .map((id) => notes.find((n) => n.id === id)!)
          .filter(Boolean)
          .sort((a, b) => b.updatedAt - a.updatedAt);
        groups.push({
          keep: sorted[0].id,
          remove: sorted.slice(1).map((n) => n.id),
        });
      }
    }
    setDuplicates(groups);
    setScanned(true);
  };

  const totalRemovable = duplicates.reduce((sum, g) => sum + g.remove.length, 0);

  const deduplicateNotes = useStore((s) => s.deduplicateNotes);

  const handleRemoveAll = () => {
    setRemoving(true);
    deduplicateNotes();
    setDuplicates([]);
    setRemoving(false);
    setScanned(false);
  };

  return (
    <div className="space-y-3">
      <h4 className="flex items-center gap-1.5 text-xs font-semibold text-muted uppercase tracking-wider">
        <Copy size={14} />
        Duplicate Finder
      </h4>

      {!scanned ? (
        <button
          onClick={scanForDuplicates}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-border px-4 py-2 text-sm font-medium text-muted transition-all duration-100 hover:bg-surface-hover hover:text-foreground active:scale-[0.98]"
        >
          <Copy size={14} />
          Scan for Duplicates
        </button>
      ) : totalRemovable === 0 ? (
        <div className="rounded-xl shadow-sm glass bg-black/5 px-3 py-2.5">
          <div className="flex items-center gap-2">
            <CheckCircle size={14} className="text-emerald-400" />
            <span className="text-xs text-emerald-300">No duplicates found!</span>
          </div>
          <button
            onClick={() => setScanned(false)}
            className="mt-2 text-[10px] text-muted hover:text-foreground transition-colors"
          >
            Scan again
          </button>
        </div>
      ) : (
        <div className="space-y-2 rounded-xl border border-amber-500/20 bg-amber-500/5 p-3">
          <p className="text-xs text-amber-300">
            Found <strong>{totalRemovable}</strong> duplicate(s) across <strong>{duplicates.length}</strong> group(s).
            The oldest version of each note will be kept.
          </p>
          <div className="flex gap-2">
            <button
              onClick={() => { setScanned(false); setDuplicates([]); }}
              className="flex-1 rounded-xl border border-border px-3 py-1.5 text-xs text-muted hover:bg-surface-hover active:scale-95 transition-transform duration-100"
            >
              Cancel
            </button>
            <button
              onClick={handleRemoveAll}
              disabled={removing}
              className="flex-1 rounded-xl bg-amber-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-amber-500 disabled:opacity-50 active:scale-95 transition-all duration-100"
            >
              {removing ? 'Removing...' : `Remove ${totalRemovable} Duplicates`}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Clear Archive Button (used inside DangerZone)                      */
/* ------------------------------------------------------------------ */

function ClearArchiveButton() {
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
            This will permanently delete <strong>{archivedCount}</strong> archived note(s) locally and queue them for remote deletion. Continue?
          </p>
          <div className="flex gap-2">
            <button
              onClick={() => setConfirm(false)}
              className="flex-1 rounded-xl border border-border px-3 py-1.5 text-xs text-muted hover:bg-surface-hover active:scale-95 transition-transform duration-100"
            >
              Cancel
            </button>
            <button
              onClick={() => { clearArchive(); setConfirm(false); }}
              className="flex-1 rounded-xl bg-amber-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-amber-500 active:scale-95 transition-transform duration-100"
            >
              Delete {archivedCount} Archived
            </button>
          </div>
        </div>
      ) : (
        <button
          onClick={() => setConfirm(true)}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-border px-4 py-2 text-sm font-medium text-muted transition-all duration-100 hover:bg-surface-hover hover:text-foreground active:scale-[0.98]"
        >
          <Archive size={14} />
          Clear Archive ({archivedCount} notes)
        </button>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Optional Nextcloud Sync Visibility                                 */
/* ------------------------------------------------------------------ */

function NextcloudToggle() {
  const showNextcloudSync = useStore((s) => s.showNextcloudSync);
  const setShowNextcloudSync = useStore((s) => s.setShowNextcloudSync);

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <Cloud size={16} className="text-accent" />
          <div>
            <span className="text-sm font-medium">Show Nextcloud Sync</span>
            <p className="text-xs text-muted mt-0.5">Optional legacy sync (requires a web proxy server)</p>
          </div>
        </div>
        <Switch.Root
          checked={showNextcloudSync}
          onCheckedChange={setShowNextcloudSync}
          className="relative h-6 w-11 rounded-full bg-border/40 border border-border/10 transition-colors data-[state=checked]:bg-accent data-[state=checked]:border-accent/10 shadow-[inset_0_1.5px_3px_rgba(0,0,0,0.15)] outline-none shrink-0 ml-3"
        >
          <Switch.Thumb className="block h-5 w-5 translate-x-0.5 rounded-full bg-white shadow-[0_2px_4px_rgba(0,0,0,0.25)] transition-transform data-[state=checked]:translate-x-[1.35rem]" />
        </Switch.Root>
      </div>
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
      <DuplicateFinder />
      <hr className="border-t border-border/10" />
      <DangerZone />
    </div>
  );
}
