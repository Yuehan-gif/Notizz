'use client';

import { useState, useRef, useCallback } from 'react';
import { PanelLeft, Search, X, Settings as SettingsIcon, Cloud, CloudOff, CheckCircle, Loader2, PauseCircle, XCircle } from 'lucide-react';
import { useT } from '@/lib/i18n';
import { useStore } from '@/store/useStore';
import { abbreviateText, cn } from '@/lib/utils';
import { syncWithNextcloud, cancelSync } from '@/utils/nextcloudSync';
import SettingsModal from '../settings/SettingsModal';
import ViewSelect from './ViewSelect';

const searchEase = 'duration-[260ms] ease-[cubic-bezier(0.2,0.8,0.2,1)]';

interface HeaderProps {
  onMenuClick: () => void;
  onSettingsOpen?: () => void;
}

export default function Header({ onMenuClick, onSettingsOpen }: HeaderProps) {
  const t = useT();
  const searchQuery = useStore((s) => s.searchQuery);
  const setSearchQuery = useStore((s) => s.setSearchQuery);
  const syncStatus = useStore((s) => s.syncStatus);
  const ncServerUrl = useStore((s) => s.ncServerUrl);
  const syncPaused = useStore((s) => s.syncPaused);
  const syncProgress = useStore((s) => s.syncProgress);
  const showNextcloudSync = useStore((s) => s.showNextcloudSync);
  const activeView = useStore((s) => s.activeView);
  const useAbbreviations = useStore((s) => s.useAbbreviations);

  // Desktop modal state — only used on md+ screens
  const [desktopSettingsOpen, setDesktopSettingsOpen] = useState(false);

  const [searchExpanded, setSearchExpanded] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const isConnected = showNextcloudSync && !!ncServerUrl;
  const isFolderView = activeView !== 'all' && activeView !== 'archive' && activeView !== 'trash' && !activeView.startsWith('tag:');
  const rawTitle = activeView === 'all'
    ? t('All notes')
    : activeView === 'archive'
      ? t('Archive')
      : activeView === 'trash'
      ? t('Trash')
      : activeView.startsWith('tag:')
        ? `#${activeView.slice(4)}`
        : activeView;
  const viewTitle = isFolderView && useAbbreviations ? abbreviateText(rawTitle) : rawTitle;

  const handleSyncClick = () => {
    if (syncStatus === 'syncing') {
      cancelSync();
    } else if (!syncPaused) {
      syncWithNextcloud();
    }
  };

  const getSyncTitle = () => {
    if (syncPaused) return t('Sync paused');
    if (syncStatus === 'syncing') return syncProgress ? t('Syncing: {phase} {current}/{total}', { ...syncProgress }) : t('Syncing. Tap to cancel.');
    if (syncStatus === 'error') return t('The last sync failed. Tap to try again.');
    if (syncStatus === 'success') return t('Sync finished');
    if (syncStatus === 'cancelled') return t('Sync cancelled');
    return t('Connected. Tap to sync.');
  };

  const handleSettingsClick = () => {
    // On mobile (< md), delegate to AppShell's slide panel
    if (onSettingsOpen && window.innerWidth < 768) {
      onSettingsOpen();
    } else {
      // On desktop, open normal modal
      setDesktopSettingsOpen(true);
    }
  };

  const openSearch = () => {
    setSearchExpanded(true);
    // Right away: phones only open the keyboard while the tap is handled
    searchInputRef.current?.focus({ preventScroll: true });
  };

  const closeSearch = useCallback(() => {
    setSearchExpanded(false);
    setSearchQuery('');
    searchInputRef.current?.blur();
  }, [setSearchQuery]);

  // Close search on Escape
  const handleSearchKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === 'Escape') closeSearch();
  }, [closeSearch]);

  const iconBtnClass = 'grid h-11 w-11 place-items-center rounded-full transition-all duration-150 hover:bg-[var(--srf-hover)] active:scale-110 shrink-0';

  return (
    <>
      <header className="flex top-bar shrink-0 items-center gap-1 px-2 md:px-4 bg-background">
        {/* Hamburger (mobile) */}
        <button
          onClick={onMenuClick}
          className={`${iconBtnClass} md:hidden text-muted hover:text-foreground`}
          aria-label={t('Open menu')}
        >
          <PanelLeft size={20} />
        </button>

        <h1 className="hidden md:block mr-auto truncate text-base font-semibold">{viewTitle}</h1>

        {/* Desktop: always-visible search field */}
        <div className="relative hidden md:block flex-1 max-w-md">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
          <input
            id="global-search-desktop"
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t('Search notes')}
            className="w-full h-10 rounded-full pl-9 pr-3 text-sm outline-none placeholder:text-muted/50 transition-colors"
            style={{
              background: 'var(--srf)',
              border: '1px solid var(--brd)',
            }}
          />
        </div>

        {/* Mobile: title and search share the space. The field waits at the right
            with only its magnifier in view and slides over the title as a whole,
            so the magnifier of the button becomes the one in the field. */}
        <div className="relative flex h-11 min-w-0 flex-1 pr-11 md:hidden">
          <div className="absolute inset-0 overflow-clip">
            <div
              className={cn(
                'absolute inset-0 text-muted transition-transform',
                searchEase,
                !searchExpanded && 'translate-x-[calc(100%-2.75rem)] pointer-events-none',
              )}
            >
              <div
                className={cn(
                  'absolute inset-0 rounded-full border border-border bg-surface transition-opacity',
                  searchEase,
                  !searchExpanded && 'opacity-0',
                )}
              />
              <Search
                size={20}
                className={cn('absolute left-3 top-3 transition-transform', searchEase, searchExpanded && 'scale-[0.8]')}
              />
              <input
                ref={searchInputRef}
                id="global-search-mobile"
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={handleSearchKeyDown}
                placeholder={t('Search')}
                tabIndex={searchExpanded ? 0 : -1}
                aria-hidden={!searchExpanded}
                className={cn(
                  'absolute inset-0 w-full bg-transparent pl-10 pr-11 text-base text-foreground outline-none placeholder:text-muted/60',
                  searchExpanded ? 'transition-opacity duration-150' : 'opacity-0',
                )}
              />
            </div>

            <button
              onClick={closeSearch}
              tabIndex={searchExpanded ? 0 : -1}
              className={cn(
                'absolute right-0 top-0 flex h-11 w-11 items-center justify-center text-muted',
                searchExpanded ? 'transition-opacity duration-150 delay-100' : 'opacity-0 pointer-events-none',
              )}
              aria-label={t('Close search')}
              aria-hidden={!searchExpanded}
              type="button"
            >
              <X size={16} />
            </button>

            {!searchExpanded && (
              <button onClick={openSearch} className="absolute right-0 top-0 h-11 w-11 rounded-full" aria-label={t('Search')} type="button" />
            )}
          </div>

          {/* Outside of the clipped area, so the list can open downwards */}
          <div
            inert={searchExpanded}
            className={cn('relative -ml-2 flex min-w-0 transition-opacity duration-150', searchExpanded && 'pointer-events-none opacity-0')}
          >
            <ViewSelect className="max-w-full" />
          </div>
        </div>

        {/* Sync status indicator */}
        {isConnected && (
          <button
            onClick={handleSyncClick}
            disabled={syncPaused && syncStatus !== 'syncing'}
            className={`relative ${iconBtnClass} text-muted cursor-pointer disabled:cursor-default disabled:opacity-60`}
            aria-label={syncPaused ? t('Sync paused') : t('Sync now')}
            title={getSyncTitle()}
          >
            {syncPaused && syncStatus !== 'syncing' ? (
              <PauseCircle size={20} className="text-amber-400" />
            ) : syncStatus === 'syncing' ? (
              <Loader2 size={20} className="animate-spin text-accent" />
            ) : syncStatus === 'success' ? (
              <CheckCircle size={20} className="text-emerald-400" />
            ) : syncStatus === 'cancelled' ? (
              <XCircle size={20} className="text-amber-400" />
            ) : syncStatus === 'error' ? (
              <CloudOff size={20} className="text-red-400" />
            ) : (
              <Cloud size={20} className="text-muted" />
            )}
          </button>
        )}

        {/* Settings */}
        <button
          onClick={handleSettingsClick}
          className={`${iconBtnClass} text-muted hover:text-foreground`}
          aria-label={t('Settings')}
        >
          <SettingsIcon size={20} />
        </button>
      </header>

      {/* Desktop-only settings modal */}
      <SettingsModal open={desktopSettingsOpen} onOpenChange={setDesktopSettingsOpen} />
    </>
  );
}
