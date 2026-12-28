'use client';

import { useEffect, useRef } from 'react';
import { Capacitor, SystemBars, SystemBarsStyle } from '@capacitor/core';
import { useStore } from '@/store/useStore';
import { useHydration } from '@/hooks/useHydration';
import { syncWithNextcloud } from '@/utils/nextcloudSync';
import { MotionConfig } from 'framer-motion';
import LoadErrorScreen from '@/components/ui/LoadErrorScreen';
import ToastContainer from '@/components/ui/Toast';
import { runDailyBackup } from '@/lib/backup';

const INTERVAL_MS: Record<string, number> = {
  '10m': 10 * 60 * 1000,
  '1h':  60 * 60 * 1000,
};

/** Debounce delay for auto-sync after a note mutation (ms) */
const AUTO_SYNC_DEBOUNCE_MS = 3000;

export default function ClientProvider({ children }: { children: React.ReactNode }) {
  const hydration = useHydration();
  const hydrated = hydration.status === 'ready';
  const theme = useStore((s) => s.theme);
  const language = useStore((s) => s.language);
  const syncInterval = useStore((s) => s.syncInterval);
  const ncServerUrl = useStore((s) => s.ncServerUrl);
  const syncPaused = useStore((s) => s.syncPaused);
  const showNextcloudSync = useStore((s) => s.showNextcloudSync);
  const syncTriggered = useRef(false);
  const autoSyncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const root = document.documentElement;
    // Everything changes colour in the same frame, nothing lags behind with its own transition
    root.classList.add('theme-switch');
    root.classList.remove('dark', 'light');
    root.classList.add(theme);
    const timer = setTimeout(() => root.classList.remove('theme-switch'), 60);
    if (Capacitor.isNativePlatform()) {
      // Clock and battery have to stand out against the app, not the system theme
      void SystemBars.setStyle({ style: theme === 'dark' ? SystemBarsStyle.Dark : SystemBarsStyle.Light });
    }
    return () => clearTimeout(timer);
  }, [theme]);

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  // Housekeeping on start and whenever the app is opened again
  useEffect(() => {
    if (!hydrated) return;
    // Ask the browser not to clear the notes when it needs space
    void navigator.storage?.persist?.();

    const run = () => {
      if (document.visibilityState !== 'visible') return;
      useStore.getState().purgeExpiredTrash();
      runDailyBackup().catch((error) => console.error('Backup fehlgeschlagen:', error));
    };
    run();
    document.addEventListener('visibilitychange', run);
    return () => document.removeEventListener('visibilitychange', run);
  }, [hydrated]);

  // Register Service Worker for PWA / Offline support (web only, not inside native APK)
  useEffect(() => {
    if (
      typeof window !== 'undefined' &&
      !Capacitor.isNativePlatform() &&
      'serviceWorker' in navigator
    ) {
      navigator.serviceWorker
        .register('/sw.js')
        .then((reg) => {
          console.log('PWA Service Worker registered:', reg.scope);
        })
        .catch((err) => {
          console.error('Service Worker registration failed:', err);
        });
    }
  }, []);

  // Auto-sync with Nextcloud on app load (fire-and-forget)
  useEffect(() => {
    if (!hydrated || !showNextcloudSync || syncTriggered.current) return;
    const { ncServerUrl: url, ncUsername, ncAppPassword, syncPaused: paused } = useStore.getState();
    if (url && ncUsername && ncAppPassword && !paused) {
      syncTriggered.current = true;
      syncWithNextcloud().catch(() => {
        // Silently fail — user can manually trigger sync from settings
      });
    }
  }, [hydrated, showNextcloudSync]);

  // Interval-based auto-sync (10m / 1h)
  useEffect(() => {
    if (!hydrated || !showNextcloudSync || !ncServerUrl || syncPaused) return;

    const ms = INTERVAL_MS[syncInterval];
    if (!ms) return; // 'manual' or 'onExit' — no interval

    const id = setInterval(() => {
      const { syncStatus, syncPaused: paused } = useStore.getState();
      if (syncStatus === 'syncing' || paused) return; // don't stack syncs or sync when paused
      syncWithNextcloud().catch(() => {});
    }, ms);

    return () => clearInterval(id);
  }, [hydrated, showNextcloudSync, syncInterval, ncServerUrl, syncPaused]);

  // Re-sync when the browser comes back online
  useEffect(() => {
    if (!hydrated || !showNextcloudSync || !ncServerUrl) return;

    const handleOnline = () => {
      const { syncPaused: paused, syncStatus } = useStore.getState();
      if (paused || syncStatus === 'syncing') return;
      syncWithNextcloud().catch(() => {});
    };

    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
  }, [hydrated, showNextcloudSync, ncServerUrl]);

  // Debounced auto-sync on ANY note mutation (archive, delete, folder change, pin, etc.)
  // Only active when syncInterval is 'onExit' (which now means "sync on every change")
  useEffect(() => {
    if (!hydrated || !showNextcloudSync || !ncServerUrl || syncPaused) return;
    const { syncInterval: interval } = useStore.getState();
    if (interval !== 'onExit') return;

    // Track notes array reference to detect mutations
    let prevNotesRef = useStore.getState().notes;
    let prevPendingDeletes = useStore.getState().pendingDeletes;

    const unsubscribe = useStore.subscribe((state) => {
      const { ncServerUrl: url, ncUsername, ncAppPassword, syncPaused: paused, syncStatus, syncInterval: si } = state;
      if (!url || !ncUsername || !ncAppPassword || paused || syncStatus === 'syncing' || si !== 'onExit') return;

      // Detect if notes array or pendingDeletes changed (not just reference but actual mutations)
      const notesChanged = state.notes !== prevNotesRef;
      const deletesChanged = state.pendingDeletes !== prevPendingDeletes;
      prevNotesRef = state.notes;
      prevPendingDeletes = state.pendingDeletes;

      if (!notesChanged && !deletesChanged) return;

      // Debounce: clear any pending sync timer and set a new one
      if (autoSyncTimerRef.current) {
        clearTimeout(autoSyncTimerRef.current);
      }
      autoSyncTimerRef.current = setTimeout(() => {
        const latest = useStore.getState();
        if (latest.syncStatus === 'syncing' || latest.syncPaused) return;
        syncWithNextcloud().catch(() => {});
        autoSyncTimerRef.current = null;
      }, AUTO_SYNC_DEBOUNCE_MS);
    });

    return () => {
      unsubscribe();
      if (autoSyncTimerRef.current) {
        clearTimeout(autoSyncTimerRef.current);
        autoSyncTimerRef.current = null;
      }
    };
  }, [hydrated, showNextcloudSync, ncServerUrl, syncPaused, syncInterval]);

  // Sync when the page/tab loses visibility (user switches away)
  useEffect(() => {
    if (!hydrated || !showNextcloudSync || !ncServerUrl) return;

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        const { syncPaused: paused, syncStatus, ncServerUrl: url, ncUsername, ncAppPassword } = useStore.getState();
        if (!url || !ncUsername || !ncAppPassword || paused || syncStatus === 'syncing') return;
        syncWithNextcloud().catch(() => {});
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, [hydrated, showNextcloudSync, ncServerUrl]);

  if (hydration.status === 'error') return <LoadErrorScreen error={hydration.error} />;

  if (!hydrated) {
    return (
      <div className="flex h-dvh w-screen items-center justify-center bg-background">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-border border-t-accent" />
      </div>
    );
  }

  return (
    <MotionConfig reducedMotion="user">
      {children}
      <ToastContainer />
    </MotionConfig>
  );
}
