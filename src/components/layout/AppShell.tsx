'use client';

import { useCallback, useEffect, useMemo, useRef } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Capacitor } from '@capacitor/core';
import { App as CapacitorApp } from '@capacitor/app';
import { t as translate, useT } from '@/lib/i18n';
import Sidebar from './Sidebar';
import Header from './Header';
import SettingsContent from '../settings/SettingsContent';
import { registerBackHandler, executeBackHandlers } from '@/lib/backHandler';
import { showToast } from '@/components/ui/Toast';
import SaveErrorBanner from '@/components/ui/SaveErrorBanner';
import { useStore } from '@/store/useStore';
import { useReminderScheduler } from '@/hooks/useReminderScheduler';
import { useLatest } from '@/hooks/useLatest';
import { initNativeNotificationListeners } from '@/utils/notificationScheduler';
import { usePanels } from './usePanels';

export default function AppShell({ children }: { children: React.ReactNode }) {
  const t = useT();
  const rootRef = useRef<HTMLDivElement>(null);
  const sidebarRef = useRef<HTMLElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const settingsRef = useRef<HTMLDivElement>(null);
  const panelRefs = useMemo(
    () => ({ root: rootRef, sidebar: sidebarRef, content: contentRef, overlay: overlayRef, settings: settingsRef }),
    [],
  );
  const { panel, open, settingsMounted } = usePanels(panelRefs);

  const setEditingNoteId = useStore((s) => s.setEditingNoteId);
  const patchNote = useStore((s) => s.updateNoteFromSync);

  useReminderScheduler(setEditingNoteId);

  // Listen to native Capacitor local notification taps & foreground deliveries
  useEffect(() => {
    return initNativeNotificationListeners({
      onOpenNote: (noteId) => {
        setEditingNoteId(noteId);
      },
      onNotificationReceived: (noteId) => {
        patchNote(noteId, { reminderFired: true });
      },
    });
  }, [setEditingNoteId, patchNote]);

  // Listen to Service Worker message triggers for OPEN_NOTE (web PWA)
  useEffect(() => {
    if (
      typeof navigator === 'undefined' ||
      Capacitor.isNativePlatform() ||
      !('serviceWorker' in navigator)
    ) {
      return;
    }

    const handleMessage = (event: MessageEvent) => {
      if (event.data && event.data.type === 'OPEN_NOTE') {
        const noteId = event.data.noteId;
        if (noteId) {
          setEditingNoteId(noteId);
        }
      }
    };

    navigator.serviceWorker.addEventListener('message', handleMessage);
    return () => navigator.serviceWorker.removeEventListener('message', handleMessage);
  }, [setEditingNoteId]);

  const openSidebar = useCallback(() => open('sidebar'), [open]);
  const openSettings = useCallback(() => open('settings'), [open]);
  const closePanel = useCallback(() => open('none'), [open]);

  // Back button closes an open panel
  const panelRef = useLatest(panel);
  useEffect(
    () => registerBackHandler(30, () => {
      if (panelRef.current === 'none') return false;
      closePanel();
      return true;
    }),
    [panelRef, closePanel],
  );

  // ── Hardware back button (native Capacitor APK & Android Web/PWA) ──
  useEffect(() => {
    if (Capacitor.isNativePlatform()) {
      let lastBackTime = 0;
      let disposed = false;
      let removeListener: (() => Promise<void>) | null = null;

      void CapacitorApp.addListener('backButton', () => {
        if (executeBackHandlers()) {
          return;
        }
        const now = Date.now();
        if (now - lastBackTime < 2000) {
          void CapacitorApp.exitApp();
          return;
        }
        lastBackTime = now;
        showToast({ message: translate('Press back again to exit'), durationMs: 2000 });
      }).then((handle) => {
        if (disposed) {
          void handle.remove();
        } else {
          removeListener = () => handle.remove();
        }
      });

      return () => {
        disposed = true;
        if (removeListener) {
          void removeListener();
        }
      };
    }

    const GUARD_COUNT = 3;

    // Push guard entries
    for (let i = 0; i < GUARD_COUNT; i++) {
      history.pushState({ notizz: true, guard: i }, '');
    }

    let lastBackTime = 0;

    const handlePopstate = (e: PopStateEvent) => {
      // Ignore popstate events that aren't from our guard entries
      if (!e.state || !e.state.notizz) {
        return;
      }

      // Stop propagation to prevent Next.js router from intercepting and breaking the guard stack
      e.stopImmediatePropagation();

      if (executeBackHandlers()) {
        // Something was closed — replenish guard entry
        history.pushState({ notizz: true, guard: 'replenish' }, '');
        return;
      }

      // Nothing to close — double-tap to exit
      const now = Date.now();
      if (now - lastBackTime < 2000) {
        // Second tap within 2s — exit app by clearing guards
        history.go(-10);
        return;
      }
      lastBackTime = now;
      showToast({ message: translate('Press back again to exit'), durationMs: 2000 });
      // Re-push guard so we can catch the second back press
      history.pushState({ notizz: true, guard: 'exit-prompt' }, '');
    };

    window.addEventListener('popstate', handlePopstate, true); // capture phase
    return () => window.removeEventListener('popstate', handlePopstate, true);
  }, []);


  return (
    <>
      <div ref={rootRef} className="flex h-dvh overflow-hidden">
        <Sidebar panelRef={sidebarRef} onClose={closePanel} />

        <div ref={contentRef} className="flex flex-1 min-w-0 flex-col overflow-hidden md:!transform-none">
          <Header onMenuClick={openSidebar} onSettingsOpen={openSettings} />
          <SaveErrorBanner />
          <main className="flex-1 overflow-hidden">
            {children}
          </main>

          {/* Dims the notes while the sidebar is open */}
          <div
            ref={overlayRef}
            className="fixed inset-0 z-30 bg-black/40 opacity-0 pointer-events-none touch-pan-y md:hidden"
            onClick={closePanel}
            aria-hidden
          />
        </div>

        {/* Mobile Settings Panel */}
        <div
          ref={settingsRef}
          className="fixed inset-y-0 right-0 z-40 flex w-full flex-col menu-surface !border-x-0 touch-pan-y md:hidden"
          style={{ transform: 'translateX(100%)' }}
          inert={panel !== 'settings'}
        >
          <header className="flex top-bar shrink-0 items-center gap-3 px-4 shadow-[0_1px_3px_rgba(0,0,0,0.1),_0_2px_8px_-4px_rgba(0,0,0,0.15)] border-b border-border/10">
            <button
              onClick={closePanel}
              className="rounded-xl p-1.5 hover:bg-surface-hover text-muted hover:text-foreground shrink-0 transition-transform active:scale-95 duration-100"
              aria-label={t('Close settings')}
            >
              <ArrowLeft size={20} />
            </button>
            <h1 className="text-base font-semibold">{t('Settings')}</h1>
          </header>
          <div className="flex-1 overflow-y-auto p-6 pb-[calc(1.5rem+var(--safe-bottom))]">
            {settingsMounted && <SettingsContent onClose={closePanel} panelMode />}
          </div>
        </div>
      </div>
    </>
  );
}
