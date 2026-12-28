'use client';

import { useCallback, useState } from 'react';
import { AlertCircle, CheckCircle, Cloud, Loader2, RefreshCw, Timer, Unplug, Wifi } from 'lucide-react';
import InlineSelect from '@/components/ui/InlineSelect';
import { formatDateTime, useT } from '@/lib/i18n';
import { useStore, type SyncInterval } from '@/store/useStore';
import { syncWithNextcloud, testConnection, type ConnectionTestResult, type SyncResult } from '@/utils/nextcloudSync';
import { inputClass, SettingsGroup } from './ui';

export default function NextcloudSettings() {
  const t = useT();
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

  // Local form state for NC credentials
  const [ncUrl, setNcUrl] = useState(ncServerUrl);
  const [ncUser, setNcUser] = useState(ncUsername);
  const [ncPass, setNcPass] = useState(ncAppPassword);
  const [syncResult, setSyncResult] = useState<SyncResult | null>(null);
  const [testResult, setTestResult] = useState<ConnectionTestResult | null>(null);
  const [isTesting, setIsTesting] = useState(false);

  const isConnected = !!(ncServerUrl && ncUsername && ncAppPassword);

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

  const formatLastSync = (ts: number) => (ts ? formatDateTime(ts) : t('never'));

  return (
    <SettingsGroup title="Nextcloud">
      <div className="p-4">
    {!isConnected ? (
      /* ---------- Credentials Form ---------- */
      <div className="space-y-3">
        <p className="text-xs text-muted">
          {t('Connect to your Nextcloud server to sync notes. Use an app password for this.')}
        </p>
        <input
          id="nc-server-url"
          type="url"
          value={ncUrl}
          onChange={(e) => setNcUrl(e.target.value)}
          placeholder="https://cloud.example.com"
          className={inputClass}
          autoComplete="url"
        />
        <input
          id="nc-username"
          type="text"
          value={ncUser}
          onChange={(e) => setNcUser(e.target.value)}
          placeholder={t('Username')}
          className={inputClass}
          autoComplete="username"
        />
        <input
          id="nc-app-password"
          type="password"
          value={ncPass}
          onChange={(e) => setNcPass(e.target.value)}
          placeholder={t('App password')}
          className={inputClass}
          autoComplete="current-password"
        />
        <div className="flex gap-2">
          <button
            onClick={() => handleTestConnection(ncUrl.trim(), ncUser.trim(), ncPass.trim())}
            disabled={!ncUrl.trim() || !ncUser.trim() || !ncPass.trim() || isTesting}
            className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-border px-4 py-2.5 text-sm font-medium text-foreground transition-all duration-100 hover:bg-surface-hover active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none"
          >
            {isTesting ? (
              <><Loader2 size={16} className="animate-spin" />{t('Testing …')}</>
            ) : (
              <><Wifi size={16} />{t('Test')}</>
            )}
          </button>
          <button
            onClick={handleSaveCredentials}
            disabled={!ncUrl.trim() || !ncUser.trim() || !ncPass.trim()}
            className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-sm font-medium text-accent-fg transition-all duration-100 hover:opacity-90 active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none shadow-[inset_0_1px_0_rgba(255,255,255,0.2),_0_2px_4px_rgba(0,0,0,0.15)]"
          >
            <Cloud size={16} />
            {t('Connect')}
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
            <span className="font-medium text-foreground">{t('Connected')}</span>
          </div>
          <p className="mt-1 text-xs text-muted truncate">{ncServerUrl}</p>
          <p className="text-xs text-muted">{t('User:')} {ncUsername}</p>
          <p className="text-xs text-muted">{t('Last sync:')} {formatLastSync(ncLastSync)}</p>
        </div>

        {/* Auto-Sync interval */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Timer size={16} className="text-muted" />
            <span className="text-sm font-medium">{t('Automatic')}</span>
          </div>
          <InlineSelect
            value={syncInterval}
            onChange={(v) => setSyncInterval(v as SyncInterval)}
            className="max-w-[45%]"
            options={[
              { value: 'manual', label: t('Only manually') },
              { value: 'onExit', label: t('On changes') },
              { value: '10m', label: t('Every 10 min') },
              { value: '1h', label: t('Hourly') },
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
              <><Loader2 size={16} className="animate-spin" />{t('Testing …')}</>
            ) : (
              <><Wifi size={16} />{t('Test')}</>
            )}
          </button>
          <button
            id="nc-sync-now"
            onClick={handleSync}
            disabled={syncStatus === 'syncing' || isTesting}
            className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-sm font-medium text-accent-fg transition-all duration-100 hover:opacity-90 active:scale-95 disabled:opacity-70 disabled:transform-none shadow-[inset_0_1px_0_rgba(255,255,255,0.2),_0_2px_4px_rgba(0,0,0,0.15)]"
          >
            {syncStatus === 'syncing' ? (
              <><Loader2 size={16} className="animate-spin" />{t('Running …')}</>
            ) : (
              <><RefreshCw size={16} />{t('Sync now')}</>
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
              <p className="font-medium text-emerald-300">{t('Sync finished')}</p>
              <p className="text-emerald-300/70">
                {t('{pushed} sent, {pulled} received', { pushed: syncResult.pushed, pulled: syncResult.pulled })}
                {syncResult.errors.length > 0 && `, ${t('{n} errors', { n: syncResult.errors.length })}`}
              </p>
            </div>
          </div>
        )}

        {syncStatus === 'error' && (
          <div className="flex items-start gap-2 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs">
            <AlertCircle size={14} className="mt-0.5 shrink-0 text-red-400" />
            <div>
              <p className="font-medium text-red-300">{t('Sync failed')}</p>
              <p className="text-red-300/70">{syncError || t('Unknown error')}</p>
            </div>
          </div>
        )}

        {/* Disconnect */}
        <button
          onClick={handleDisconnect}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-border px-4 py-2 text-sm font-medium text-muted transition-all duration-100 hover:bg-surface-hover hover:text-foreground active:scale-95"
        >
          <Unplug size={16} />
          {t('Disconnect')}
        </button>
      </div>
    )}
      </div>
    </SettingsGroup>
  );
}
