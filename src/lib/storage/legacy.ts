/**
 * Up to store version 16 the whole app lived in one localStorage entry.
 * It is read once to move into IndexedDB, then kept for a while as a fallback.
 */
export const LEGACY_KEY = 'notizz-storage';

export interface LegacyBlob {
  state: Record<string, unknown>;
  version: number;
  /** The entry was damaged and only complete notes could be recovered */
  salvaged: boolean;
}

export function parseLegacyBlob(raw: string): LegacyBlob {
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed.state === 'object' && parsed.state !== null) {
      return { state: parsed.state, version: Number(parsed.version) || 0, salvaged: false };
    }
  } catch {
    // damaged, fall through
  }
  const notes = salvageNotes(raw);
  if (notes.length === 0) throw new Error('Gespeicherte Daten sind beschädigt.');
  const folders = [...new Set(notes.map((n) => n.folder).filter((f) => typeof f === 'string' && f))];
  const version = Number(/"version":(\d+)\}?$/.exec(raw)?.[1]) || 12;
  return { state: { notes, folders, folderOrder: folders }, version, salvaged: true };
}

/** Pull every complete note object out of a truncated or damaged JSON string. */
export function salvageNotes(raw: string): Record<string, unknown>[] {
  const marker = /"notes"\s*:\s*\[/.exec(raw);
  if (!marker) return [];

  const notes: Record<string, unknown>[] = [];
  let depth = 0;
  let start = -1;
  let inString = false;

  for (let i = marker.index + marker[0].length; i < raw.length; i++) {
    const c = raw[i];
    if (inString) {
      if (c === '\\') i++;
      else if (c === '"') inString = false;
    } else if (c === '"') {
      inString = true;
    } else if (c === '{') {
      if (depth++ === 0) start = i;
    } else if (c === '}') {
      if (--depth === 0) {
        try {
          const note = JSON.parse(raw.slice(start, i + 1));
          if (typeof note.id === 'string') notes.push(note);
        } catch {
          // this one is broken, keep looking
        }
      }
    } else if (c === ']' && depth === 0) {
      break;
    }
  }
  return notes;
}
