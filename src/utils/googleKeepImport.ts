import { v4 as uuidv4 } from 'uuid';
import { Note } from '@/store/useStore';

/* ------------------------------------------------------------------ */
/*  Google Keep JSON shape (from Takeout)                              */
/* ------------------------------------------------------------------ */

interface KeepLabel {
  name: string;
}

interface KeepListItem {
  text: string;
  isChecked: boolean;
}

interface KeepAnnotation {
  description?: string;
  source?: string;
  title?: string;
  url?: string;
  topicCategory?: string;
}

interface KeepFormatting {
  bold?: boolean;
  italic?: boolean;
  underlined?: boolean;
  strikethrough?: boolean;
  superscript?: boolean;
  subscript?: boolean;
}

interface KeepTextFormatting {
  startIndex: number;
  endIndex: number;
  formatting: KeepFormatting;
}

interface KeepNote {
  title?: string;
  textContent?: string;
  htmlContent?: string;
  listContent?: KeepListItem[];
  labels?: KeepLabel[];
  annotations?: KeepAnnotation[];
  textFormattings?: KeepTextFormatting[];
  isArchived?: boolean;
  isPinned?: boolean;
  isTrashed?: boolean;
  color?: string;
  userEditedTimestampUsec?: number;
  createdTimestampUsec?: number;
}

/* ------------------------------------------------------------------ */
/*  Color mapping: Keep → App                                          */
/* ------------------------------------------------------------------ */

const KEEP_COLOR_MAP: Record<string, string> = {
  DEFAULT: 'default',
  RED: 'coral',
  ORANGE: 'peach',
  YELLOW: 'sand',
  GREEN: 'sage',
  TEAL: 'mint',
  BLUE: 'fog',
  PURPLE: 'storm',
  CERULEAN: 'fog',
  GRAY: 'default',
  BROWN: 'peach',
  PINK: 'coral',
};

/* ------------------------------------------------------------------ */
/*  Apply text formatting annotations to plain text → HTML             */
/* ------------------------------------------------------------------ */

function applyFormattings(text: string, formattings?: KeepTextFormatting[]): string {
  if (!formattings || formattings.length === 0) {
    // No formatting — just split into paragraphs preserving empty lines
    return textToHtmlParagraphs(text);
  }

  // Sort formattings by startIndex
  const sorted = [...formattings].sort((a, b) => a.startIndex - b.startIndex);

  // Build an array of characters with their formatting flags
  const chars = Array.from(text);
  const flags: KeepFormatting[] = chars.map(() => ({}));

  for (const fmt of sorted) {
    const start = Math.max(0, fmt.startIndex);
    const end = Math.min(chars.length, fmt.endIndex);
    for (let i = start; i < end; i++) {
      if (fmt.formatting.bold) flags[i].bold = true;
      if (fmt.formatting.italic) flags[i].italic = true;
      if (fmt.formatting.underlined) flags[i].underlined = true;
      if (fmt.formatting.strikethrough) flags[i].strikethrough = true;
    }
  }

  // Build formatted HTML string
  let result = '';
  let i = 0;

  while (i < chars.length) {
    if (chars[i] === '\n') {
      result += '\n';
      i++;
      continue;
    }

    // Find a run of characters with the same formatting
    const runFlags = flags[i];
    let j = i;
    while (
      j < chars.length &&
      chars[j] !== '\n' &&
      flags[j].bold === runFlags.bold &&
      flags[j].italic === runFlags.italic &&
      flags[j].underlined === runFlags.underlined &&
      flags[j].strikethrough === runFlags.strikethrough
    ) {
      j++;
    }

    const segment = escapeHtml(chars.slice(i, j).join(''));
    let wrapped = segment;

    if (runFlags.bold) wrapped = `<strong>${wrapped}</strong>`;
    if (runFlags.italic) wrapped = `<em>${wrapped}</em>`;
    if (runFlags.underlined) wrapped = `<u>${wrapped}</u>`;
    if (runFlags.strikethrough) wrapped = `<s>${wrapped}</s>`;

    result += wrapped;
    i = j;
  }

  // Now split by newlines into paragraphs
  return formattedTextToHtmlParagraphs(result);
}

/** Convert plain text (no formatting) to HTML paragraphs, preserving empty lines */
function textToHtmlParagraphs(text: string): string {
  const lines = text.split('\n');
  return lines
    .map((line) => {
      if (line.trim() === '') {
        return '<p><br></p>';
      }
      return `<p>${escapeHtml(line)}</p>`;
    })
    .join('');
}

