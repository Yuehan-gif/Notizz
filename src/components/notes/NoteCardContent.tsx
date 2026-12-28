'use client';

import { useMemo } from 'react';
import { AlertTriangle, CheckSquare, Pin, Square } from 'lucide-react';
import { useT } from '@/lib/i18n';
import { parsePreviewBlocks, type PreviewBlock } from '@/lib/notePreview';
import { abbreviateText, cn, highlightHtml, highlightText } from '@/lib/utils';
import { useStore, type Note } from '@/store/useStore';

const MAX_ITEM_CHARS = 40;

function Block({ block, hasTitle, query }: { block: PreviewBlock; hasTitle: boolean; query: string }) {
  if (block.kind === 'checklist') {
    return (
      <ul className="space-y-1 mb-1.5">
        {block.items.map((item, i) => (
          <li key={i} className="flex items-start gap-2 text-sm">
            {item.checked ? (
              <CheckSquare size={14} className="mt-0.5 flex-shrink-0 text-accent" />
            ) : (
              <Square size={14} className="mt-0.5 flex-shrink-0 text-muted" />
            )}
            <span className={cn('leading-snug break-words truncate', item.checked && 'line-through opacity-60')}>
              {highlightText(
                item.text.length > MAX_ITEM_CHARS ? `${item.text.slice(0, MAX_ITEM_CHARS)}…` : item.text,
                query,
              )}
            </span>
          </li>
        ))}
      </ul>
    );
  }

  if (block.kind !== 'text') {
    const Tag = block.kind === 'ordered' ? 'ol' : 'ul';
    return (
      <Tag className="space-y-1 mb-1.5">
        {block.items.map((item, i) => (
          <li key={i} className="flex items-start gap-2 text-sm">
            {block.kind === 'ordered' ? (
              <span className="mt-px w-4 flex-shrink-0 text-right text-xs font-medium text-muted tabular-nums">
                {i + 1}.
              </span>
            ) : (
              <span className="mt-[0.45rem] h-1.5 w-1.5 flex-shrink-0 rounded-full bg-muted" aria-hidden />
            )}
            <span
              className="leading-snug break-words truncate"
              dangerouslySetInnerHTML={{ __html: highlightHtml(item.html, query) }}
            />
          </li>
        ))}
      </Tag>
    );
  }

  if (!block.html) return <div className="h-2" />;
  return (
    <p
      className={cn('text-sm leading-relaxed break-words mb-1', hasTitle ? 'line-clamp-4' : 'line-clamp-6')}
      dangerouslySetInnerHTML={{ __html: highlightHtml(block.html, query) }}
    />
  );
}

/** What a note looks like in the grid, without any interaction. */
export default function NoteCardContent({ note }: { note: Note }) {
  const t = useT();
  const useAbbreviations = useStore((s) => s.useAbbreviations);
  const query = useStore((s) => s.searchQuery);
  const showFolder = useStore((s) => s.activeView === 'all' || s.activeView === 'archive');

  const blocks = useMemo(
    () => parsePreviewBlocks(note.content, note.showCheckedItems),
    [note.content, note.showCheckedItems],
  );
  const hasTitle = !!note.title;

  return (
    <div className="flex flex-col flex-1 min-h-0 min-w-0">
      {note.conflict && (
        <div className="mb-2 flex items-center gap-1 rounded-lg bg-amber-500/15 border border-amber-500/25 px-2 py-0.5 text-xs font-semibold text-foreground self-start z-10">
          <AlertTriangle size={10} />
          {t('Sync conflict')}
        </div>
      )}

      {note.isPinned && !hasTitle && (
        <div className="absolute right-4 top-4">
          <Pin size={12} className="text-accent fill-accent" />
        </div>
      )}

      {hasTitle && (
        <div className="flex items-start gap-1.5 mb-1.5">
          <h3 className="text-base font-bold leading-snug break-words flex-1 min-w-0 line-clamp-2" title={note.title}>
            {highlightText(useAbbreviations ? abbreviateText(note.title) : note.title, query)}
          </h3>
          {note.isPinned && <Pin size={12} className="text-accent fill-accent mt-1 shrink-0" />}
        </div>
      )}

      {blocks.length > 0 && (
        <div className={cn('overflow-hidden', hasTitle ? 'max-h-[7rem]' : 'max-h-[9.5rem]')}>
          {blocks.map((block, i) => (
            <Block key={i} block={block} hasTitle={hasTitle} query={query} />
          ))}
        </div>
      )}

      {!hasTitle && blocks.length === 0 && <p className="text-sm text-muted">{t('Empty note')}</p>}

      {note.folder && showFolder && (
        <div className="mt-auto pt-2.5 -ml-1 flex">
          <span
            className="inline-block max-w-full truncate rounded-full bg-foreground/[0.07] px-2.5 text-xs font-medium leading-6 text-foreground/75"
            title={note.folder}
          >
            {useAbbreviations ? abbreviateText(note.folder) : note.folder}
          </span>
        </div>
      )}
    </div>
  );
}
