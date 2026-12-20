'use client';

import { useState, useRef, useCallback, useMemo } from 'react';
import * as Switch from '@radix-ui/react-switch';
import {
  Moon, Sun, X, Upload, Download, Check, ArrowUpDown, Calendar,
  Cloud, RefreshCw, CheckCircle, AlertCircle, Unplug, Loader2, Wifi, Timer, FileJson, FileText, Wrench, ListChecks, CaseSensitive, Hand, Hash, Copy,
} from 'lucide-react';
import { useStore } from '@/store/useStore';
import type { SortField, SortDirection, SyncInterval, SwipeMode } from '@/store/useStore';
import { parseImportFiles } from '@/utils/noteImport';
import { syncWithNextcloud, testConnection, type SyncResult, type ConnectionTestResult } from '@/utils/nextcloudSync';
import { exportNotesAsJson, exportNotesAsMarkdown } from '@/utils/noteExport';
import AdvancedTools from './AdvancedTools';
import InlineSelect from '@/components/ui/InlineSelect';

interface SettingsContentProps {
  onClose: () => void;
  /** If true, renders a back-arrow style header instead of a close X */
  panelMode?: boolean;
}

export default function SettingsContent({ onClose, panelMode = false }: SettingsContentProps) {
  const theme = useStore((s) => s.theme);
  const setTheme = useStore((s) => s.setTheme);
  const defaultFolder = useStore((s) => s.defaultFolder);
  const setDefaultFolder = useStore((s) => s.setDefaultFolder);
  const sortField = useStore((s) => s.sortField);
  const setSortField = useStore((s) => s.setSortField);
  const sortDirection = useStore((s) => s.sortDirection);
  const setSortDirection = useStore((s) => s.setSortDirection);
  const folders = useStore((s) => s.folders);
  const importNotes = useStore((s) => s.importNotes);

  // Nextcloud sync state
  const ncServerUrl = useStore((s) => s.ncServerUrl);
  const ncUsername = useStore((s) => s.ncUsername);
  const ncAppPassword = useStore((s) => s.ncAppPassword);
  const setNcCredentials = useStore((s) => s.setNcCredentials);
  const clearNcCredentials = useStore((s) => s.clearNcCredentials);
  const syncStatus = useStore((s) => s.syncStatus);
  const syncError = useStore((s) => s.syncError);
  const ncLastSync = useStore((s) => s.ncLastSync);
  const syncInterval = useStore((s) => s.syncInterval);
  const setSyncInterval = useStore((s) => s.setSyncInterval);
  const advancedToolsEnabled = useStore((s) => s.advancedToolsEnabled);
  const setAdvancedToolsEnabled = useStore((s) => s.setAdvancedToolsEnabled);
  const showNextcloudSync = useStore((s) => s.showNextcloudSync);
  const checkboxSortMode = useStore((s) => s.checkboxSortMode);
  const setCheckboxSortMode = useStore((s) => s.setCheckboxSortMode);
  const useAbbreviations = useStore((s) => s.useAbbreviations);
  const setUseAbbreviations = useStore((s) => s.setUseAbbreviations);
  const swipeMode = useStore((s) => s.swipeMode);
  const setSwipeMode = useStore((s) => s.setSwipeMode);
  const enableHashtags = useStore((s) => s.enableHashtags);
  const toggleHashtags = useStore((s) => s.toggleHashtags);

  const deduplicateNotes = useStore((s) => s.deduplicateNotes);
  const [importStatus, setImportStatus] = useState<string | null>(null);
  const [dedupStatus, setDedupStatus] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Local form state for NC credentials
  const [ncUrl, setNcUrl] = useState(ncServerUrl);
  const [ncUser, setNcUser] = useState(ncUsername);
  const [ncPass, setNcPass] = useState(ncAppPassword);
  const [syncResult, setSyncResult] = useState<SyncResult | null>(null);
  const [testResult, setTestResult] = useState<ConnectionTestResult | null>(null);
  const [isTesting, setIsTesting] = useState(false);

  const isConnected = !!(ncServerUrl && ncUsername && ncAppPassword);

  const defaultViewOptions = useMemo(() => [
    { value: 'all', label: 'All Notes' },
    { value: 'archive', label: 'Archive' },
    ...folders.map((f) => ({ value: f, label: f })),
  ], [folders]);

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setImportStatus('Importing…');
    try {
      const result = await parseImportFiles(files);
      if (result.notes.length === 0) {
        setImportStatus('No valid notes found in selected file(s).');
        return;
      }
      importNotes(result.notes, result.folders);
      const label =
        result.type === 'notizz_export'
          ? 'Notizz export'
          : result.type === 'notizz_backup'
          ? 'Notizz backup'
          : 'Google Keep';
      setImportStatus(`Successfully imported ${result.notes.length} notes from ${label}.`);
    } catch {
      setImportStatus('Import failed. Please check your files.');
    }
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleDeduplicate = () => {
    const removedCount = deduplicateNotes();
    if (removedCount === 0) {
      setDedupStatus('No duplicate notes found.');
    } else {
      setDedupStatus(`Successfully removed ${removedCount} duplicate note(s).`);
    }
  };

  const handleSaveCredentials = useCallback(() => {
    if (ncUrl.trim() && ncUser.trim() && ncPass.trim()) {
      setNcCredentials(ncUrl.trim(), ncUser.trim(), ncPass.trim());
    }
  }, [ncUrl, ncUser, ncPass, setNcCredentials]);

  const handleDisconnect = useCallback(() => {
    clearNcCredentials();
    setNcUrl('');
    setNcUser('');
    setNcPass('');
    setSyncResult(null);
    setTestResult(null);
  }, [clearNcCredentials]);

  const handleSync = useCallback(async () => {
    setSyncResult(null);
    const result = await syncWithNextcloud();
    setSyncResult(result);
  }, []);

  const handleTestConnection = useCallback(async (url?: string, user?: string, pass?: string) => {
    setTestResult(null);
    setIsTesting(true);
    const result = await testConnection(
      url ?? ncServerUrl,
      user ?? ncUsername,
      pass ?? ncAppPassword,
    );
    setTestResult(result);
    setIsTesting(false);
  }, [ncServerUrl, ncUsername, ncAppPassword]);

  const formatLastSync = (ts: number) => {
    if (!ts) return 'Never';
    const d = new Date(ts);
    return d.toLocaleString();
  };

  return (
    <>
      {/* Header — only in modal mode (desktop). In panel mode, AppShell renders the header bar. */}
      {!panelMode && (
        <div className="flex items-center justify-between mb-6">
          <span className="text-lg font-semibold">Settings</span>
          <button
            onClick={onClose}
            className="rounded-xl p-1.5 text-muted hover:bg-surface-hover hover:text-foreground transition-all duration-100 active:scale-95"
            aria-label="Close settings"
          >
            <X size={18} />
          </button>
        </div>
      )}

      <div className="space-y-5">
        {/* Theme */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            {theme === 'dark' ? <Moon size={18} /> : <Sun size={18} />}
            <span className="text-sm font-medium">Dark Mode</span>
          </div>
          <Switch.Root
            checked={theme === 'dark'}
            onCheckedChange={(checked) => setTheme(checked ? 'dark' : 'light')}
            className="relative h-6 w-11 rounded-full bg-border/40 border border-border/10 transition-colors data-[state=checked]:bg-accent data-[state=checked]:border-accent/10 shadow-[inset_0_1.5px_3px_rgba(0,0,0,0.15)] outline-none"
          >
            <Switch.Thumb className="block h-5 w-5 translate-x-0.5 rounded-full bg-white shadow-[0_2px_4px_rgba(0,0,0,0.25)] transition-transform data-[state=checked]:translate-x-[1.35rem]" />
          </Switch.Root>
        </div>

        {/* Default View */}
        <div className="flex items-center justify-between">
          <span className="text-sm font-medium">Default View</span>
          <InlineSelect
            value={defaultFolder}
            onChange={setDefaultFolder}
            className="max-w-[45%]"
            options={defaultViewOptions}
          />
        </div>

        {/* Sort By */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Calendar size={18} />
            <span className="text-sm font-medium">Sort By</span>
          </div>
          <InlineSelect
            value={sortField}
            onChange={(v) => setSortField(v as SortField)}
            options={[
              { value: 'updatedAt', label: 'Modification Date' },
              { value: 'createdAt', label: 'Creation Date' },
            ]}
          />
        </div>

        {/* Sort Direction */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <ArrowUpDown size={18} />
            <span className="text-sm font-medium">Sort Order</span>
          </div>
          <InlineSelect
            value={sortDirection}
            onChange={(v) => setSortDirection(v as SortDirection)}
            options={[
              { value: 'desc', label: 'Newest First' },
              { value: 'asc', label: 'Oldest First' },
            ]}
          />
        </div>

        {/* Checkbox Sort Mode */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <ListChecks size={18} />
            <div>
              <span className="text-sm font-medium">Move checked to bottom</span>
              <p className="text-xs text-muted mt-0.5">Automatically move checked items to the bottom of checklists</p>
            </div>
          </div>
          <Switch.Root
            checked={checkboxSortMode === 'move'}
            onCheckedChange={(checked) => setCheckboxSortMode(checked ? 'move' : 'stay')}
            className="relative h-6 w-11 rounded-full bg-border/40 border border-border/10 transition-colors data-[state=checked]:bg-accent data-[state=checked]:border-accent/10 shadow-[inset_0_1.5px_3px_rgba(0,0,0,0.15)] outline-none shrink-0 ml-3"
          >
            <Switch.Thumb className="block h-5 w-5 translate-x-0.5 rounded-full bg-white shadow-[0_2px_4px_rgba(0,0,0,0.25)] transition-transform data-[state=checked]:translate-x-[1.35rem]" />
          </Switch.Root>
        </div>

        {/* Use Abbreviations */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <CaseSensitive size={18} />
            <div>
              <span className="text-sm font-medium">Abbreviations</span>
              <p className="text-xs text-muted mt-0.5">Abbreviate long names to initials instead of &ldquo;...&rdquo;</p>
            </div>
          </div>
          <Switch.Root
            checked={useAbbreviations}
            onCheckedChange={setUseAbbreviations}
            className="relative h-6 w-11 rounded-full bg-border/40 border border-border/10 transition-colors data-[state=checked]:bg-accent data-[state=checked]:border-accent/10 shadow-[inset_0_1.5px_3px_rgba(0,0,0,0.15)] outline-none shrink-0 ml-3"
          >
            <Switch.Thumb className="block h-5 w-5 translate-x-0.5 rounded-full bg-white shadow-[0_2px_4px_rgba(0,0,0,0.25)] transition-transform data-[state=checked]:translate-x-[1.35rem]" />
          </Switch.Root>
        </div>

        {/* Swipe Mode */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Hand size={18} />
            <div>
              <span className="text-sm font-medium">Swipe to Archive</span>
              <p className="text-xs text-muted mt-0.5">How note card swiping works on mobile</p>
            </div>
          </div>
          <InlineSelect
            value={swipeMode}
            onChange={(v) => setSwipeMode(v as SwipeMode)}
            className="max-w-[45%]"
            options={[
              { value: 'both', label: 'Both Directions' },
              { value: 'left-only', label: 'Left Only' },
              { value: 'none', label: 'Disabled' },
            ]}
          />
        </div>

        {/* Enable Hashtags Toggle */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Hash size={18} />
            <div>
              <span className="text-sm font-medium">Enable Hashtags</span>
              <p className="text-xs text-muted mt-0.5">Automatically extract and list tags from note content (e.g. #work)</p>
            </div>
          </div>
          <Switch.Root
            checked={enableHashtags}
            onCheckedChange={toggleHashtags}
            className="relative h-6 w-11 rounded-full bg-border/40 border border-border/10 transition-colors data-[state=checked]:bg-accent data-[state=checked]:border-accent/10 shadow-[inset_0_1.5px_3px_rgba(0,0,0,0.15)] outline-none shrink-0 ml-3"
          >
            <Switch.Thumb className="block h-5 w-5 translate-x-0.5 rounded-full bg-white shadow-[0_2px_4px_rgba(0,0,0,0.25)] transition-transform data-[state=checked]:translate-x-[1.35rem]" />
          </Switch.Root>
        </div>

        {showNextcloudSync && (
          <>
            <hr className="border-t border-border/15" />

            {/* ======== Nextcloud Sync ======== */}
            <div>
              <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold">
                <Cloud size={18} className="text-accent" />
                Nextcloud Sync
              </h3>

          {!isConnected ? (
            /* ---------- Credentials Form ---------- */
            <div className="space-y-3">
              <p className="text-xs text-muted">
                Connect to your Nextcloud server to sync notes bidirectionally.
                Use an App Password for security.
              </p>
              <input
                id="nc-server-url"
                type="url"
                value={ncUrl}
                onChange={(e) => setNcUrl(e.target.value)}
                placeholder="https://cloud.example.com"
                className="w-full rounded-xl border border-border bg-black/10 dark:bg-black/20 px-3 py-2 text-sm outline-none focus:border-accent focus:ring-1 focus:ring-accent/30 shadow-[inset_0_1px_3px_rgba(0,0,0,0.1)] placeholder:text-muted/60"
                autoComplete="url"
              />
              <input
                id="nc-username"
                type="text"
                value={ncUser}
                onChange={(e) => setNcUser(e.target.value)}
                placeholder="Username"
                className="w-full rounded-xl border border-border bg-black/10 dark:bg-black/20 px-3 py-2 text-sm outline-none focus:border-accent focus:ring-1 focus:ring-accent/30 shadow-[inset_0_1px_3px_rgba(0,0,0,0.1)] placeholder:text-muted/60"
                autoComplete="username"
              />
              <input
                id="nc-app-password"
                type="password"
                value={ncPass}
                onChange={(e) => setNcPass(e.target.value)}
                placeholder="App Password"
                className="w-full rounded-xl border border-border bg-black/10 dark:bg-black/20 px-3 py-2 text-sm outline-none focus:border-accent focus:ring-1 focus:ring-accent/30 shadow-[inset_0_1px_3px_rgba(0,0,0,0.1)] placeholder:text-muted/60"
                autoComplete="current-password"
              />
              <div className="flex gap-2">
                <button
                  onClick={() => handleTestConnection(ncUrl.trim(), ncUser.trim(), ncPass.trim())}
                  disabled={!ncUrl.trim() || !ncUser.trim() || !ncPass.trim() || isTesting}
                  className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-border px-4 py-2.5 text-sm font-medium text-foreground transition-all duration-100 hover:bg-surface-hover active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none"
                >
                  {isTesting ? (
                    <><Loader2 size={16} className="animate-spin" />Testing…</>
                  ) : (
                    <><Wifi size={16} />Test</>
                  )}
                </button>
                <button
                  onClick={handleSaveCredentials}
                  disabled={!ncUrl.trim() || !ncUser.trim() || !ncPass.trim()}
                  className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-sm font-medium text-accent-fg transition-all duration-100 hover:opacity-90 active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none shadow-[inset_0_1px_0_rgba(255,255,255,0.2),_0_2px_4px_rgba(0,0,0,0.15)]"
                >
                  <Cloud size={16} />
                  Connect & Save
                </button>
              </div>
              {/* Test result feedback */}
              {testResult && (
                <div className={`flex items-start gap-2 rounded-lg border px-3 py-2 text-xs ${
                  testResult.ok
                    ? 'border-emerald-500/30 bg-emerald-500/10'
                    : 'border-red-500/30 bg-red-500/10'
                }`}>
                  {testResult.ok
                    ? <CheckCircle size={14} className="mt-0.5 shrink-0 text-emerald-400" />
                    : <AlertCircle size={14} className="mt-0.5 shrink-0 text-red-400" />
                  }
                  <p className={testResult.ok ? 'text-emerald-300' : 'text-red-300'}>
                    {testResult.message}
                  </p>
                </div>
              )}
            </div>
          ) : (
            /* ---------- Connected State ---------- */
            <div className="space-y-3">
              {/* Connection info */}
              <div className="rounded-xl shadow-md glass bg-black/5 p-3">
                <div className="flex items-center gap-2 text-xs">
                  <div className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                  <span className="font-medium text-foreground">Connected</span>
                </div>
                <p className="mt-1 text-xs text-muted truncate">{ncServerUrl}</p>
                <p className="text-xs text-muted">User: {ncUsername}</p>
                <p className="text-xs text-muted">Last sync: {formatLastSync(ncLastSync)}</p>
              </div>

              {/* Auto-Sync interval */}
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Timer size={16} className="text-muted" />
                  <span className="text-sm font-medium">Auto-Sync</span>
                </div>
                <InlineSelect
                  value={syncInterval}
                  onChange={(v) => setSyncInterval(v as SyncInterval)}
                  className="max-w-[45%]"
                  options={[
                    { value: 'manual', label: 'Manual Only' },
                    { value: 'onExit', label: 'On Editor Close' },
                    { value: '10m', label: 'Every 10 min' },
                    { value: '1h', label: 'Every 1 hour' },
                  ]}
                />
              </div>

              {/* Action buttons row */}
              <div className="flex gap-2">
                <button
                  id="nc-test-connection"
                  onClick={() => handleTestConnection()}
                  disabled={isTesting || syncStatus === 'syncing'}
                  className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-border px-4 py-2.5 text-sm font-medium text-foreground transition-all duration-100 hover:bg-surface-hover active:scale-95 disabled:opacity-50 disabled:transform-none"
                >
                  {isTesting ? (
                    <><Loader2 size={16} className="animate-spin" />Testing…</>
                  ) : (
                    <><Wifi size={16} />Test</>
                  )}
                </button>
                <button
                  id="nc-sync-now"
                  onClick={handleSync}
                  disabled={syncStatus === 'syncing' || isTesting}
                  className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-sm font-medium text-accent-fg transition-all duration-100 hover:opacity-90 active:scale-95 disabled:opacity-70 disabled:transform-none shadow-[inset_0_1px_0_rgba(255,255,255,0.2),_0_2px_4px_rgba(0,0,0,0.15)]"
                >
                  {syncStatus === 'syncing' ? (
                    <><Loader2 size={16} className="animate-spin" />Syncing…</>
                  ) : (
                    <><RefreshCw size={16} />Sync Now</>
                  )}
                </button>
              </div>

              {/* Test result feedback */}
              {testResult && (
                <div className={`flex items-start gap-2 rounded-lg border px-3 py-2 text-xs ${
                  testResult.ok
                    ? 'border-emerald-500/30 bg-emerald-500/10'
                    : 'border-red-500/30 bg-red-500/10'
                }`}>
                  {testResult.ok
                    ? <CheckCircle size={14} className="mt-0.5 shrink-0 text-emerald-400" />
                    : <AlertCircle size={14} className="mt-0.5 shrink-0 text-red-400" />
                  }
                  <p className={testResult.ok ? 'text-emerald-300' : 'text-red-300'}>
                    {testResult.message}
                  </p>
                </div>
              )}

              {/* Sync status */}
              {syncStatus === 'success' && syncResult && (
                <div className="flex items-start gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs">
                  <CheckCircle size={14} className="mt-0.5 shrink-0 text-emerald-400" />
                  <div>
                    <p className="font-medium text-emerald-300">Sync complete</p>
                    <p className="text-emerald-300/70">
                      {syncResult.pushed} pushed, {syncResult.pulled} pulled
                      {syncResult.errors.length > 0 && `, ${syncResult.errors.length} errors`}
                    </p>
                  </div>
                </div>
              )}

              {syncStatus === 'error' && (
                <div className="flex items-start gap-2 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs">
                  <AlertCircle size={14} className="mt-0.5 shrink-0 text-red-400" />
                  <div>
                    <p className="font-medium text-red-300">Sync failed</p>
                    <p className="text-red-300/70">{syncError || 'Unknown error'}</p>
                  </div>
                </div>
              )}

              {/* Disconnect */}
              <button
                onClick={handleDisconnect}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-border px-4 py-2 text-sm font-medium text-muted transition-all duration-100 hover:bg-surface-hover hover:text-foreground active:scale-95"
              >
                <Unplug size={16} />
                Disconnect
              </button>
            </div>
          )}
            </div>
          </>
        )}

        <hr className="border-t border-border/15" />

        {/* Notizen & Backup Import */}
        <div>
          <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold">
            <Upload size={16} className="text-accent" />
            Import Notes & Backup
          </h3>
          <p className="mb-3 text-xs text-muted">
            Import JSON backups exported from Notizz or Google Keep Takeout JSON files.
          </p>
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-border px-4 py-2 text-sm font-medium transition-all duration-100 hover:bg-surface-hover active:scale-95 shadow-sm">
            <Upload size={16} />
            Choose Files (.json)
            <input
              ref={fileInputRef}
              type="file"
              accept=".json"
              multiple
              onChange={handleImport}
              className="hidden"
            />
          </label>
          {importStatus && (
            <p className="mt-2 flex items-center gap-1 text-xs text-accent">
              <Check size={14} />
              {importStatus}
            </p>
          )}
        </div>

        <hr className="border-t border-border/15" />

        {/* Deduplicate Notes */}
        <div>
          <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold">
            <Copy size={16} className="text-accent" />
            Clean Duplicates
          </h3>
          <p className="mb-3 text-xs text-muted">
            Scan and merge duplicate notes created during sync or multiple imports.
          </p>
          <button
            onClick={handleDeduplicate}
            className="flex items-center justify-center gap-2 rounded-xl border border-border px-4 py-2 text-sm font-medium text-foreground transition-all duration-100 hover:bg-surface-hover active:scale-95 shadow-sm"
          >
            <Copy size={16} />
            Remove Duplicate Notes
          </button>
          {dedupStatus && (
            <p className="mt-2 flex items-center gap-1 text-xs text-accent">
              <Check size={14} />
              {dedupStatus}
            </p>
          )}
        </div>

        <hr className="border-t border-border/15" />

        {/* Export Notes */}
        <div>
          <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold">
            <Download size={16} className="text-accent" />
            Export Notes
          </h3>
          <p className="mb-3 text-xs text-muted">
            Download all your notes as a file for backup or transfer.
          </p>
          <div className="flex gap-2">
            <button
              onClick={() => exportNotesAsJson(useStore.getState().notes)}
              className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-border px-4 py-2.5 text-sm font-medium text-foreground transition-all duration-100 hover:bg-surface-hover active:scale-95"
            >
              <FileJson size={16} />
              JSON
            </button>
            <button
              onClick={() => exportNotesAsMarkdown(useStore.getState().notes)}
              className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-border px-4 py-2.5 text-sm font-medium text-foreground transition-all duration-100 hover:bg-surface-hover active:scale-95"
            >
              <FileText size={16} />
              Markdown
            </button>
          </div>
        </div>

        <hr className="border-t border-border/15" />

        {/* Advanced Tools Toggle */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Wrench size={18} className="text-accent" />
            <span className="text-sm font-medium">Advanced Tools</span>
          </div>
          <Switch.Root
            checked={advancedToolsEnabled}
            onCheckedChange={setAdvancedToolsEnabled}
            className="relative h-6 w-11 rounded-full bg-border/40 border border-border/10 transition-colors data-[state=checked]:bg-accent data-[state=checked]:border-accent/10 shadow-[inset_0_1.5px_3px_rgba(0,0,0,0.15)] outline-none"
          >
            <Switch.Thumb className="block h-5 w-5 translate-x-0.5 rounded-full bg-white shadow-[0_2px_4px_rgba(0,0,0,0.25)] transition-transform data-[state=checked]:translate-x-[1.35rem]" />
          </Switch.Root>
        </div>

        {/* Advanced Tools Panel */}
        {advancedToolsEnabled && (
          <div className="rounded-2xl shadow-md glass bg-black/5 p-4">
            <AdvancedTools />
          </div>
        )}

        <div className="pt-4 border-t border-border/40 flex flex-col items-center gap-1 text-xs text-muted/30 font-medium">
          <span className="tracking-widest uppercase text-[10px]">Notizz App</span>
          <span className="font-mono">v{process.env.NEXT_PUBLIC_APP_VERSION || '0.2.3'}</span>
        </div>
      </div>
    </>
  );
}
