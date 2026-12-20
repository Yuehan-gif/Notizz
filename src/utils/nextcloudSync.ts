import TurndownService from 'turndown';
import { gfm } from 'turndown-plugin-gfm';
import Showdown from 'showdown';
import { useStore, Note, SyncLogEntry, SyncMapEntry } from '@/store/useStore';
import { scheduleNotification, cancelNotification } from './notificationScheduler';

/* ------------------------------------------------------------------ */
/* Nextcloud Note shape (from API v1)                                 */
/* ------------------------------------------------------------------ */

export interface NcNote {
  id: number;
  etag?: string;
  readonly?: boolean;
  content: string;
  title: string;
  category: string;
  favorite: boolean;
  modified: number; 
}

/** Lightweight version returned by ?exclude=content */
export interface NcNoteMeta {
  id: number;
  etag?: string;
  title: string;
  category: string;
  favorite: boolean;
  modified: number;
}

/* ------------------------------------------------------------------ */
/* HTML → Markdown (push direction)                                   */
/* ------------------------------------------------------------------ */

const turndown = new TurndownService({
  headingStyle: 'atx',
  bulletListMarker: '-',
  codeBlockStyle: 'fenced',
});
turndown.use(gfm);

/* Task-item rule */
turndown.addRule('tiptapTaskItem', {
  filter: (node) =>
    node.nodeName === 'LI' &&
    node.getAttribute('data-type') === 'taskItem',
  replacement: (content, node) => {
    const el = node as HTMLElement;
    const checked = el.getAttribute('data-checked') === 'true';
    const clean = content
      .replace(/^\s*\[[ x]\]\s*/i, '')
      .replace(/\n/g, '\n    ')
      .trim();
    return `- [${checked ? 'x' : ' '}] ${clean}\n`;
  },
});

/* Task-list rule */
turndown.addRule('tiptapTaskList', {
  filter: (node) =>
    node.nodeName === 'UL' &&
    node.getAttribute('data-type') === 'taskList',
  replacement: (content) => '\n' + content + '\n',
});

/* Ordered list item rule — preserve numbering */
turndown.addRule('orderedListItem', {
  filter: (node) =>
    node.nodeName === 'LI' &&
    node.parentElement?.nodeName === 'OL',
  replacement: (content, node) => {
    const parent = node.parentElement!;
    const items = Array.from(parent.children).filter((c) => c.nodeName === 'LI');
    const index = items.indexOf(node as Element) + 1;
    const clean = content
      .replace(/\n/g, '\n    ')
      .trim();
    return `${index}. ${clean}\n`;
  },
});

/* Ordered list wrapper rule */
turndown.addRule('orderedList', {
  filter: 'ol',
  replacement: (content) => '\n' + content + '\n',
});

export function htmlToMarkdown(html: string): string {
  if (!html || html === '<p></p>') return '';
  // Preserve empty paragraphs by replacing them with a marker before Turndown processing
  // Turndown would otherwise silently drop empty <p></p> and <p><br></p> tags
  let processed = html
    .replace(/<p><br\s*\/?><\/p>/gi, '<p><!-- empty-line --></p>')
    .replace(/<p>\s*<\/p>/gi, '<p><!-- empty-line --></p>');
  return turndown.turndown(processed).trim();
}

/* ------------------------------------------------------------------ */
/* Markdown → HTML (pull direction)                                   */
/* ------------------------------------------------------------------ */

const showdownConverter = new Showdown.Converter({
  tasklists: true,
  strikethrough: true,
  tables: true,
  ghCodeBlocks: true,
  simpleLineBreaks: false,
});
showdownConverter.setFlavor('github');

export function markdownToHtml(md: string): string {
  if (!md) return '';
  let html = showdownConverter.makeHtml(md);

  // Restore empty paragraphs from markers
  html = html.replace(/<p>\s*<!-- empty-line -->\s*<\/p>/gi, '<p></p>');
  // Also handle case where showdown wraps the comment differently
  html = html.replace(/<!-- empty-line -->/gi, '</p><p>');

  // Only invoke DOMParser when there's actual task-list content to transform
  if (typeof document !== 'undefined' && html.includes('type="checkbox"')) {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const lists = doc.querySelectorAll('ul');

    lists.forEach((ul) => {
      const firstLi = ul.querySelector('li');
      if (!firstLi) return;
      const checkbox = firstLi.querySelector('input[type="checkbox"]');
      if (!checkbox) return;

      ul.setAttribute('data-type', 'taskList');

      ul.querySelectorAll('li').forEach((li) => {
        const cb = li.querySelector('input[type="checkbox"]');
        if (!cb) return;

        const checked = cb.hasAttribute('checked');
        li.setAttribute('data-type', 'taskItem');
        li.setAttribute('data-checked', String(checked));

        cb.remove();
        const textContent = li.innerHTML.trim();
        li.innerHTML = `<label><input type="checkbox"${checked ? ' checked' : ''}></label><div><p>${textContent}</p></div>`;
      });
    });

    html = doc.body.innerHTML;
  }

  return html;
}

/* ------------------------------------------------------------------ */
/* Mapping helpers                                                    */
/* ------------------------------------------------------------------ */

const COMBINED_PREFIX_RE = /^_pos([a-z0-9_-]+)_ts(-?\d+)_/i;
const POS_PREFIX_RE = /^_pos([a-z0-9_-]+)_/i;
const TS_PREFIX_RE = /^_ts(-?\d+)_/i;

/** Strip HTML tags and normalize whitespace for content comparison */
function stripHtmlForComparison(html: string): string {
  return html
    .replace(/<[^>]*>/g, ' ')       // remove tags
    .replace(/&nbsp;/gi, ' ')       // decode common entities
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/^[\s\-*+]*\[[ xX]\]\s*/gm, ' ') // remove checklist markers like - [ ] or [x]
    .replace(/^[\s\-*+]+/gm, ' ')    // remove list bullet symbols
    .replace(/[\-*+]/g, ' ')        // strip remaining standalone bullets/dashes
    .replace(/\s+/g, ' ')           // collapse whitespace
    .trim()
    .toLowerCase();
}

/** Strip _pos..._ts..._ prefixes, _archived_ suffix, and (2) duplicate counters for title comparison */
export function normalizeTitle(title?: string): string {
  if (!title) return '';
  let t = title;
  let prev = '';
  while (t !== prev) {
    prev = t;
    t = t.replace(/^_pos[a-z0-9_-]+_ts-?\d+_/i, '');
    t = t.replace(/^_pos[a-z0-9_-]+_/i, '');
    t = t.replace(/^_ts-?\d+_/i, '');
    t = t.replace(/\s*_archived_\s*/gi, '');
    t = t.replace(/\s*\(\d+\)\s*$/gi, '');
    t = t.trim();
  }
  return t.toLowerCase();
}

