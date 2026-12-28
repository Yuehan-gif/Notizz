import React from 'react';
import { clsx, type ClassValue } from 'clsx';
import type { Note } from '@/store/types';

export function cn(...inputs: ClassValue[]) {
  return clsx(inputs);
}

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Strip HTML to plain text, with special handling for TipTap task lists.
 * Task list items are converted to "☐ text" / "☑ text" lines so they
 * get proper line-clamp treatment identical to regular text.
 */
export function stripHtml(html: string): string {
  if (typeof document !== 'undefined') {
    const doc = new DOMParser().parseFromString(html, 'text/html');

    // Convert task list items to readable text lines before extracting
    doc.querySelectorAll('li[data-type="taskItem"]').forEach((li) => {
      const checked = li.getAttribute('data-checked') === 'true';
      const text = (li.textContent || '').trim();
      const prefix = checked ? '☑ ' : '☐ ';
      // Replace the li content with a simple text node + newline
      const textNode = doc.createTextNode(prefix + text + '\n');
      li.replaceWith(textNode);
    });

    // Remove any remaining task list wrappers
    doc.querySelectorAll('ul[data-type="taskList"]').forEach((ul) => {
      const frag = doc.createDocumentFragment();
      while (ul.firstChild) frag.appendChild(ul.firstChild);
      ul.replaceWith(frag);
    });

    // Convert block elements to newlines
    doc.querySelectorAll('p, br, div, h1, h2, h3').forEach((el) => {
      el.insertAdjacentText('afterend', '\n');
    });

    const text = (doc.body.textContent || '')
      .replace(/\n{3,}/g, '\n\n')  // collapse excessive newlines
      .trim();

    return text;
  }
  return html.replace(/<[^>]*>/g, '').trim();
}

export function truncate(str: string, maxLength: number): string {
  if (str.length <= maxLength) return str;
  return str.slice(0, maxLength) + '…';
}

/**
 * Create an abbreviation from a multi-word string by taking the first
 * letter of each word, joined by dots.
 * Example: "Very Long Folder Name" → "V.L.F.N."
 * Single-word strings are returned unchanged.
 */
export function abbreviateText(text: string): string {
  const words = text.trim().split(/\s+/);
  if (words.length <= 1) return text;
  return words.map((w) => w.charAt(0).toUpperCase()).join('.') + '.';
}

/**
 * Escapes regex special characters.
 */
export function escapeRegExp(string: string): string {
  return string.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Extract hashtags from text (words starting with # followed by alphanumeric characters).
 * We search in the title and the stripped html content.
 */
export function extractHashtags(title: string, contentHtml: string): string[] {
  if (!title.includes('#') && !contentHtml.includes('#')) return [];
  const plainText = (title || '') + ' ' + stripHtml(contentHtml || '');
  // Matches words starting with '#' followed by letters, numbers, underscores or dashes.
  // We use standard Unicode character class escape flags in regex.
  const regex = /#([\p{L}\p{N}_-]+)/gu;
  const matches = plainText.matchAll(regex);
  const tags = new Set<string>();
  for (const match of matches) {
    const tag = match[1].toLowerCase();
    // Ignore pure numbers (like #123) and empty strings
    if (tag && isNaN(Number(tag))) {
      tags.add(tag);
    }
  }
  return Array.from(tags);
}

/** Notes are immutable, so what is derived from one can be kept as long as it exists. */
function perNote<T>(compute: (note: Note) => T): (note: Note) => T {
  const cache = new WeakMap<Note, T>();
  return (note) => {
    if (!cache.has(note)) cache.set(note, compute(note));
    return cache.get(note)!;
  };
}

export const noteTags = perNote((note) => extractHashtags(note.title, note.content));

/** Lower-case title and text, for the search */
export const noteSearchText = perNote((note) => `${note.title}\n${stripHtml(note.content)}`.toLowerCase());

/**
 * Highlight matching query strings in plain text.
 */
export function highlightText(text: string, query: string): React.ReactNode {
  if (!query || !query.trim()) return text;
  
  const q = query.trim();
  const parts = text.split(new RegExp(`(${escapeRegExp(q)})`, 'gi'));
  
  const children = parts.map((part, index) =>
    part.toLowerCase() === q.toLowerCase()
      ? React.createElement(
          'span',
          { key: index, className: 'bg-accent/30 text-accent font-semibold rounded px-0.5' },
          part
        )
      : part
  );
  
  return React.createElement(React.Fragment, null, ...children);
}

/**
 * Safe HTML query highlighting: splits HTML by tags first so that
 * search highlights are only injected inside text content nodes.
 */
export function highlightHtml(html: string, query: string): string {
  if (!query || !query.trim()) return html;
  
  const q = escapeRegExp(query.trim());
  const regex = new RegExp(`(<[^>]+>|[^<]+)`, 'g');
  const parts = html.match(regex) || [html];
  
  const highlightedParts = parts.map((part) => {
    if (part.startsWith('<')) {
      return part;
    }
    return part.replace(
      new RegExp(`(${q})`, 'gi'),
      '<mark class="bg-accent/30 text-accent font-semibold rounded px-0.5 bg-blend-normal">$1</mark>'
    );
  });
  
  return highlightedParts.join('');
}


export function vibrate(ms: number) {
  if (typeof navigator !== 'undefined' && 'vibrate' in navigator) navigator.vibrate(ms);
}
