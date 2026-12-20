'use client';

import { useState, useCallback, useRef, useMemo, useEffect } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Capacitor } from '@capacitor/core';
import { App as CapacitorApp } from '@capacitor/app';
import Sidebar from './Sidebar';
import Header from './Header';
import SettingsContent from '../settings/SettingsContent';
import { NavigationProvider } from './NavigationContext';
import { registerBackHandler, executeBackHandlers } from '@/lib/backHandler';
import { showToast } from '@/components/ui/Toast';
import { useStore } from '@/store/useStore';
import { useReminderScheduler } from '@/hooks/useReminderScheduler';
import { initNativeNotificationListeners } from '@/utils/notificationScheduler';

const SIDEBAR_WIDTH = 256;
const SWIPE_THRESHOLD = 60;

export default function AppShell({ children }: { children: React.ReactNode }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const setEditingNoteId = useStore((s) => s.setEditingNoteId);
  const updateNote = useStore((s) => s.updateNote);

  // Hook up active-tab reminder scheduler
  useReminderScheduler({
    onOpenNote: useCallback((noteId) => {
      setEditingNoteId(noteId);
    }, [setEditingNoteId]),
  });

  // Listen to native Capacitor local notification taps & foreground deliveries
  useEffect(() => {
    return initNativeNotificationListeners({
      onOpenNote: (noteId) => {
        setEditingNoteId(noteId);
      },
      onNotificationReceived: (noteId) => {
        updateNote(noteId, { reminderFired: true });
      },
    });
  }, [setEditingNoteId, updateNote]);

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

  const toggleSidebar = useCallback(() => setSidebarOpen((o) => !o), []);
  const closeSidebar = useCallback(() => setSidebarOpen(false), []);
  const openSidebar = useCallback(() => setSidebarOpen(true), []);
  const openSettings = useCallback(() => {
    setSidebarOpen(false);
    setSettingsOpen(true);
  }, []);
  const closeSettings = useCallback(() => {
    setSettingsOpen(false);
  }, []);

  // ── Refs for back handler (always read latest state) ──
  const sidebarOpenRef = useRef(sidebarOpen);
  sidebarOpenRef.current = sidebarOpen;
  const settingsOpenRef = useRef(settingsOpen);
  settingsOpenRef.current = settingsOpen;

  // Register back handlers for sidebar (priority 20) and settings (priority 30)
  useEffect(() => {
    const unregSettings = registerBackHandler(30, () => {
      if (settingsOpenRef.current) {
        setSettingsOpen(false);
        return true;
      }
      return false;
    });
    const unregSidebar = registerBackHandler(20, () => {
      if (sidebarOpenRef.current) {
        setSidebarOpen(false);
        return true;
      }
      return false;
    });
    return () => { unregSettings(); unregSidebar(); };
  }, []);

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
        showToast({ message: 'Press back again to exit', durationMs: 2000 });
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
      showToast({ message: 'Press back again to exit', durationMs: 2000 });
      // Re-push guard so we can catch the second back press
      history.pushState({ notizz: true, guard: 'exit-prompt' }, '');
    };

    window.addEventListener('popstate', handlePopstate, true); // capture phase
    return () => window.removeEventListener('popstate', handlePopstate, true);
  }, []);

  // Overlay swipe-to-close for sidebar
  const touchStartXRef = useRef<number | null>(null);
  const touchStartYRef = useRef<number | null>(null);
  const touchDeltaXRef = useRef(0);
  const touchDirectionRef = useRef<'none' | 'horizontal' | 'vertical'>('none');

  const handleOverlayTouchStart = useCallback((e: React.TouchEvent) => {
    touchStartXRef.current = e.touches[0].clientX;
    touchStartYRef.current = e.touches[0].clientY;
    touchDeltaXRef.current = 0;
    touchDirectionRef.current = 'none';
  }, []);

  const handleOverlayTouchMove = useCallback((e: React.TouchEvent) => {
    if (touchStartXRef.current === null || touchStartYRef.current === null) return;
    const dx = e.touches[0].clientX - touchStartXRef.current;
    const dy = e.touches[0].clientY - touchStartYRef.current;

    if (touchDirectionRef.current === 'none') {
      const absX = Math.abs(dx);
      const absY = Math.abs(dy);
      if (absX > 10 || absY > 10) {
        if (absY > absX) {
          touchDirectionRef.current = 'vertical';
        } else {
          touchDirectionRef.current = 'horizontal';
        }
      }
    }

    if (touchDirectionRef.current === 'horizontal') {
      touchDeltaXRef.current = dx;
    } else {
      touchDeltaXRef.current = 0;
    }
  }, []);

  const handleOverlayTouchEnd = useCallback(() => {
    if (touchDirectionRef.current === 'horizontal' && touchDeltaXRef.current < -SWIPE_THRESHOLD) {
      setSidebarOpen(false);
    }
    touchStartXRef.current = null;
    touchStartYRef.current = null;
    touchDeltaXRef.current = 0;
    touchDirectionRef.current = 'none';
  }, []);

  // Swipe-to-close for settings panel (swipe right to close)
  const handleSettingsTouchStart = useCallback((e: React.TouchEvent) => {
    touchStartXRef.current = e.touches[0].clientX;
    touchStartYRef.current = e.touches[0].clientY;
    touchDeltaXRef.current = 0;
    touchDirectionRef.current = 'none';
  }, []);

  const handleSettingsTouchMove = useCallback((e: React.TouchEvent) => {
    if (touchStartXRef.current === null || touchStartYRef.current === null) return;
    const dx = e.touches[0].clientX - touchStartXRef.current;
    const dy = e.touches[0].clientY - touchStartYRef.current;

    if (touchDirectionRef.current === 'none') {
      const absX = Math.abs(dx);
      const absY = Math.abs(dy);
      if (absX > 10 || absY > 10) {
        if (absY > absX) {
          touchDirectionRef.current = 'vertical';
        } else {
          touchDirectionRef.current = 'horizontal';
        }
      }
    }

    if (touchDirectionRef.current === 'horizontal') {
      touchDeltaXRef.current = dx;
    } else {
      touchDeltaXRef.current = 0;
    }
  }, []);

  const handleSettingsTouchEnd = useCallback(() => {
    if (touchDirectionRef.current === 'horizontal' && touchDeltaXRef.current > SWIPE_THRESHOLD) {
      closeSettings();
    }
    touchStartXRef.current = null;
    touchStartYRef.current = null;
    touchDeltaXRef.current = 0;
    touchDirectionRef.current = 'none';
  }, [closeSettings]);

  const getTransform = () => {
    if (settingsOpen) return 'translateX(-100%)';
    if (sidebarOpen) return `translateX(${SIDEBAR_WIDTH}px)`;
    return 'translateX(0)';
  };

  const navValue = useMemo(() => ({ openSidebar, openSettings }), [openSidebar, openSettings]);

  return (
    <NavigationProvider value={navValue}>
      <div className="flex h-screen overflow-hidden">
        <Sidebar isOpen={sidebarOpen} onClose={closeSidebar} />

        <div
          className="flex flex-1 flex-col overflow-hidden transition-transform duration-300 ease-in-out md:!transform-none"
          style={{ transform: getTransform() }}
        >
          <Header onMenuClick={toggleSidebar} onSettingsOpen={openSettings} />
          <main className="flex-1 overflow-hidden">
            {children}
          </main>

          {/* Dimmed overlay + swipe-to-close when sidebar is open */}
          <div
            className={`fixed inset-0 z-30 bg-black/40 md:hidden transition-opacity duration-300 ${
              sidebarOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
            }`}
            onClick={sidebarOpen ? closeSidebar : undefined}
            onTouchStart={sidebarOpen ? handleOverlayTouchStart : undefined}
            onTouchMove={sidebarOpen ? handleOverlayTouchMove : undefined}
            onTouchEnd={sidebarOpen ? handleOverlayTouchEnd : undefined}
            aria-hidden
          />
        </div>

        {/* Mobile Settings Panel */}
        <div
          className={`fixed inset-y-0 right-0 z-40 w-full flex flex-col menu-surface transition-transform duration-300 ease-in-out md:hidden ${
            settingsOpen ? 'translate-x-0' : 'translate-x-full'
          }`}
          style={{ willChange: 'transform', borderLeft: 'none', borderRight: 'none' }}
          onTouchStart={settingsOpen ? handleSettingsTouchStart : undefined}
          onTouchMove={settingsOpen ? handleSettingsTouchMove : undefined}
          onTouchEnd={settingsOpen ? handleSettingsTouchEnd : undefined}
        >
          <header className="flex h-14 shrink-0 items-center gap-3 px-4 shadow-[0_1px_3px_rgba(0,0,0,0.1),_0_2px_8px_-4px_rgba(0,0,0,0.15)] border-b border-border/10">
            <button
              onClick={closeSettings}
              className="rounded-xl p-1.5 hover:bg-surface-hover text-muted hover:text-foreground shrink-0 transition-transform active:scale-95 duration-100"
              aria-label="Back from settings"
            >
              <ArrowLeft size={20} />
            </button>
            <h1 className="text-base font-semibold">Settings</h1>
          </header>
          <div className="flex-1 overflow-y-auto p-6">
            <SettingsContent onClose={closeSettings} panelMode />
          </div>
        </div>
      </div>
    </NavigationProvider>
  );
}