/** Build a normalized dedup hash from title and content (folder-independent) */
function buildDedupHash(title: string, content: string): string {
  const cleanTitle = normalizeTitle(title);
  const cleanContent = stripHtmlForComparison(content || '').substring(0, 500);
  return `${cleanTitle}|||${cleanContent}`;
}

/** Compute similarity ratio between two strings (0..1). Uses character overlap. */
function contentSimilarity(a: string, b: string): number {
  if (!a && !b) return 1;
  if (!a || !b) return 0;
  const sa = stripHtmlForComparison(a).substring(0, 500);
  const sb = stripHtmlForComparison(b).substring(0, 500);
  if (sa === sb) return 1;
  // Simple Jaccard-like word overlap
  const wordsA = new Set(sa.split(/\s+/).filter(Boolean));
  const wordsB = new Set(sb.split(/\s+/).filter(Boolean));
  if (wordsA.size === 0 && wordsB.size === 0) return 1;
  if (wordsA.size === 0 || wordsB.size === 0) return 0;
  let intersection = 0;
  for (const w of wordsA) {
    if (wordsB.has(w)) intersection++;
  }
  const union = new Set([...wordsA, ...wordsB]).size;
  return union > 0 ? intersection / union : 0;
}

/** Strip _pos..._ts..._ prefixes, _archived_ suffix, and duplicate counters from a remote title */
function cleanRemoteTitle(rawTitle: string): string {
  if (!rawTitle) return '';
  let t = rawTitle;
  let prev = '';
  while (t !== prev) {
    prev = t;
    t = t.replace(/^_pos[a-z0-9_-]+_ts-?\d+_/i, '');
    t = t.replace(/^_pos[a-z0-9_-]+_/i, '');
    t = t.replace(/^_ts-?\d+_/i, '');
    t = t.replace(/\s*_archived_\s*/gi, '');
    t = t.replace(/\s*\(\d+\)\s*$/gi, '');
    t = t.trim();
  }
  return t;
}

function localNoteToNcPayload(note: Note): Partial<NcNote> {
  // Always embed position AND creation timestamp (handling negative order values cleanly)
  const orderVal = Math.floor(note.order || 0);
  const posStr = orderVal < 0
    ? `000000` // Clamp negative display order to 000000 for clean formatting
    : String(orderVal).padStart(6, '0');
  const tsStr = Math.floor(note.createdAt / 1000);
  const prefix = `_pos${posStr}_ts${tsStr}_`;

  let title = note.title || 'Untitled';
  
  if (note.isArchived) {
    title += ' _archived_';
  }

  let markdownContent = htmlToMarkdown(note.content);
  // Always write metadata comment to include color, archive status, and optionally reminder
  const metaString = JSON.stringify({
    color: note.color || 'default',
    reminder: note.reminder,
    reminderFired: note.reminderFired,
    isArchived: note.isArchived || false,
  });
  markdownContent += `\n\n<!-- notizz-metadata: ${metaString} -->`;

  // Ensure content is never completely empty — Nextcloud Notes API may reject empty content
  // with a 500 error (OCP\Files\NotPermittedException)
  if (!markdownContent.trim() || markdownContent.trim() === `<!-- notizz-metadata: ${metaString} -->`) {
    markdownContent = `\u200B\n\n<!-- notizz-metadata: ${metaString} -->`;
  }

  return {
    title: `${prefix}${title}`,
    content: markdownContent,
    category: note.folder || '',
    favorite: note.isPinned,
    modified: Math.floor(note.updatedAt / 1000),
  };
}

function ncNoteToLocalPatch(remote: NcNote): Partial<Note> & { extractedOrder?: number; extractedCreatedAt?: number } {
  let rawTitle = remote.title || '';
  let extractedOrder: number | undefined;
  let extractedCreatedAt: number | undefined;
  let manualOrder = false;
  let isArchived = false;

  // Try combined prefix first: _pos{N}_ts{N}_
  const combinedMatch = rawTitle.match(COMBINED_PREFIX_RE);
  if (combinedMatch) {
    extractedOrder = parseInt(combinedMatch[1].replace('-', ''), 10);
    extractedCreatedAt = parseInt(combinedMatch[2], 10) * 1000;
    manualOrder = true;
  } else {
    // Legacy: try _pos{N}_ only
    const posMatch = rawTitle.match(POS_PREFIX_RE);
    if (posMatch) {
      extractedOrder = parseInt(posMatch[1].replace('-', ''), 10);
      manualOrder = true;
    }

    // Legacy: try _ts{N}_ only
    const tsMatch = rawTitle.match(TS_PREFIX_RE);
    if (tsMatch) {
      extractedCreatedAt = parseInt(tsMatch[1], 10) * 1000;
      if (!posMatch) extractedOrder = parseInt(tsMatch[1], 10);
      manualOrder = !!posMatch;
    }
  }

  if (rawTitle.includes('_archived_')) {
    isArchived = true;
  }

  // Strip ALL prefixes, _archived_ tags, and (2) duplicate counters iteratively
  rawTitle = cleanRemoteTitle(rawTitle);

  if (/^Untitled(\s*\(\d+\))?$/i.test(rawTitle.trim())) {
    rawTitle = '';
  }

  // Extract reminder metadata from content before converting to HTML
  let reminder: number | null = null;
  let reminderFired = false;
  let color = 'default';

  const remoteContent = remote.content || '';
  const metaMatch = remoteContent.match(/<!-- notizz-metadata:\s*({.*?})\s*-->/);
  let cleanedContent = remoteContent;
  if (metaMatch) {
    try {
      const parsed = JSON.parse(metaMatch[1]);
      if (parsed) {
        if (typeof parsed.reminder === 'number') {
          reminder = parsed.reminder;
          reminderFired = !!parsed.reminderFired;
        }
        if (typeof parsed.color === 'string') {
          color = parsed.color;
        }
        // Read archive status from metadata (more reliable than title suffix)
        if (typeof parsed.isArchived === 'boolean') {
          isArchived = parsed.isArchived;
        }
      }
    } catch {
      // ignore parse errors
    }
    cleanedContent = remoteContent.replace(/<!-- notizz-metadata:\s*({.*?})\s*-->/g, '').trim();
  }

  // Strip zero-width spaces used to prevent empty content errors
  cleanedContent = cleanedContent.replace(/\u200B/g, '').trim();

  return {
    title: rawTitle,
    content: markdownToHtml(cleanedContent),
    folder: remote.category || '',
    isPinned: remote.favorite,
    isArchived,
    updatedAt: remote.modified * 1000,
    reminder,
    reminderFired,
    color,
    ...(extractedOrder !== undefined ? { order: extractedOrder, manualOrder } : {}),
    ...(extractedCreatedAt !== undefined ? { createdAt: extractedCreatedAt } : {}),
    extractedOrder,
    extractedCreatedAt,
  };
}

