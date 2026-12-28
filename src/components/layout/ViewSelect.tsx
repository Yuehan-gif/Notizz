'use client';

import { Check } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import MorphMenu, { menuRowClass } from '@/components/ui/MorphMenu';
import { useT } from '@/lib/i18n';
import { abbreviateText, cn, noteTags } from '@/lib/utils';
import { useStore } from '@/store/useStore';

/** The title of the page. Tapping it chooses what is shown: all notes, a folder, a tag, the archive or the trash. */
export default function ViewSelect({ className }: { className?: string }) {
  const t = useT();
  const activeView = useStore((s) => s.activeView);
  const setActiveView = useStore((s) => s.setActiveView);
  const useAbbreviations = useStore((s) => s.useAbbreviations);
  // Same order as in the sidebar
  const folders = useStore(useShallow((s) => {
    const all = [...s.folderOrder.filter((f) => s.folders.includes(f)), ...s.folders.filter((f) => !s.folderOrder.includes(f))];
    return [...all.filter((f) => s.pinnedFolders.includes(f)), ...all.filter((f) => !s.pinnedFolders.includes(f))];
  }));
  const tags = useStore(useShallow((s) => (
    s.enableHashtags ? [...new Set(s.notes.filter((n) => !n.isArchived).flatMap(noteTags))].sort() : []
  )));

  const views = [
    { id: 'all', label: t('All notes') },
    ...folders.map((f) => ({ id: f, label: useAbbreviations ? abbreviateText(f) : f })),
    ...tags.map((tag) => ({ id: `tag:${tag}`, label: `#${tag}` })),
    { id: 'archive', label: t('Archive') },
    { id: 'trash', label: t('Trash') },
  ];
  const label = views.find((v) => v.id === activeView)?.label ?? activeView.replace(/^tag:/, '#');

  return (
    <MorphMenu
      label={label}
      texts={views.map((v) => v.label)}
      size="lg"
      plain
      align="left"
      minOpenWidth={200}
      className={className}
      ariaLabel={`${label}, ${t('Choose what to show')}`}
    >
      {({ isOpen, close }) => views.map((view) => (
        <button
          key={view.id}
          type="button"
          tabIndex={isOpen ? 0 : -1}
          onClick={() => {
            setActiveView(view.id);
            close();
          }}
          aria-current={view.id === activeView || undefined}
          className={cn(menuRowClass, 'h-11 pl-4 pr-3.5 text-base', view.id === activeView && 'font-semibold !text-accent')}
        >
          <span className="truncate">{view.label}</span>
          {view.id === activeView && <Check size={18} strokeWidth={2.5} className="shrink-0" />}
        </button>
      ))}
    </MorphMenu>
  );
}
