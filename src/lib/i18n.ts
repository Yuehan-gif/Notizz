import { useStore, type Language } from '@/store/useStore';

/** The English text is the key, so every text needs a German counterpart here. */
const de = {
  // Navigation
  'All notes': 'Alle Notizen',
  'Archive': 'Archiv',
  'Trash': 'Papierkorb',
  'Open menu': 'Menü öffnen',
  'Close menu': 'Menü schließen',
  'Search notes': 'Notizen durchsuchen',
  'Search': 'Suchen',
  'Close search': 'Suche schließen',
  'Choose what to show': 'Ansicht wählen',
  'Settings': 'Einstellungen',
  'App settings': 'Einstellungen der App',
  'Close settings': 'Einstellungen schließen',
  'Press back again to exit': 'Zum Beenden noch einmal zurück drücken',
  'New note': 'Neue Notiz',

  // General
  'Cancel': 'Abbrechen',
  'Close': 'Schließen',
  'Delete': 'Löschen',
  'Undo': 'Rückgängig',
  'Redo': 'Wiederholen',
  'Save': 'Speichern',
  'Back': 'Zurück',
  'Pin': 'Anpinnen',
  'Unpin': 'Lösen',
  'Restore': 'Wiederherstellen',
  'Rename': 'Umbenennen',
  'Create': 'Anlegen',
  'Empty': 'Leeren',
  'Title': 'Titel',
  'Untitled': 'Ohne Titel',
  'No content': 'Kein Inhalt',
  '1 note': '1 Notiz',
  '{n} notes': '{n} Notizen',

  // Folders and tags
  'Folders': 'Ordner',
  'Folder options': 'Ordner-Optionen',
  'Options': 'Optionen',
  'Pin to top': 'Oben anpinnen',
  'Move up': 'Nach oben',
  'Move down': 'Nach unten',
  'Folder “{name}” deleted. Its notes are kept.': 'Ordner „{name}“ gelöscht. Die Notizen bleiben erhalten.',
  'Create folder': 'Ordner anlegen',
  'New folder': 'Neuer Ordner',
  'Create a folder for your notes': 'Einen Ordner für deine Notizen anlegen',
  'Name (up to 25 characters)': 'Name (höchstens 25 Zeichen)',
  'No folders yet': 'Noch keine Ordner',
  'Rename folder': 'Ordner umbenennen',
  'Rename the selected folder': 'Den gewählten Ordner umbenennen',
  'New name (up to 25 characters)': 'Neuer Name (höchstens 25 Zeichen)',
  'No folder': 'Kein Ordner',
  'Mixed': 'Gemischt',
  'Choose folder': 'Ordner wählen',
  'Several folders': 'Mehrere Ordner',
  'Folder name': 'Ordnername',
  'Tags': 'Tags',
  'No tags found': 'Keine Tags gefunden',

  // Colours
  'Choose color': 'Farbe wählen',
  'Color': 'Farbe',
  'Default': 'Standard',
  'Coral': 'Koralle',
  'Peach': 'Pfirsich',
  'Sand': 'Sand',
  'Mint': 'Minze',
  'Sage': 'Salbei',
  'Fog': 'Nebel',
  'Storm': 'Sturm',

  // Notes
  'No matching notes found.': 'Keine passenden Notizen gefunden.',
  'The archive is empty.': 'Das Archiv ist leer.',
  'No notes yet. Create one!': 'Noch keine Notizen. Leg eine an!',
  'Others': 'Weitere',
  'Empty note': 'Leere Notiz',
  'Clear selection': 'Auswahl aufheben',
  'Move to archive': 'Archivieren',
  'Move out of archive': 'Aus dem Archiv holen',
  '{notes} archived': '{notes} archiviert',
  '{notes} restored': '{notes} wiederhergestellt',
  '{notes} moved to trash': '{notes} in den Papierkorb gelegt',
  'The trash is empty.': 'Der Papierkorb ist leer.',
  'Notes are deleted for good after {days} days.': 'Notizen werden nach {days} Tagen endgültig gelöscht.',
  '1 day left': 'Noch 1 Tag',
  '{n} days left': 'Noch {n} Tage',
  'Delete for good': 'Endgültig löschen',
  'Delete {notes} for good?': '{notes} endgültig löschen?',
  'This cannot be undone.': 'Das kann nicht rückgängig gemacht werden.',

  // Editor
  'Edit note': 'Notiz bearbeiten',
  'Edit the title and content of the note': 'Titel und Inhalt der Notiz bearbeiten',
  'Start writing …': 'Schreib los …',
  'Bold': 'Fett',
  'Italic': 'Kursiv',
  'Underline': 'Unterstrichen',
  'Checklist': 'Checkliste',
  'Bullet list': 'Aufzählung',
  'Numbered list': 'Nummerierte Liste',
  'Hide checked items': 'Erledigte ausblenden',
  'Show checked items': 'Erledigte einblenden',
  'Uncheck all': 'Alle Häkchen entfernen',
  'Drag to reorder': 'Zum Verschieben ziehen',
  'Item deleted': 'Eintrag gelöscht',
  'Not saved': 'Nicht gespeichert',
  'Not saved yet …': 'Noch nicht gespeichert …',
  'Your latest changes are not saved yet. The storage may be full. Free up some space and keep Notizz open, it will keep trying.':
    'Deine letzten Änderungen sind noch nicht gespeichert. Vielleicht ist der Speicher voll. Gib Platz frei und lass Notizz offen, es wird weiter versucht.',

  // Reminders
  'Reminder': 'Erinnerung',
  'Reminders': 'Erinnerungen',
  'Reminders for your notes': 'Erinnerungen an deine Notizen',
  'Reminder on {date}': 'Erinnerung am {date}',
  'Active:': 'Aktiv:',
  'Remove reminder': 'Erinnerung entfernen',
  'Date and time': 'Datum und Uhrzeit',
  'This time is in the past': 'Der Zeitpunkt liegt in der Vergangenheit',

  // Loading problems
  'Your notes could not be loaded': 'Deine Notizen konnten nicht geladen werden',
  'Nothing was deleted or overwritten. Please try again. If it still does not work, save the stored data as a file.':
    'Es wurde nichts gelöscht oder überschrieben. Versuch es noch einmal. Klappt es weiterhin nicht, sichere die gespeicherten Daten als Datei.',
  'Try again': 'Erneut versuchen',
  'Save data': 'Daten sichern',

  // Settings
  'Appearance': 'Aussehen',
  'Language': 'Sprache',
  'Dark mode': 'Dunkles Design',
  'Abbreviations': 'Abkürzungen',
  'Long names as initials instead of “…”': 'Lange Namen als Anfangsbuchstaben statt mit „…“',
  'Notes': 'Notizen',
  'Start view': 'Startansicht',
  'Sort by': 'Sortieren nach',
  'Last change': 'Änderung',
  'Date created': 'Erstellung',
  'Order': 'Reihenfolge',
  'Newest first': 'Neueste zuerst',
  'Oldest first': 'Älteste zuerst',
  'Checked items last': 'Erledigte nach unten',
  'Move checked items to the end of the list': 'Abgehakte Punkte ans Ende der Liste schieben',
  'Swipe to archive': 'Wischen archiviert',
  'Swipe cards sideways on the phone': 'Karten auf dem Handy zur Seite wischen',
  'Both directions': 'Beide Seiten',
  'Left only': 'Nur links',
  'Off': 'Aus',
  'Hashtags': 'Hashtags',
  'Show words like #work as tags in the menu': 'Wörter wie #arbeit als Tags im Menü zeigen',
  'Advanced': 'Erweitert',
  'More tools': 'Weitere Werkzeuge',
  'Statistics, Nextcloud and delete everything': 'Statistik, Nextcloud und alles löschen',

  // Backups, export, import
  'Backup': 'Backup',
  'Backups could not be read.': 'Backups konnten nicht gelesen werden.',
  'Restored the backup from {date}.': 'Stand vom {date} wiederhergestellt.',
  'Restoring failed. Nothing was changed.': 'Wiederherstellen fehlgeschlagen. Es wurde nichts geändert.',
  'Automatic backups': 'Automatische Backups',
  'Once a day, also as a file in Documents/Notizz. The last 7 are kept.':
    'Einmal am Tag, auch als Datei unter Dokumente/Notizz. Die letzten 7 bleiben erhalten.',
  'Once a day in this browser, the last 7 are kept. Only an export helps if the browser data is deleted.':
    'Einmal am Tag in diesem Browser, die letzten 7 bleiben erhalten. Gegen gelöschte Browserdaten hilft nur ein Export.',
  'No backup yet.': 'Noch kein Backup vorhanden.',
  'before restoring': 'vor Wiederherstellung',
  'Bring back': 'Zurückholen',
  'Bring back the backup from {date}?': 'Stand vom {date} zurückholen?',
  'All notes and folders are replaced by this backup. Your current notes are backed up first and then appear in the list.':
    'Alle Notizen und Ordner werden durch diesen Stand ersetzt. Dein jetziger Stand wird vorher gesichert und steht danach in der Liste.',
  'Export failed.': 'Export fehlgeschlagen.',
  'Export': 'Exportieren',
  'JSON is a complete backup, Markdown a readable copy.': 'JSON ist ein vollständiges Backup, Markdown eine lesbare Kopie.',
  'No notes were found in the files.': 'In den Dateien wurden keine Notizen gefunden.',
  '{notes} imported.': '{notes} importiert.',
  '{n} already there.': '{n} schon vorhanden.',
  'Import failed. Please check the files.': 'Import fehlgeschlagen. Bitte prüf die Dateien.',
  'Import': 'Importieren',
  'Backups from Notizz or files from Google Keep (Takeout). Existing notes are not overwritten.':
    'Backups aus Notizz oder Dateien aus Google Notizen (Takeout). Vorhandene Notizen werden nicht überschrieben.',
  'Choose files': 'Dateien wählen',
  'Folder': 'Ordner',
  '(none)': '(keiner)',
  'yes': 'ja',
  'no': 'nein',
  'Created': 'Erstellt',
  'Changed': 'Geändert',
  '(empty)': '(leer)',

  // Duplicates
  'Duplicate notes': 'Doppelte Notizen',
  'Finds notes that are exactly the same, for example after an import.': 'Findet vollständig gleiche Notizen, etwa nach einem Import.',
  '1 copy found. One of each note is kept.': '1 Kopie gefunden. Von jeder Notiz bleibt eine erhalten.',
  '{n} copies found. One of each note is kept.': '{n} Kopien gefunden. Von jeder Notiz bleibt eine erhalten.',
  'Move to trash': 'In den Papierkorb',
  'No duplicate notes found.': 'Keine doppelten Notizen gefunden.',

  // Statistics and danger zone
  'Statistics': 'Statistik',
  'Archived': 'Archiviert',
  'Pinned': 'Angepinnt',
  'With checklist': 'Mit Checkliste',
  'Synced': 'Abgeglichen',
  'Danger zone': 'Vorsicht',
  'All notes, folders, the trash and the backups in the app': 'Alle Notizen, Ordner, der Papierkorb und die Backups in der App',
  'will be deleted for good. Files in Documents/Notizz are kept.':
    'werden endgültig gelöscht. Dateien unter Dokumente/Notizz bleiben erhalten.',
  'To confirm, type': 'Gib zur Bestätigung ein:',
  'DELETE': 'LÖSCHEN',
  'Delete everything': 'Alles löschen',
  'Move {notes} from the archive to the trash?': '{notes} aus dem Archiv in den Papierkorb legen?',
  'Empty archive ({n})': 'Archiv leeren ({n})',

  // Nextcloud
  'Sync paused': 'Sync pausiert',
  'Syncing: {phase} {current}/{total}': 'Sync läuft: {phase} {current}/{total}',
  'Syncing. Tap to cancel.': 'Sync läuft. Antippen zum Abbrechen.',
  'The last sync failed. Tap to try again.': 'Letzter Sync fehlgeschlagen. Antippen zum Wiederholen.',
  'Sync finished': 'Sync fertig',
  'Sync cancelled': 'Sync abgebrochen',
  'Connected. Tap to sync.': 'Verbunden. Antippen zum Synchronisieren.',
  'Sync now': 'Jetzt synchronisieren',
  'Sync control': 'Sync steuern',
  'Pause sync': 'Sync pausieren',
  'Nothing is being synced.': 'Es wird nichts abgeglichen.',
  'Cancel running sync': 'Laufenden Sync abbrechen',
  'Interrupted sync: {n} entries left': 'Unterbrochener Sync: {n} Einträge offen',
  'Discard': 'Verwerfen',
  'Continue': 'Fortsetzen',
  'Successful': 'Erfolgreich',
  'Error': 'Fehler',
  'Cancelled': 'Abgebrochen',
  'Sync history': 'Sync-Verlauf',
  'No history yet.': 'Noch kein Verlauf.',
  'Last sync:': 'Letzter Sync:',
  'never': 'noch nie',
  'Notes to be deleted with the next sync: {n}': 'Notizen, die beim nächsten Sync gelöscht werden: {n}',
  'All notes are disconnected from Nextcloud and matched again with the next sync. Continue?':
    'Alle Notizen werden von Nextcloud getrennt und beim nächsten Sync neu zugeordnet. Fortfahren?',
  'Reset': 'Zurücksetzen',
  'Reset sync matching': 'Sync-Zuordnung zurücksetzen',
  'Discard pending deletions ({n})': 'Offene Löschungen verwerfen ({n})',
  'Show Nextcloud sync': 'Nextcloud-Sync anzeigen',
  'Only works in the web version with your own server': 'Funktioniert nur in der Web-Version mit eigenem Server',
  'Connect to your Nextcloud server to sync notes. Use an app password for this.':
    'Verbinde dich mit deinem Nextcloud-Server, um Notizen abzugleichen. Nutze dafür ein App-Passwort.',
  'Username': 'Benutzername',
  'App password': 'App-Passwort',
  'Testing …': 'Teste …',
  'Test': 'Testen',
  'Connect': 'Verbinden',
  'Connected': 'Verbunden',
  'User:': 'Benutzer:',
  'Automatic': 'Automatisch',
  'Only manually': 'Nur manuell',
  'On changes': 'Bei Änderungen',
  'Every 10 min': 'Alle 10 Min.',
  'Hourly': 'Stündlich',
  'Running …': 'Läuft …',
  '{pushed} sent, {pulled} received': '{pushed} gesendet, {pulled} geholt',
  '{n} errors': '{n} Fehler',
  'Sync failed': 'Abgleich fehlgeschlagen',
  'Unknown error': 'Unbekannter Fehler',
  'Disconnect': 'Trennen',

  // Sync conflicts
  'Sync conflict': 'Sync-Konflikt',
  'Sync conflicts found': 'Sync-Konflikte gefunden',
  '1 note was changed in two places.': '1 Notiz wurde an zwei Orten geändert.',
  '{n} notes were changed in two places.': '{n} Notizen wurden an zwei Orten geändert.',
  'Resolve now': 'Jetzt lösen',
  'Resolve sync conflict': 'Sync-Konflikt lösen',
  'Merge the changes from this device and the cloud.': 'Änderungen auf dem Gerät und in der Cloud zusammenführen.',
  'The note was changed on this device and in Nextcloud.': 'Die Notiz wurde auf diesem Gerät und in Nextcloud geändert.',
  'On this device': 'Auf diesem Gerät',
  'In Nextcloud': 'In Nextcloud',
  'Color:': 'Farbe:',
  'Keep this version': 'Diese Version behalten',
  'Keep the Nextcloud version': 'Nextcloud-Version behalten',
  'Edit merged note': 'Zusammengeführte Notiz bearbeiten',
  'Folder, color and pin of the finished note': 'Ordner, Farbe und Pin der fertigen Notiz',
  'Resolve later': 'Später lösen',
  'Use merged note': 'Zusammengeführte Notiz übernehmen',
} as const;

export type TextKey = keyof typeof de;
type Params = Record<string, string | number>;
export type Translate = (key: TextKey, params?: Params) => string;

const fill = (text: string, params: Params = {}) =>
  text.replace(/\{(\w+)\}/g, (match, name: string) => String(params[name] ?? match));

const translators: Record<Language, Translate> = {
  en: (key, params) => fill(key, params),
  de: (key, params) => fill(de[key], params),
};

/** For code outside of components */
export const t: Translate = (key, params) => translators[useStore.getState().language](key, params);

/** In components, so that they follow a change of the language */
export const useT = (): Translate => translators[useStore((s) => s.language)];

export function formatDateTime(
  timestamp: number,
  options: Intl.DateTimeFormatOptions = { dateStyle: 'short', timeStyle: 'short' },
): string {
  const locale = useStore.getState().language === 'de' ? 'de-DE' : 'en-GB';
  return new Date(timestamp).toLocaleString(locale, options);
}