/* ------------------------------------------------------------------ */
/* API helper                                                         */
/* ------------------------------------------------------------------ */

async function ncFetch<T>(
  path: string,
  method: 'GET' | 'POST' | 'PUT' | 'DELETE',
  body?: unknown,
  timeoutMs = 60_000,
  externalSignal?: AbortSignal,
  _retryCount = 0,
): Promise<{ data: T; status: number }> {
  const state = useStore.getState();
  const { ncServerUrl, ncUsername, ncAppPassword } = state;

  if (!ncServerUrl || !ncUsername || !ncAppPassword) {
    throw new Error('Nextcloud credentials not configured');
  }

  const cleanServer = ncServerUrl.replace(/\/+$/, '');

  // Abort after timeout so a hanging server can't freeze sync
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  // If an external signal (from cancelSync) fires, also abort
  if (externalSignal) {
    if (externalSignal.aborted) {
      clearTimeout(timer);
      throw new DOMException('Sync cancelled', 'AbortError');
    }
    externalSignal.addEventListener('abort', () => controller.abort(), { once: true });
  }

  let res: Response;
  try {
    res = await fetch(`/api/nextcloud/${path}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        'x-nc-server': cleanServer,
        'x-nc-username': ncUsername,
        'x-nc-password': ncAppPassword,
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
  } catch (e: unknown) {
    clearTimeout(timer);
    if ((e as Error).name === 'AbortError') {
      throw new Error(`Request timed out after ${timeoutMs / 1000}s: ${path}`);
    }
    throw e;
  }
  clearTimeout(timer);

  // For DELETE, 204 and 404 are both "success" (note is gone)
  if (method === 'DELETE') {
    if (res.status === 204 || res.status === 404 || res.ok) {
      return { data: {} as T, status: res.status };
    }
  }

  // Handle 423 Locked — Nextcloud locks notes under concurrent load.
  // Retry up to 3 times with short fixed delay (500ms).
  if (res.status === 423 && _retryCount < 3) {
    await new Promise((r) => setTimeout(r, 500));
    return ncFetch<T>(path, method, body, timeoutMs, externalSignal, _retryCount + 1);
  }

  // Handle 5xx server errors — retry up to 2 times with 2s delay
  if (res.status >= 500 && _retryCount < 2) {
    await new Promise((r) => setTimeout(r, 2000));
    return ncFetch<T>(path, method, body, timeoutMs, externalSignal, _retryCount + 1);
  }

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Nextcloud API error ${res.status}: ${text}`);
  }

  // 204 No Content
  if (res.status === 204) {
    return { data: {} as T, status: res.status };
  }

  const data = await res.json();
  return { data: data as T, status: res.status };
}

/* ------------------------------------------------------------------ */
/* Connection Test                                                    */
/* ------------------------------------------------------------------ */

export interface ConnectionTestResult {
  ok: boolean;
  message: string;
}

export async function testConnection(
  serverUrl: string,
  username: string,
  appPassword: string,
): Promise<ConnectionTestResult> {
  const cleanServer = serverUrl.replace(/\/+$/, '');

  if (!cleanServer || !username || !appPassword) {
    return { ok: false, message: 'Please fill in all fields.' };
  }

  try {
    const res = await fetch('/api/nextcloud/notes?exclude=content', {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        'x-nc-server': cleanServer,
        'x-nc-username': username,
        'x-nc-password': appPassword,
      },
    });

    if (res.ok) return { ok: true, message: 'Connected to Nextcloud successfully!' };
    if (res.status === 401) return { ok: false, message: 'Error 401: Invalid credentials.' };
    if (res.status === 404) return { ok: false, message: 'Error 404: API endpoint not found.' };
    
    if (res.status === 502) {
      const data = await res.json().catch(() => ({}));
      if (data.isNetworkError) return { ok: false, message: 'Network Error: Cannot reach server.' };
      return { ok: false, message: `Connection failed: ${data.error}` };
    }
    return { ok: false, message: `Unexpected error (HTTP ${res.status}).` };
  } catch {
    return { ok: false, message: 'Network Error: Cannot reach server.' };
  }
}

/* ------------------------------------------------------------------ */
/* Sync Engine                                                        */
/* ------------------------------------------------------------------ */

export interface SyncResult {
  pushed: number;
  pulled: number;
  deleted: number;
  errors: string[];
}

/** Module-level sync lock to prevent overlapping sync runs */
let _syncInProgress = false;

/** AbortController for the current sync — used by cancelSync() */
let _syncAbortController: AbortController | null = null;

/**
 * Cancel a currently running sync. Safe to call even if no sync is running.
 */
export function cancelSync(): void {
  if (_syncAbortController) {
    _syncAbortController.abort();
  }
}

/** Check if the abort signal has been triggered and throw if so */
function _checkCancelled(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw new DOMException('Sync cancelled', 'AbortError');
  }
}

/** Sleep helper */
function _sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

/** Throttled progress updater — max every 250ms to avoid UI re-render spam */
let _lastProgressUpdate = 0;
function _updateProgress(phase: string, current: number, total: number): void {
  const now = Date.now();
  // Always send last update (current === total) or first update (current === 1)
  if (now - _lastProgressUpdate < 250 && current < total && current > 1) return;
  _lastProgressUpdate = now;
  useStore.getState().setSyncProgress({ phase, current, total });
}

/* ------------------------------------------------------------------ */
/* Helper: extract ncId from SyncMapEntry                             */
/* ------------------------------------------------------------------ */
function _getNcId(entry: SyncMapEntry | undefined): number | undefined {
  return entry?.ncId;
}

