'use client';

import { useMemo } from 'react';
import {
  ArrowUpDown, Calendar, CaseSensitive, Hand, Hash, Inbox, Languages, ListChecks, Moon, Sun, Wrench, X,
} from 'lucide-react';
import InlineSelect from '@/components/ui/InlineSelect';
import { useT } from '@/lib/i18n';
import { useStore, type Language, type SortDirection, type SortField, type SwipeMode } from '@/store/useStore';
import AdvancedTools from './AdvancedTools';
import BackupSettings from './BackupSettings';
import DuplicateFinder from './DuplicateFinder';
import NextcloudSettings from './NextcloudSettings';
import { SettingsGroup, SettingsRow, Toggle } from './ui';

function AppearanceSettings() {
  const t = useT();
  const theme = useStore((s) => s.theme);
  const setTheme = useStore((s) => s.setTheme);
  const language = useStore((s) => s.language);
  const setLanguage = useStore((s) => s.setLanguage);
  const useAbbreviations = useStore((s) => s.useAbbreviations);
  const setUseAbbreviations = useStore((s) => s.setUseAbbreviations);

  return (
    <SettingsGroup title={t('Appearance')}>
      <SettingsRow icon={Languages} label={t('Language')}>
        <InlineSelect
          value={language}
          onChange={(v) => setLanguage(v as Language)}
          options={[
            { value: 'en', label: 'English' },
            { value: 'de', label: 'Deutsch' },
          ]}
        />
      </SettingsRow>
      <SettingsRow icon={theme === 'dark' ? Moon : Sun} label={t('Dark mode')}>
        <Toggle label={t('Dark mode')} checked={theme === 'dark'} onChange={(on) => setTheme(on ? 'dark' : 'light')} />
      </SettingsRow>
      <SettingsRow icon={CaseSensitive} label={t('Abbreviations')} hint={t('Long names as initials instead of “…”')}>
        <Toggle label={t('Abbreviations')} checked={useAbbreviations} onChange={setUseAbbreviations} />
      </SettingsRow>
    </SettingsGroup>
  );
}

function NoteSettings() {
  const t = useT();
  const folders = useStore((s) => s.folders);
  const defaultFolder = useStore((s) => s.defaultFolder);
  const setDefaultFolder = useStore((s) => s.setDefaultFolder);
  const sortField = useStore((s) => s.sortField);
  const setSortField = useStore((s) => s.setSortField);
  const sortDirection = useStore((s) => s.sortDirection);
  const setSortDirection = useStore((s) => s.setSortDirection);
  const checkboxSortMode = useStore((s) => s.checkboxSortMode);
  const setCheckboxSortMode = useStore((s) => s.setCheckboxSortMode);
  const swipeMode = useStore((s) => s.swipeMode);
  const setSwipeMode = useStore((s) => s.setSwipeMode);
  const enableHashtags = useStore((s) => s.enableHashtags);
  const toggleHashtags = useStore((s) => s.toggleHashtags);

  const viewOptions = useMemo(() => [
    { value: 'all', label: t('All notes') },
    { value: 'archive', label: t('Archive') },
    ...folders.map((f) => ({ value: f, label: f })),
  ], [folders, t]);

  return (
    <SettingsGroup title={t('Notes')}>
      <SettingsRow icon={Inbox} label={t('Start view')}>
        <InlineSelect value={defaultFolder} onChange={setDefaultFolder} options={viewOptions} className="max-w-[45%]" />
      </SettingsRow>
      <SettingsRow icon={Calendar} label={t('Sort by')}>
        <InlineSelect
          value={sortField}
          onChange={(v) => setSortField(v as SortField)}
          options={[
            { value: 'updatedAt', label: t('Last change') },
            { value: 'createdAt', label: t('Date created') },
          ]}
        />
      </SettingsRow>
      <SettingsRow icon={ArrowUpDown} label={t('Order')}>
        <InlineSelect
          value={sortDirection}
          onChange={(v) => setSortDirection(v as SortDirection)}
          options={[
            { value: 'desc', label: t('Newest first') },
            { value: 'asc', label: t('Oldest first') },
          ]}
        />
      </SettingsRow>
      <SettingsRow icon={ListChecks} label={t('Checked items last')} hint={t('Move checked items to the end of the list')}>
        <Toggle
          label={t('Checked items last')}
          checked={checkboxSortMode === 'move'}
          onChange={(on) => setCheckboxSortMode(on ? 'move' : 'stay')}
        />
      </SettingsRow>
      <SettingsRow icon={Hand} label={t('Swipe to archive')} hint={t('Swipe cards sideways on the phone')}>
        <InlineSelect
          value={swipeMode}
          onChange={(v) => setSwipeMode(v as SwipeMode)}
          options={[
            { value: 'both', label: t('Both directions') },
            { value: 'left-only', label: t('Left only') },
            { value: 'none', label: t('Off') },
          ]}
        />
      </SettingsRow>
      <SettingsRow icon={Hash} label={t('Hashtags')} hint={t('Show words like #work as tags in the menu')}>
        <Toggle label={t('Hashtags')} checked={enableHashtags} onChange={toggleHashtags} />
      </SettingsRow>
    </SettingsGroup>
  );
}

interface SettingsContentProps {
  onClose: () => void;
  /** The phone panel has its own header */
  panelMode?: boolean;
}

export default function SettingsContent({ onClose, panelMode = false }: SettingsContentProps) {
  const t = useT();
  const showNextcloudSync = useStore((s) => s.showNextcloudSync);
  const advancedToolsEnabled = useStore((s) => s.advancedToolsEnabled);
  const setAdvancedToolsEnabled = useStore((s) => s.setAdvancedToolsEnabled);

  return (
    <div className="space-y-6">
      {!panelMode && (
        <div className="flex items-center justify-between">
          <span className="text-lg font-semibold">{t('Settings')}</span>
          <button
            onClick={onClose}
            className="rounded-xl p-1.5 text-muted hover:bg-surface-hover hover:text-foreground transition-all duration-100 active:scale-95"
            aria-label={t('Close settings')}
          >
            <X size={18} />
          </button>
        </div>
      )}

      <AppearanceSettings />
      <NoteSettings />
      <BackupSettings />
      {showNextcloudSync && <NextcloudSettings />}

      <SettingsGroup title={t('Advanced')}>
        <DuplicateFinder />
        <SettingsRow icon={Wrench} label={t('More tools')} hint={t('Statistics, Nextcloud and delete everything')}>
          <Toggle label={t('More tools')} checked={advancedToolsEnabled} onChange={setAdvancedToolsEnabled} />
        </SettingsRow>
        {advancedToolsEnabled && <div className="p-4"><AdvancedTools /></div>}
      </SettingsGroup>

      <p className="text-center text-xs text-muted">Notizz {process.env.NEXT_PUBLIC_APP_VERSION}</p>
    </div>
  );
}
