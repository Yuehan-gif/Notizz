'use client';

import { useState, useRef, useEffect, useCallback } from 'react';
import { PanelLeft, Search, X, Settings as SettingsIcon, Cloud, CloudOff, CheckCircle, Loader2, PauseCircle, XCircle } from 'lucide-react';
import { useT } from '@/lib/i18n';
import { useStore } from '@/store/useStore';
import { abbreviateText } from '@/lib/utils';
import { syncWithNextcloud, cancelSync } from '@/utils/nextcloudSync';
import SettingsModal from '../settings/SettingsModal';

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

  const handleSearchToggle = () => {
    if (searchExpanded) {
      // Collapse and clear
      setSearchExpanded(false);
      setSearchQuery('');
    } else {
      setSearchExpanded(true);
    }
  };

  // Focus input when expanded
  useEffect(() => {
    if (searchExpanded && searchInputRef.current) {
      searchInputRef.current.focus();
    }
  }, [searchExpanded]);

  // Close search on Escape
  const handleSearchKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      setSearchExpanded(false);
      setSearchQuery('');
    }
  }, [setSearchQuery]);

  const iconBtnClass = 'rounded-xl p-2 transition-all duration-150 hover:bg-[var(--srf-hover)] active:scale-95 shrink-0';

  return (
    <>
      <header className="flex top-bar shrink-0 items-center gap-2 px-4 relative overflow-hidden glass-heavy shadow-down-md" style={{ borderBottom: '1px solid var(--brd)' }}>
        {/* Hamburger (mobile) */}
        <button
          onClick={onMenuClick}
          className={`${iconBtnClass} md:hidden text-muted hover:text-foreground`}
          aria-label={t('Open menu')}
        >
          <PanelLeft size={20} />
        </button>

        {/* View Title — visible when search is collapsed (mobile) / always visible on desktop */}
        <h1
          className={`text-base font-semibold truncate transition-all duration-300 ease-in-out md:opacity-100 md:w-auto md:mr-auto ${
            searchExpanded
              ? 'opacity-0 w-0 mr-0 overflow-hidden'
              : 'opacity-100 flex-1'
          }`}
        >
          {viewTitle}
        </h1>

        {/* Desktop: always-visible search field */}
        <div className="relative hidden md:block flex-1 max-w-md">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
          <input
            id="global-search-desktop"
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t('Search notes')}
            className="w-full rounded-xl pl-9 pr-3 py-1.5 text-sm outline-none placeholder:text-muted/50 transition-colors"
            style={{
              background: 'var(--glass-bg)',
              border: '1px solid var(--brd)',
              boxShadow: 'inset 0 1px 3px rgba(0,0,0,0.15)',
            }}
          />
        </div>

        {/* Mobile: expanding search field with X inside */}
        <div
          className={`md:hidden flex items-center transition-all duration-300 ease-in-out overflow-hidden ${
            searchExpanded
              ? 'flex-1'
              : 'w-0 flex-none'
          }`}
        >
          <div className="relative w-full min-w-0">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
            <input
              ref={searchInputRef}
              id="global-search-mobile"
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={handleSearchKeyDown}
              placeholder={t('Search')}
              className="w-full rounded-xl pl-9 pr-9 py-1.5 text-sm outline-none placeholder:text-muted/50 transition-colors"
              style={{
                background: 'var(--glass-bg)',
                border: '1px solid var(--brd)',
                boxShadow: 'inset 0 1px 3px rgba(0,0,0,0.15)',
              }}
            />
            <button
              onClick={handleSearchToggle}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-0.5 text-muted hover:text-foreground"
              aria-label={t('Close search')}
              type="button"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Mobile search open button — only visible when collapsed */}
        {!searchExpanded && (
          <button
            onClick={handleSearchToggle}
            className={`${iconBtnClass} text-muted hover:text-foreground md:hidden`}
            aria-label={t('Search')}
          >
            <Search size={20} />
          </button>
        )}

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