export async function syncWithNextcloud(): Promise<SyncResult> {
  // Hard lock: prevent overlapping syncs at module level
  if (_syncInProgress) {
    return { pushed: 0, pulled: 0, deleted: 0, errors: ['Sync already in progress'] };
  }

  const store = useStore.getState();

  // Check if sync is paused
  if (store.syncPaused) {
    return { pushed: 0, pulled: 0, deleted: 0, errors: ['Sync is paused'] };
  }

  // Also check store status as a secondary guard
  if (store.syncStatus === 'syncing') {
    return { pushed: 0, pulled: 0, deleted: 0, errors: ['Sync already in progress'] };
  }

  _syncInProgress = true;
  _syncAbortController = new AbortController();
  const abortSignal = _syncAbortController.signal;
  const { setSyncStatus } = store;
  setSyncStatus('syncing');

  const result: SyncResult = { pushed: 0, pulled: 0, deleted: 0, errors: [] };
  const startTime = Date.now();
  let logStatus: SyncLogEntry['status'] = 'success';

  try {
    await _doSync(result, abortSignal);
    setSyncStatus('success');
    logStatus = 'success';
  } catch (e) {
    if ((e as Error).name === 'AbortError') {
      setSyncStatus('cancelled');
      logStatus = 'cancelled';
      result.errors.push('Sync cancelled by user');
    } else {
      const msg = (e as Error).message || 'Unknown sync error';
      result.errors.push(msg);
      setSyncStatus('error', msg);
      logStatus = 'error';
    }
  } finally {
    _syncInProgress = false;
    _syncAbortController = null;

    // Clear progress
    useStore.getState().setSyncProgress(null);

    // GUARANTEE: sync status is never left as 'syncing'
    const currentStatus = useStore.getState().syncStatus;
    if (currentStatus === 'syncing') {
      setSyncStatus('idle');
    }

    // Record sync log
    const logEntry: SyncLogEntry = {
      timestamp: Date.now(),
      durationMs: Date.now() - startTime,
      pushed: result.pushed,
      pulled: result.pulled,
      deleted: result.deleted,
      errors: result.errors,
      status: logStatus,
    };
    useStore.getState().addSyncLog(logEntry);

    // Auto-clear success/cancelled status after 5 seconds
    const finalStatus = useStore.getState().syncStatus;
    if (finalStatus === 'success' || finalStatus === 'cancelled') {
      setTimeout(() => {
        const s = useStore.getState();
        if (s.syncStatus === 'success' || s.syncStatus === 'cancelled') {
          s.setSyncStatus('idle');
        }
      }, 5000);
    }
  }

  return result;
}

