'use client';

import { useMemo } from 'react';
import {
  ArrowUpDown, Calendar, CaseSensitive, Hand, Hash, Inbox, ListChecks, Moon, Sun, Wrench, X,
} from 'lucide-react';
import InlineSelect from '@/components/ui/InlineSelect';
import { useStore, type SortDirection, type SortField, type SwipeMode } from '@/store/useStore';
import AdvancedTools from './AdvancedTools';
import BackupSettings from './BackupSettings';
import DuplicateFinder from './DuplicateFinder';
import NextcloudSettings from './NextcloudSettings';
import { SettingsGroup, SettingsRow, Toggle } from './ui';

function AppearanceSettings() {
  const theme = useStore((s) => s.theme);
  const setTheme = useStore((s) => s.setTheme);
  const useAbbreviations = useStore((s) => s.useAbbreviations);
  const setUseAbbreviations = useStore((s) => s.setUseAbbreviations);

  return (
    <SettingsGroup title="Aussehen">
      <SettingsRow icon={theme === 'dark' ? Moon : Sun} label="Dunkles Design">
        <Toggle label="Dunkles Design" checked={theme === 'dark'} onChange={(on) => setTheme(on ? 'dark' : 'light')} />
      </SettingsRow>
      <SettingsRow icon={CaseSensitive} label="Abkürzungen" hint="Lange Namen als Anfangsbuchstaben statt mit „…“">
        <Toggle label="Abkürzungen" checked={useAbbreviations} onChange={setUseAbbreviations} />
      </SettingsRow>
    </SettingsGroup>
  );
}

function NoteSettings() {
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
    { value: 'all', label: 'Alle Notizen' },
    { value: 'archive', label: 'Archiv' },
    ...folders.map((f) => ({ value: f, label: f })),
  ], [folders]);

  return (
    <SettingsGroup title="Notizen">
      <SettingsRow icon={Inbox} label="Startansicht">
        <InlineSelect value={defaultFolder} onChange={setDefaultFolder} options={viewOptions} className="max-w-[45%]" />
      </SettingsRow>
      <SettingsRow icon={Calendar} label="Sortieren nach">
        <InlineSelect
          value={sortField}
          onChange={(v) => setSortField(v as SortField)}
          options={[
            { value: 'updatedAt', label: 'Änderung' },
            { value: 'createdAt', label: 'Erstellung' },
          ]}
        />
      </SettingsRow>
      <SettingsRow icon={ArrowUpDown} label="Reihenfolge">
        <InlineSelect
          value={sortDirection}
          onChange={(v) => setSortDirection(v as SortDirection)}
          options={[
            { value: 'desc', label: 'Neueste zuerst' },
            { value: 'asc', label: 'Älteste zuerst' },
          ]}
        />
      </SettingsRow>
      <SettingsRow icon={ListChecks} label="Erledigte nach unten" hint="Abgehakte Punkte ans Ende der Liste schieben">
        <Toggle
          label="Erledigte nach unten"
          checked={checkboxSortMode === 'move'}
          onChange={(on) => setCheckboxSortMode(on ? 'move' : 'stay')}
        />
      </SettingsRow>
      <SettingsRow icon={Hand} label="Wischen archiviert" hint="Karten auf dem Handy zur Seite wischen">
        <InlineSelect
          value={swipeMode}
          onChange={(v) => setSwipeMode(v as SwipeMode)}
          options={[
            { value: 'both', label: 'Beide Seiten' },
            { value: 'left-only', label: 'Nur links' },
            { value: 'none', label: 'Aus' },
          ]}
        />
      </SettingsRow>
      <SettingsRow icon={Hash} label="Hashtags" hint="Wörter wie #arbeit als Tags im Menü zeigen">
        <Toggle label="Hashtags" checked={enableHashtags} onChange={toggleHashtags} />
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
  const showNextcloudSync = useStore((s) => s.showNextcloudSync);
  const advancedToolsEnabled = useStore((s) => s.advancedToolsEnabled);
  const setAdvancedToolsEnabled = useStore((s) => s.setAdvancedToolsEnabled);

  return (
    <div className="space-y-6">
      {!panelMode && (
        <div className="flex items-center justify-between">
          <span className="text-lg font-semibold">Einstellungen</span>
          <button
            onClick={onClose}
            className="rounded-xl p-1.5 text-muted hover:bg-surface-hover hover:text-foreground transition-all duration-100 active:scale-95"
            aria-label="Einstellungen schließen"
          >
            <X size={18} />
          </button>
        </div>
      )}

      <AppearanceSettings />
      <NoteSettings />
      <BackupSettings />
      {showNextcloudSync && <NextcloudSettings />}

      <SettingsGroup title="Erweitert">
        <DuplicateFinder />
        <SettingsRow icon={Wrench} label="Weitere Werkzeuge" hint="Statistik, Nextcloud und alles löschen">
          <Toggle label="Weitere Werkzeuge" checked={advancedToolsEnabled} onChange={setAdvancedToolsEnabled} />
        </SettingsRow>
        {advancedToolsEnabled && <div className="p-4"><AdvancedTools /></div>}
      </SettingsGroup>

      <p className="text-center text-xs text-muted">Notizz {process.env.NEXT_PUBLIC_APP_VERSION}</p>
    </div>
  );
}
