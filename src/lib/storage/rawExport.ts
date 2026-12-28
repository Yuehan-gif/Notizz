import { dateStamp, saveFile } from '@/lib/saveFile';
import { getDb } from './db';

/** Everything that is stored, as it is. For the case that the app cannot read it. */
export async function exportRawData(): Promise<void> {
  const dump: Record<string, unknown> = { localStorage: { ...localStorage } };
  try {
    const db = await getDb();
    const [notes, backups] = await Promise.all([db.getAll('notes'), db.getAll('backups')]);
    Object.assign(dump, { notes, backups });
  } catch (error) {
    dump.databaseError = String(error);
  }
  await saveFile(`notizz-rohdaten-${dateStamp()}.json`, JSON.stringify(dump), 'application/json');
}