/** Internal sync implementation */
async function _doSync(result: SyncResult, signal?: AbortSignal): Promise<void> {
  _checkCancelled(signal);
  const store = useStore.getState();
  const {
    notes,
    pendingDeletes = [],
    updateNoteFromSync,
    updateSyncMap,
    updateSyncMapEntry,
    setNcLastSync,
    addFolder,
    setSyncCursor,
  } = store;

  /* ============================================================== */
  /* 1. Process pending deletes FIRST (sequential)                   */
  /* ============================================================== */
  const deletedNcIds = new Set<number>();

  if (pendingDeletes.length > 0) {
    _updateProgress('Deleting', 0, pendingDeletes.length);

    // Check for resume cursor in delete phase
    const existingCursor = useStore.getState().syncCursor;
    const pendingDeleteSet = existingCursor?.phase === 'delete'
      ? new Set(existingCursor.pendingIds.map(Number))
      : null;

    for (let i = 0; i < pendingDeletes.length; i++) {
      const ncId = pendingDeletes[i];
      _checkCancelled(signal);

      // Skip if already completed in a previous interrupted run
      if (pendingDeleteSet && !pendingDeleteSet.has(ncId)) {
        deletedNcIds.add(ncId);
        result.deleted++;
        continue;
      }

      try {
        await ncFetch(`notes/${ncId}`, 'DELETE', undefined, 60_000, signal);
        deletedNcIds.add(ncId);
        result.deleted++;
      } catch (e: unknown) {
        const msg = (e as Error).message || '';
        if (msg.includes('404')) {
          deletedNcIds.add(ncId);
          result.deleted++;
        } else {
          result.errors.push(`Delete failed for NC ID ${ncId}: ${msg}`);
        }
      }

      _updateProgress('Deleting', i + 1, pendingDeletes.length);

      // Small delay between deletes to avoid locks
      if (i < pendingDeletes.length - 1) await _sleep(100);
    }

    const remainingDeletes = pendingDeletes.filter((id) => !deletedNcIds.has(id));
    useStore.setState({ pendingDeletes: remainingDeletes });

    const currentMap = useStore.getState().ncSyncMap;
    const cleanedMap = { ...currentMap };
    let mapChanged = false;
    for (const [localId, entry] of Object.entries(cleanedMap)) {
      if (deletedNcIds.has(entry.ncId)) {
        delete cleanedMap[localId];
        mapChanged = true;
      }
    }
    if (mapChanged) {
      useStore.setState({ ncSyncMap: cleanedMap });
    }
  }

  /* ============================================================== */
  /* 2. Fetch remote note METADATA (lightweight, no content)         */
  /* ============================================================== */
  _checkCancelled(signal);
  _updateProgress('Fetching metadata', 0, 1);
  const { data: remoteMeta } = await ncFetch<NcNoteMeta[]>('notes?exclude=content', 'GET', undefined, 120_000, signal);
  _updateProgress('Fetching metadata', 1, 1);

  // Process pending title and content deletes (remote notes deleted locally before sync link was established)
  const pendingTitleDeletes = useStore.getState().pendingTitleDeletes || [];
  const pendingContentDeletes = useStore.getState().pendingContentDeletes || [];

  if (pendingTitleDeletes.length > 0 || pendingContentDeletes.length > 0) {
    const titleSet = new Set(pendingTitleDeletes.map((t) => t.toLowerCase()));
    const contentSet = new Set(pendingContentDeletes.map((c) => c.toLowerCase()));

    // For content-based matching, we need to fetch full content of candidate notes
    // Only fetch if we have content hashes to match against
    const contentMatchCandidateIds: number[] = [];

    for (const rm of remoteMeta) {
      if (deletedNcIds.has(rm.id)) continue;
      const cleanRemoteT = normalizeTitle(rm.title);
      const isTitleMatch = cleanRemoteT && titleSet.has(cleanRemoteT);

      if (isTitleMatch) {
        try {
          await ncFetch(`notes/${rm.id}`, 'DELETE', undefined, 60_000, signal);
          deletedNcIds.add(rm.id);
          result.deleted++;
        } catch {
          // ignore 404
        }
      } else if (contentSet.size > 0 && !cleanRemoteT) {
        // Untitled notes: track as candidates for content-based deletion
        contentMatchCandidateIds.push(rm.id);
      }
    }

    // Content-based deletion for untitled notes
    if (contentMatchCandidateIds.length > 0 && contentSet.size > 0) {
      for (const ncId of contentMatchCandidateIds) {
        if (deletedNcIds.has(ncId)) continue;
        try {
          const { data: fullNote } = await ncFetch<NcNote>(`notes/${ncId}`, 'GET', undefined, 60_000, signal);
          const remoteContent = (fullNote.content || '')
            .replace(/<[^>]*>/g, '')
            .replace(/\s+/g, ' ')
            .trim()
            .toLowerCase()
            .substring(0, 500);
          if (remoteContent && contentSet.has(remoteContent)) {
            await ncFetch(`notes/${ncId}`, 'DELETE', undefined, 60_000, signal);
            deletedNcIds.add(ncId);
            result.deleted++;
          }
        } catch {
          // ignore errors
        }
      }
    }

    useStore.setState({ pendingTitleDeletes: [], pendingContentDeletes: [] });
  }

  const localNotesById = new Map<string, Note>();
  for (const n of notes) {
    localNotesById.set(n.id, n);
  }

  // Build ncId → localId mapping from the sync map (single source of truth)
  const freshSyncMap = useStore.getState().ncSyncMap;
  const ncIdToLocal = new Map<string, string>();
  for (const [localId, entry] of Object.entries(freshSyncMap)) {
    const localNote = localNotesById.get(localId);
    if (!localNote) continue;

    const ncIdStr = String(entry.ncId);
    const existingId = ncIdToLocal.get(ncIdStr);
    if (existingId) {
      // Two local notes mapped to the same NC note — keep the newer one
      const existingNote = localNotesById.get(existingId);
      if (existingNote && localNote.updatedAt > existingNote.updatedAt) {
        ncIdToLocal.set(ncIdStr, localId);
        useStore.getState().deleteNote(existingId);
      } else {
        useStore.getState().deleteNote(localId);
      }
    } else {
      ncIdToLocal.set(ncIdStr, localId);
    }
  }

  const processedLocalIds = new Set<string>();
  const remoteIdSet = new Set(remoteMeta.map((m) => m.id));

  // Pre-mark ALL locally-linked notes as processed so they never
  // get re-created in step 4 even if timestamps diverge
  for (const [localId, entry] of Object.entries(freshSyncMap)) {
    if (remoteIdSet.has(entry.ncId)) {
      processedLocalIds.add(localId);
    }
  }

  /* ============================================================== */
  /* 3. Delta check: compare timestamps + ETags                      */
  /* ============================================================== */
  const toFetchFull: NcNoteMeta[] = [];
  const toPushDelta: { localNote: Note; ncId: number }[] = [];

  // Also skip notes that are still pending deletion (failed deletes from step 1)
  const remainingPendingDeletes = new Set(useStore.getState().pendingDeletes);

  for (const meta of remoteMeta) {
    if (deletedNcIds.has(meta.id)) continue;
    // Skip notes that are queued for deletion but haven't been deleted yet
    if (remainingPendingDeletes.has(meta.id)) continue;

    const localId = ncIdToLocal.get(String(meta.id));
    const localNote = localId ? localNotesById.get(localId) : undefined;

    if (localNote) {
      processedLocalIds.add(localNote.id);

      if (localNote.conflict) {
        // Skip conflicted notes until resolved
        continue;
      }

      // ETag fast-path: if ETag matches, nothing changed at all
      const syncEntry = freshSyncMap[localNote.id];
      if (syncEntry?.etag && meta.etag && syncEntry.etag === meta.etag) {
        // Check if local has been modified since last sync
        const localModified = Math.floor(localNote.updatedAt / 1000);
        const lastSyncedAt = Math.floor((syncEntry.lastSyncedAt || 0) / 1000);
        if (localModified <= lastSyncedAt) {
          // Neither side changed → skip entirely (fastest path)
          continue;
        }
        // Local changed but remote didn't → push
        toPushDelta.push({ localNote, ncId: meta.id });
        continue;
      }

      const localModified = Math.floor(localNote.updatedAt / 1000);
      const remoteModified = meta.modified;

      // Timestamps match → nothing changed, skip entirely
      if (localModified === remoteModified) continue;

      const lastSyncTime = Math.floor(store.ncLastSync / 1000);

      // Conflict Check: use per-note lastSyncedAt instead of global ncLastSync
      // to avoid false conflicts from server/client clock skew
      const syncEntry2 = freshSyncMap[localNote.id];
      const perNoteSyncTime = syncEntry2?.lastSyncedAt
        ? Math.floor(syncEntry2.lastSyncedAt / 1000)
        : lastSyncTime;
      const effectiveSyncTime = Math.max(perNoteSyncTime, lastSyncTime);

      if (effectiveSyncTime > 0 && localModified > effectiveSyncTime && remoteModified > effectiveSyncTime) {
        // Need to fetch remote content to resolve conflict
        toFetchFull.push(meta);
        continue;
      }

      if (localModified > remoteModified) {
        // Local is newer → push to Nextcloud
        toPushDelta.push({ localNote, ncId: meta.id });
      } else {
        // Remote is newer → need to fetch full content
        toFetchFull.push(meta);
      }
    } else {
      // No local counterpart → new note from remote, fetch full content
      toFetchFull.push(meta);
    }
  }

  /* ============================================================== */
  /* 3a. Push locally-modified notes (sequential writes)             */
  /* ============================================================== */
  if (toPushDelta.length > 0) {
    for (let i = 0; i < toPushDelta.length; i++) {
      const { localNote, ncId } = toPushDelta[i];
      _checkCancelled(signal);

      try {
        const payload = localNoteToNcPayload(localNote);
        const { data: updated } = await ncFetch<NcNote>(`notes/${ncId}`, 'PUT', payload, 60_000, signal);
        // Write back server timestamp + ETag
        updateNoteFromSync(localNote.id, { updatedAt: updated.modified * 1000 });
        updateSyncMapEntry(localNote.id, {
          etag: updated.etag || '',
          lastSyncedAt: Date.now(),
        });
        result.pushed++;
      } catch (e) {
        result.errors.push(`Push failed for "${localNote.title}": ${(e as Error).message}`);
      }

      _updateProgress('Pushing', i + 1, toPushDelta.length);

      // Delay between writes to avoid 423 locks
      if (i < toPushDelta.length - 1) await _sleep(100);
    }
  }

  /* ============================================================== */
  /* 3b. Fetch full content for changed/new remote notes             */
  /*     ADAPTIVE: bulk fetch if >= 20, individual if < 20           */
  /* ============================================================== */

  // Build reverse map: ncId -> localId from the current sync map
  const ncIdToLocalMap = new Map<number, string>();
  for (const [lid, entry] of Object.entries(useStore.getState().ncSyncMap)) {
    ncIdToLocalMap.set(entry.ncId, lid);
  }

  // Build content hashes for dedup (for truly new notes)
  // Use normalized (HTML-stripped) content for robust matching after server reinstall
  const localContentHashMap = new Map<string, string[]>();
  const localTitleMap = new Map<string, string[]>(); // title → [localId, ...]
  const currentNotes = useStore.getState().notes;
  for (const n of currentNotes) {
    const hash = buildDedupHash(n.title, n.content);
    const existing = localContentHashMap.get(hash) || [];
    existing.push(n.id);
    localContentHashMap.set(hash, existing);
    // Also index by clean title for fuzzy matching fallback
    const cleanT = normalizeTitle(n.title);
    if (cleanT && !/^untitled(\s*\(\d+\))?$/i.test(cleanT)) {
      const existing = localTitleMap.get(cleanT) || [];
      existing.push(n.id);
      localTitleMap.set(cleanT, existing);
    }
  }

  if (toFetchFull.length > 0) {
    // Check for resume cursor in pull phase
    const existingCursor = useStore.getState().syncCursor;
    let pendingPullIds: Set<number> | null = null;
    if (existingCursor?.phase === 'pull') {
      pendingPullIds = new Set(existingCursor.pendingIds.map(Number));
    }

    // Set cursor for resume
    const allPullIds = toFetchFull.map((m) => String(m.id));
    setSyncCursor({ phase: 'pull', pendingIds: allPullIds, startedAt: Date.now() });

    const isInitialSync = store.ncLastSync === 0;
    const useBulkFetch = toFetchFull.length >= 20 || isInitialSync;

    let fullNotesMap: Map<number, NcNote>;

    if (useBulkFetch) {
      // BULK FETCH: single request for ALL notes with content
      _updateProgress('Downloading all notes', 0, 1);
      const { data: allNotes } = await ncFetch<NcNote[]>('notes', 'GET', undefined, 180_000, signal);
      _updateProgress('Downloading all notes', 1, 1);

      // Index by ID for O(1) lookups
      fullNotesMap = new Map<number, NcNote>();
      for (const note of allNotes) {
        fullNotesMap.set(note.id, note);
      }
    } else {
      // INDIVIDUAL FETCH: only fetch the few notes that changed
      fullNotesMap = new Map<number, NcNote>();

      for (let i = 0; i < toFetchFull.length; i++) {
        const meta = toFetchFull[i];
        _checkCancelled(signal);

        // Skip if already completed in previous run
        if (pendingPullIds && !pendingPullIds.has(meta.id)) {
          _updateProgress('Pulling', i + 1, toFetchFull.length);
          continue;
        }

        try {
          const { data } = await ncFetch<NcNote>(`notes/${meta.id}`, 'GET', undefined, 60_000, signal);
          fullNotesMap.set(meta.id, data);
        } catch (e) {
          result.errors.push(`Fetch failed for NC ID ${meta.id}: ${(e as Error).message}`);
        }

        _updateProgress('Pulling', i + 1, toFetchFull.length);
      }
    }

    // Process the fetched notes
    _updateProgress('Processing', 0, toFetchFull.length);

    // Collect batched updates to reduce store thrashing
    const batchNewNotes: Note[] = [];
    const batchSyncMapUpdates: Record<string, SyncMapEntry> = {};
    const batchFolders = new Set<string>();

    for (let i = 0; i < toFetchFull.length; i++) {
      const meta = toFetchFull[i];
      const remote = fullNotesMap.get(meta.id);
      if (!remote) continue;

      // Skip if already completed in previous run
      if (pendingPullIds && !pendingPullIds.has(meta.id)) {
        continue;
      }

      const localId = ncIdToLocal.get(String(remote.id));
      const localNote = localId ? localNotesById.get(localId) : undefined;

      if (localNote) {
        // EXISTING NOTE — update in place
        processedLocalIds.add(localNote.id);
        try {
          const patch = ncNoteToLocalPatch(remote);
          const lastSyncTime = Math.floor(store.ncLastSync / 1000);
          const localModified = Math.floor(localNote.updatedAt / 1000);
          const remoteModified = remote.modified;

          const isConflictCandidate = store.ncLastSync > 0 && localModified > lastSyncTime && remoteModified > lastSyncTime;
          
          const isDifferent =
            (patch.title || '') !== (localNote.title || '') ||
            (patch.content || '') !== (localNote.content || '') ||
            (patch.folder || '') !== (localNote.folder || '') ||
            (patch.isPinned ?? false) !== (localNote.isPinned ?? false) ||
            (patch.isArchived ?? false) !== (localNote.isArchived ?? false) ||
            (patch.color || 'default') !== (localNote.color || 'default');

          if (isConflictCandidate && isDifferent) {
            updateNoteFromSync(localNote.id, {
              conflict: {
                remoteTitle: patch.title || '',
                remoteContent: patch.content || '',
                remoteFolder: patch.folder || '',
                remoteIsPinned: patch.isPinned || false,
                remoteColor: patch.color || 'default',
                remoteUpdatedAt: remote.modified * 1000,
              }
            });
            result.errors.push(`Conflict detected in "${localNote.title || 'Untitled'}"`);
          } else {
            const oldReminder = localNote.reminder;
            
            updateNoteFromSync(localNote.id, patch);
            
            if (patch.reminder !== undefined && patch.reminder !== oldReminder) {
              const updatedNote = { ...localNote, ...patch } as Note;
              if (patch.reminder) {
                scheduleNotification(updatedNote);
              } else {
                cancelNotification(localNote.id);
              }
            }

            // Update ETag in sync map
            updateSyncMapEntry(localNote.id, {
              etag: remote.etag || '',
              lastSyncedAt: Date.now(),
            });
            
            if (remote.category) batchFolders.add(remote.category);
            result.pulled++;
          }
        } catch (e) {
          result.errors.push(`Pull failed for "${remote.title}": ${(e as Error).message}`);
        }
      } else {
        // NEW NOTE FROM REMOTE — check for duplicates first
        try {
          // Is this remote ID already linked via the sync map?
          const alreadyLinkedLocalId = ncIdToLocalMap.get(remote.id);
          if (alreadyLinkedLocalId) {
            processedLocalIds.add(alreadyLinkedLocalId);
            // Update ETag
            updateSyncMapEntry(alreadyLinkedLocalId, {
              etag: remote.etag || '',
              lastSyncedAt: Date.now(),
            });
            continue;
          }

          const patch = ncNoteToLocalPatch(remote);
          const hash = buildDedupHash(patch.title || '', patch.content || '');

          // Helper to link an existing local note to this remote note
          const _linkExistingNote = (existingNote: Note) => {
            batchSyncMapUpdates[existingNote.id] = {
              ncId: remote.id,
              etag: remote.etag || '',
              lastSyncedAt: Date.now(),
            };
            ncIdToLocalMap.set(remote.id, existingNote.id);
            processedLocalIds.add(existingNote.id);

            if (existingNote.updatedAt > remote.modified * 1000) {
              toPushDelta.push({ localNote: existingNote, ncId: remote.id });
            } else {
              updateNoteFromSync(existingNote.id, patch);
              result.pulled++;
            }
            if (remote.category) batchFolders.add(remote.category);
          };

          // 1) Exact content-hash dedup (folder-independent)
          const hashCandidates = localContentHashMap.get(hash);
          if (hashCandidates && hashCandidates.length > 0) {
            const matchId = hashCandidates.find((id) => !processedLocalIds.has(id));
            if (matchId) {
              const existingNote = useStore.getState().notes.find((n) => n.id === matchId);
              if (existingNote) {
                _linkExistingNote(existingNote);
                continue;
              }
            }
          }

          // 2) Fuzzy title match: match unlinked local note by title
          //    If title matches, also check content similarity — accept if >= 40%
          //    (catches notes after sync map reset when content might differ slightly)
          const cleanTitle = normalizeTitle(patch.title);
          if (cleanTitle && !/^untitled(\s*\(\d+\))?$/i.test(cleanTitle)) {
            const titleCandidates = localTitleMap.get(cleanTitle);
            if (titleCandidates) {
              // Find best unprocessed candidate — prefer highest content similarity
              let bestMatch: Note | null = null;
              let bestSimilarity = -1;
              for (const candidateId of titleCandidates) {
                if (processedLocalIds.has(candidateId)) continue;
                const candidateNote = useStore.getState().notes.find((n) => n.id === candidateId);
                if (!candidateNote) continue;
                const sim = contentSimilarity(candidateNote.content, patch.content || '');
                if (sim > bestSimilarity) {
                  bestSimilarity = sim;
                  bestMatch = candidateNote;
                }
              }
              // Accept title match if content similarity >= 40% (or exact title match with any content)
              // This prevents creating duplicates when the user made small edits
              if (bestMatch && bestSimilarity >= 0.4) {
                _linkExistingNote(bestMatch);
                continue;
              }
              // Even with low similarity, if there's exactly one unprocessed candidate with this title,
              // it's almost certainly the same note (user rewrote content)
              if (bestMatch && titleCandidates.filter((id) => !processedLocalIds.has(id)).length === 1) {
                _linkExistingNote(bestMatch);
                continue;
              }
            }
          }

          // Build the new note object
          const newId = `${Date.now()}-${Math.random().toString(36).slice(2, 11)}`;
          const { extractedOrder, extractedCreatedAt, ...cleanPatch } = patch;
          const baseNote: Note = {
            id: newId,
            title: '',
            content: '',
            folder: '',
            isArchived: false,
            isPinned: false,
            color: 'default',
            createdAt: remote.modified * 1000,
            updatedAt: remote.modified * 1000,
            showCheckedItems: true,
            order: 0,
            manualOrder: false,
            ...cleanPatch,
            reminder: cleanPatch.reminder ?? null,
            reminderFired: cleanPatch.reminderFired ?? false,
            conflict: cleanPatch.conflict ?? null,
          };
          // Override createdAt: prefer extracted timestamp, then patch value, then remote.modified
          baseNote.createdAt = extractedCreatedAt ?? cleanPatch.createdAt ?? remote.modified * 1000;
          const newNote = baseNote;
          batchNewNotes.push(newNote);
          batchSyncMapUpdates[newId] = {
            ncId: remote.id,
            etag: remote.etag || '',
            lastSyncedAt: Date.now(),
          };
          ncIdToLocalMap.set(remote.id, newId);
          processedLocalIds.add(newId);
          const existingHashes = localContentHashMap.get(hash) || [];
          existingHashes.push(newId);
          localContentHashMap.set(hash, existingHashes);
          if (remote.category) batchFolders.add(remote.category);
          result.pulled++;
        } catch (e) {
          result.errors.push(`Pull new note failed for "${remote.title}": ${(e as Error).message}`);
        }
      }

      // Shrink pending list periodically (every 50 items to reduce writes)
      if (i % 50 === 0 || i === toFetchFull.length - 1) {
        const cursor = useStore.getState().syncCursor;
        if (cursor) {
          const processed = toFetchFull.slice(0, i + 1).map((m) => String(m.id));
          const remaining = cursor.pendingIds.filter((id) => !processed.includes(id));
          setSyncCursor({ ...cursor, pendingIds: remaining });
        }
      }

      _updateProgress('Processing', i + 1, toFetchFull.length);

      // Yield to event loop periodically
      if (i % 50 === 0) await _sleep(0);
    }

    // Flush batch: single store update for all new notes + sync map entries
    if (batchNewNotes.length > 0 || Object.keys(batchSyncMapUpdates).length > 0) {
      useStore.setState((s) => ({
        notes: batchNewNotes.length > 0 ? [...batchNewNotes, ...s.notes] : s.notes,
        ncSyncMap: Object.keys(batchSyncMapUpdates).length > 0
          ? { ...s.ncSyncMap, ...batchSyncMapUpdates }
          : s.ncSyncMap,
      }));
    }
    // Add folders that were discovered
    for (const folder of batchFolders) {
      addFolder(folder);
    }
  }

  /* ============================================================== */
  /* 4. Push local notes with no remote counterpart                  */
  /* ============================================================== */

  // Build a lookup of CLEAN remote titles for first-sync matching
  const cleanRemoteTitleMap = new Map<string, NcNoteMeta>();
  for (const rm of remoteMeta) {
    if (deletedNcIds.has(rm.id)) continue;
    const clean = normalizeTitle(rm.title);
    if (clean && !clean.match(/^untitled(\s*\(\d+\))?$/i)) {
      // Only store first occurrence to avoid ambiguous matches
      if (!cleanRemoteTitleMap.has(clean)) {
        cleanRemoteTitleMap.set(clean, rm);
      }
    }
  }

  // Build a title-based lookup of remote notes for reverse matching
  // (local note → remote note by clean title, after sync map reset)
  // We use title from metadata since full content isn't always available
  const remoteCleanTitleToId = new Map<string, number>();
  for (const rm of remoteMeta) {
    if (deletedNcIds.has(rm.id)) continue;
    // Skip notes that are already linked via processedLocalIds
    const alreadyLinked = ncIdToLocal.get(String(rm.id));
    if (alreadyLinked && processedLocalIds.has(alreadyLinked)) continue;
    const clean = normalizeTitle(rm.title);
    if (clean && !clean.match(/^untitled(\s*\(\d+\))?$/i)) {
      if (!remoteCleanTitleToId.has(clean)) {
        remoteCleanTitleToId.set(clean, rm.id);
      }
    }
  }

  const latestNotes = useStore.getState().notes;

  // Collect notes that need pushing (not yet processed)
  const toPushUpdates: { note: Note; payload: ReturnType<typeof localNoteToNcPayload>; matchId: number }[] = [];
  const toPushCreates: { note: Note; payload: ReturnType<typeof localNoteToNcPayload> }[] = [];
  const orphanedLocalIds: string[] = [];

  for (const localNote of latestNotes) {
    if (processedLocalIds.has(localNote.id)) continue;
    if (localNote.conflict) continue; // Skip conflicted notes!

    const payload = localNoteToNcPayload(localNote);

    // Primary check: does the sync map already know about this note?
    const existingEntry = useStore.getState().ncSyncMap[localNote.id];
    const existingNcId = _getNcId(existingEntry);
    if (existingNcId) {
      if (remoteIdSet.has(existingNcId)) {
        // Remote note still exists → update it
        processedLocalIds.add(localNote.id);
        toPushUpdates.push({ note: localNote, payload, matchId: existingNcId });
        continue;
      }
      // Remote note was deleted — collect for batch cleanup
      orphanedLocalIds.push(localNote.id);
    }

    // Fallback: match by clean title against unlinked remote notes
    // (catches notes after sync map reset — primary re-linking mechanism)
    // Consolidated: checks both remoteCleanTitleToId and cleanRemoteTitleMap
    const localCleanTitleForMatch = normalizeTitle(localNote.title);
    if (localCleanTitleForMatch && localCleanTitleForMatch !== 'untitled' && !processedLocalIds.has(localNote.id)) {
      // Try primary map first (unlinked remote notes)
      const titleMatchNcId = remoteCleanTitleToId.get(localCleanTitleForMatch);
      if (titleMatchNcId) {
        updateSyncMap(localNote.id, titleMatchNcId);
        processedLocalIds.add(localNote.id);
        toPushUpdates.push({ note: localNote, payload, matchId: titleMatchNcId });
        remoteCleanTitleToId.delete(localCleanTitleForMatch);
        cleanRemoteTitleMap.delete(localCleanTitleForMatch);
        continue;
      }
      // Try secondary map (all remote notes for first-time linking)
      const titleMatch = cleanRemoteTitleMap.get(localCleanTitleForMatch);
      if (titleMatch) {
        updateSyncMap(localNote.id, titleMatch.id);
        processedLocalIds.add(localNote.id);
        toPushUpdates.push({ note: localNote, payload, matchId: titleMatch.id });
        cleanRemoteTitleMap.delete(localCleanTitleForMatch);
        remoteCleanTitleToId.delete(localCleanTitleForMatch);
        continue;
      }
    }

    // No remote match → create new note in Nextcloud
    toPushCreates.push({ note: localNote, payload });
  }

  // Batch-cleanup orphaned sync map entries (one store update instead of N)
  if (orphanedLocalIds.length > 0) {
    useStore.setState((s) => {
      const cleaned = { ...s.ncSyncMap };
      for (const id of orphanedLocalIds) {
        delete cleaned[id];
      }
      return { ncSyncMap: cleaned };
    });
  }

  /* ---- 4a. Updates: sequential PUT to avoid 423 locks ---- */
  if (toPushUpdates.length > 0) {
    setSyncCursor({ phase: 'push', pendingIds: toPushUpdates.map((p) => p.note.id), startedAt: Date.now() });

    for (let i = 0; i < toPushUpdates.length; i++) {
      const { note, payload, matchId } = toPushUpdates[i];
      _checkCancelled(signal);

      try {
        const { data: updated } = await ncFetch<NcNote>(`notes/${matchId}`, 'PUT', payload, 60_000, signal);
        updateNoteFromSync(note.id, { updatedAt: updated.modified * 1000 });
        updateSyncMapEntry(note.id, {
          etag: updated.etag || '',
          lastSyncedAt: Date.now(),
        });
        result.pushed++;
      } catch (e) {
        result.errors.push(`Push failed for "${note.title}": ${(e as Error).message}`);
      }

      _updateProgress('Updating', i + 1, toPushUpdates.length);

      // Delay between PUT writes to avoid 423 locks
      if (i < toPushUpdates.length - 1) await _sleep(100);
    }
  }

  /* ---- 4b. Creates: parallel POST in batches of 5 ---- */
  /*      POST creates NEW notes → no lock contention     */
  if (toPushCreates.length > 0) {
    const allCreateIds = toPushCreates.map((p) => p.note.id);
    setSyncCursor({ phase: 'push', pendingIds: [...allCreateIds], startedAt: Date.now() });

    const CREATE_BATCH_SIZE = 5;
    let completedCreates = 0;

    for (let i = 0; i < toPushCreates.length; i += CREATE_BATCH_SIZE) {
      _checkCancelled(signal);
      const batch = toPushCreates.slice(i, i + CREATE_BATCH_SIZE);

      // Collect sync map updates for this batch
      const batchSyncUpdates: Record<string, SyncMapEntry> = {};
      const batchNoteUpdates: { id: string; updatedAt: number }[] = [];

      await Promise.all(
        batch.map(async ({ note, payload }) => {
          try {
            _checkCancelled(signal);
            const { data: created } = await ncFetch<NcNote>('notes', 'POST', payload, 60_000, signal);
            batchSyncUpdates[note.id] = {
              ncId: created.id,
              etag: created.etag || '',
              lastSyncedAt: Date.now(),
            };
            batchNoteUpdates.push({ id: note.id, updatedAt: created.modified * 1000 });
            result.pushed++;
          } catch (e) {
            result.errors.push(`Create failed for "${note.title}": ${(e as Error).message}`);
          }
        }),
      );

      // Flush batch: single store update for sync map + note timestamps
      if (Object.keys(batchSyncUpdates).length > 0 || batchNoteUpdates.length > 0) {
        useStore.setState((s) => {
          let updatedNotes = s.notes;
          if (batchNoteUpdates.length > 0) {
            const updateMap = new Map(batchNoteUpdates.map((u) => [u.id, u.updatedAt]));
            updatedNotes = s.notes.map((n) => {
              const ts = updateMap.get(n.id);
              return ts ? { ...n, updatedAt: ts } : n;
            });
          }
          return {
            notes: updatedNotes,
            ncSyncMap: { ...s.ncSyncMap, ...batchSyncUpdates },
          };
        });
      }

      completedCreates += batch.length;
      _updateProgress('Creating', completedCreates, toPushCreates.length);

      // Update cursor every batch (not every item)
      const completedIds = toPushCreates.slice(0, completedCreates).map((p) => p.note.id);
      const completedSet = new Set(completedIds);
      setSyncCursor({
        phase: 'push',
        pendingIds: allCreateIds.filter((id) => !completedSet.has(id)),
        startedAt: Date.now(),
      });

      // Small delay between batches
      if (i + CREATE_BATCH_SIZE < toPushCreates.length) await _sleep(50);
    }
  }

  // Sync completed successfully — clear cursor and update timestamp
  setSyncCursor(null);
  setNcLastSync(Date.now());

  // Auto-dedup: clean up any duplicates that slipped through despite all checks
  // This ensures the user never has to manually remove duplicates
  const dedupCount = useStore.getState().deduplicateNotes();
  if (dedupCount > 0) {
    result.deleted += dedupCount;
  }
}