/** Convert already-formatted HTML text (with \n as separators) to paragraphs */
function formattedTextToHtmlParagraphs(formattedText: string): string {
  const lines = formattedText.split('\n');
  return lines
    .map((line) => {
      if (line.trim() === '') {
        return '<p><br></p>';
      }
      return `<p>${line}</p>`;
    })
    .join('');
}

/* ------------------------------------------------------------------ */
/*  Convert a Keep note → app Note                                     */
/* ------------------------------------------------------------------ */

function convertKeepNote(kn: KeepNote, order: number): Note {
  let content = '';

  if (kn.listContent && kn.listContent.length > 0) {
    // Checklist note
    const items = kn.listContent.map(
      (item) =>
        `<li data-type="taskItem" data-checked="${item.isChecked}"><label><input type="checkbox" ${item.isChecked ? 'checked' : ''}></label><div><p>${escapeHtml(item.text)}</p></div></li>`,
    );
    content += `<ul data-type="taskList">${items.join('')}</ul>`;
  } else if (kn.htmlContent) {
    // If Keep provides pre-rendered HTML, use it (with basic sanitization)
    content = sanitizeKeepHtml(kn.htmlContent);
  } else if (kn.textContent) {
    // Plain text with optional formatting annotations
    content = applyFormattings(kn.textContent, kn.textFormattings);
  }

  const folder = kn.labels?.[0]?.name || '';
  const color = KEEP_COLOR_MAP[kn.color?.toUpperCase() || 'DEFAULT'] || 'default';

  const createdAt = kn.createdTimestampUsec
    ? Math.floor(kn.createdTimestampUsec / 1000)
    : Date.now();
  const updatedAt = kn.userEditedTimestampUsec
    ? Math.floor(kn.userEditedTimestampUsec / 1000)
    : createdAt;

  return {
    id: uuidv4(),
    title: kn.title || '',
    content,
    folder,
    isArchived: kn.isArchived || false,
    isPinned: kn.isPinned || false,
    color,
    createdAt,
    updatedAt,
    showCheckedItems: true,
    order,
    manualOrder: false,
    reminder: null,
    reminderFired: false,
    conflict: null,
  };
}

/* ------------------------------------------------------------------ */
/*  Basic HTML sanitization for Keep's htmlContent                      */
/* ------------------------------------------------------------------ */

function sanitizeKeepHtml(html: string): string {
  if (typeof document === 'undefined') return html;

  const doc = new DOMParser().parseFromString(html, 'text/html');

  // Remove dangerous tags
  doc.querySelectorAll('script, style, link, meta, iframe, object, embed, form, input, button').forEach((el) => el.remove());

  // Strip inline event handlers and unsafe URL schemes
  doc.querySelectorAll('*').forEach((el) => {
    for (const attr of Array.from(el.attributes)) {
      const name = attr.name.toLowerCase();
      const val = attr.value.trim().toLowerCase();
      if (name.startsWith('on')) {
        el.removeAttribute(attr.name);
      } else if ((name === 'href' || name === 'src') && val.startsWith('javascript:')) {
        el.removeAttribute(attr.name);
      }
    }
  });

  // Convert <br> tags to proper paragraph breaks where needed
  // Keep's HTML often uses <br> for line breaks within content
  let result = doc.body.innerHTML;

  // Ensure content is wrapped in paragraphs if not already
  if (!result.includes('<p>') && !result.includes('<div>')) {
    const lines = result.split(/<br\s*\/?>/gi);
    result = lines
      .map((line) => {
        const trimmed = line.trim();
        if (trimmed === '') return '<p><br></p>';
        return `<p>${trimmed}</p>`;
      })
      .join('');
  }

  return result;
}

/* ------------------------------------------------------------------ */
/*  Public: parse array of JSON files from input                       */
/* ------------------------------------------------------------------ */

export async function parseGoogleKeepFiles(
  files: FileList,
): Promise<{ notes: Note[]; folders: string[] }> {
  const notes: Note[] = [];
  const folderSet = new Set<string>();
  let order = 0;

  for (const file of Array.from(files)) {
    if (!file.name.toLowerCase().endsWith('.json')) continue;

    try {
      const text = await file.text();
      const keepNote: KeepNote = JSON.parse(text);

      // Skip trashed notes
      if (keepNote.isTrashed) continue;

      const note = convertKeepNote(keepNote, order++);
      notes.push(note);

      if (note.folder) {
        folderSet.add(note.folder);
      }
    } catch {
      // Skip malformed files
      console.warn(`Skipping malformed file: ${file.name}`);
    }
  }

  return { notes, folders: Array.from(folderSet) };
}

/* ------------------------------------------------------------------ */
/*  Helpers                                                            */
/* ------------------------------------------------------------------ */

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
