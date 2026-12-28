import { Capacitor } from '@capacitor/core';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { v4 as uuidv4 } from 'uuid';
import { useStore } from '@/store/useStore';
import { dateStamp } from './saveFile';
import { DURABLE, getDb, type Backup, type BackupData } from './storage/db';

/**
 * Automatic backups: one snapshot per day inside the app, and on Android also
 * as a file in Documents/Notizz, which survives uninstalling the app.
 */

const KEEP_DAILY = 7;
const KEEP_BEFORE_RESTORE = 3;
const FILE_DIR = 'Notizz';

export function currentBackupData(): BackupData {
  const { notes, trash, folders, folderOrder, pinnedFolders } = useStore.getState();
  return {
    app: 'notizz',
    formatVersion: 1,
    createdAt: Date.now(),
    notes,
    trash,
    folders,
    folderOrder,
    pinnedFolders,
  };
}

export async function listBackups(): Promise<Backup[]> {
  const db = await getDb();
  const all = await db.getAll('backups');
  return all.sort((a, b) => b.createdAt - a.createdAt);
}

async function storeBackup(reason: Backup['reason']): Promise<BackupData> {
  const data = currentBackupData();
  const db = await getDb();
  const tx = db.transaction('backups', 'readwrite', DURABLE);
  await tx.store.put({ id: uuidv4(), createdAt: data.createdAt, reason, data });

  const sameKind = (await tx.store.getAll())
    .filter((b) => b.reason === reason)
    .sort((a, b) => b.createdAt - a.createdAt);
  const keep = reason === 'daily' ? KEEP_DAILY : KEEP_BEFORE_RESTORE;
  await Promise.all(sameKind.slice(keep).map((b) => tx.store.delete(b.id)));
  await tx.done;
  return data;
}

/** Take today's backup unless there is one already. An empty app is never backed up. */
export async function runDailyBackup(): Promise<void> {
  if (useStore.getState().notes.length === 0) return;
  const today = dateStamp();
  const existing = await listBackups();
  if (existing.some((b) => b.reason === 'daily' && dateStamp(b.createdAt) === today)) return;

  const data = await storeBackup('daily');
  if (Capacitor.isNativePlatform()) await writeBackupFile(data);
}

async function writeBackupFile(data: BackupData): Promise<void> {
  try {
    // Only Android 10 and older ask for this
    const permission = await Filesystem.checkPermissions();
    if (permission.publicStorage !== 'granted') await Filesystem.requestPermissions();

    await Filesystem.writeFile({
      path: `${FILE_DIR}/notizz-backup-${dateStamp(data.createdAt)}.json`,
      data: JSON.stringify(data),
      directory: Directory.Documents,
      encoding: Encoding.UTF8,
      recursive: true,
    });

    const { files } = await Filesystem.readdir({ path: FILE_DIR, directory: Directory.Documents });
    const old = files
      .map((f) => f.name)
      .filter((name) => /^notizz-backup-\d{4}-\d{2}-\d{2}\.json$/.test(name))
      .sort()
      .reverse()
      .slice(KEEP_DAILY);
    for (const name of old) {
      await Filesystem.deleteFile({ path: `${FILE_DIR}/${name}`, directory: Directory.Documents });
    }
  } catch (error) {
    // The backup inside the app exists regardless
    console.error('Backup-Datei konnte nicht geschrieben werden:', error);
  }
}

/** Go back to a backup. The current state is backed up first, so this can be undone. */
export async function restoreFromBackup(backup: Backup): Promise<void> {
  await storeBackup('before-restore');
  useStore.getState().restoreBackup(backup.data);
}
