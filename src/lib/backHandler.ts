/**
 * Global back-handler registry for Android back-button support.
 * Components register handlers with priorities. Higher priority = checked first.
 * Each handler returns `true` if it consumed the back action, `false` to pass.
 *
 * Priorities:
 *   50 = Editor modal
 *   40 = Note selection
 *   30 = Settings panel
 *   20 = Sidebar
 *   10 = Non-default view navigation
 *
 * ─── History stack design ───
 * We maintain a single "guard" entry on the history stack. When the user
 * presses Back on Android, the browser pops this entry, firing `popstate`.
 * The AppShell's popstate listener calls `executeBackHandlers()`:
 *   • If a handler consumed the event → push a fresh guard entry for next time.
 *   • If nothing consumed it → double-back-to-exit logic.
 *
 * Components that open overlays (editor, settings, sidebar) should NOT push
 * their own history entries. They only register a handler that knows how to
 * close their overlay.
 */

type BackHandler = () => boolean;

interface Entry {
  priority: number;
  handler: BackHandler;
}

const entries: Entry[] = [];

/**
 * Register a back handler. Returns an unregister function.
 * Use in useEffect cleanup.
 */
export function registerBackHandler(priority: number, handler: BackHandler): () => void {
  const entry: Entry = { priority, handler };
  entries.push(entry);
  entries.sort((a, b) => b.priority - a.priority);
  return () => {
    const idx = entries.indexOf(entry);
    if (idx >= 0) entries.splice(idx, 1);
  };
}

/**
 * Execute back handlers from highest to lowest priority.
 * Returns true if any handler consumed the event.
 */
export function executeBackHandlers(): boolean {
  for (const entry of entries) {
    if (entry.handler()) return true;
  }
  return false;
}
