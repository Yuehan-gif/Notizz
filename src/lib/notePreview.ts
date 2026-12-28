import { escapeHtml } from './utils';

/** Turns note HTML into the simplified blocks a card shows, in document order. */

export type PreviewBlock =
  | { kind: 'checklist'; items: { text: string; checked: boolean }[] }
  | { kind: 'bullet' | 'ordered'; items: { html: string }[] }
  /** Sanitised HTML with inline formatting only. Empty for a blank line. */
  | { kind: 'text'; html: string };

const MAX_ITEMS = 8;
const MAX_BLOCKS = 12;
const ALLOWED_INLINE_TAGS = new Set(['STRONG', 'B', 'EM', 'I', 'U', 'S', 'DEL', 'MARK', 'CODE', 'SPAN']);

/** Keep whitelisted inline tags without attributes, reduce everything else to text. */
function sanitiseInlineHtml(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) return escapeHtml(node.textContent || '');
  if (node.nodeType !== Node.ELEMENT_NODE) return '';

  const el = node as Element;
  if (el.tagName === 'BR') return '\n';
  const inner = Array.from(el.childNodes).map(sanitiseInlineHtml).join('');
  if (!ALLOWED_INLINE_TAGS.has(el.tagName)) return inner;
  const tag = el.tagName.toLowerCase();
  return `<${tag}>${inner}</${tag}>`;
}

export function parsePreviewBlocks(html: string, showCheckedItems: boolean): PreviewBlock[] {
  const { body } = new DOMParser().parseFromString(html, 'text/html');
  const blocks: PreviewBlock[] = [];

  for (const child of Array.from(body.children)) {
    if (blocks.length >= MAX_BLOCKS) break;
    const text = (child.textContent || '').trim();

    if (child.tagName === 'UL' && child.getAttribute('data-type') === 'taskList') {
      const items = Array.from(child.querySelectorAll('li[data-type="taskItem"]'))
        .map((li) => ({
          text: (li.textContent || '').trim(),
          checked: li.getAttribute('data-checked') === 'true',
        }))
        .filter((item) => item.text && (showCheckedItems || !item.checked));
      if (items.length > 0) blocks.push({ kind: 'checklist', items: items.slice(0, MAX_ITEMS) });
    } else if (child.tagName === 'UL' || child.tagName === 'OL') {
      const items = Array.from(child.children)
        .filter((li) => li.tagName === 'LI' && (li.textContent || '').trim())
        .slice(0, MAX_ITEMS)
        .map((li) => ({ html: sanitiseInlineHtml(li).trim() }));
      if (items.length > 0) {
        blocks.push({ kind: child.tagName === 'OL' ? 'ordered' : 'bullet', items });
      }
    } else if (text) {
      blocks.push({ kind: 'text', html: sanitiseInlineHtml(child).trim() });
    } else if (child.tagName === 'P') {
      blocks.push({ kind: 'text', html: '' });
    }
  }
  return blocks;
}
