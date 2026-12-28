'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, FolderOpen, Plus } from 'lucide-react';
import MorphMenu, { menuRowClass } from '@/components/ui/MorphMenu';
import { useT } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { useStore } from '@/store/useStore';

interface FolderSelectProps {
  value: string;
  onChange: (folder: string) => void;
  className?: string;
  isMixed?: boolean;
}

const rowClass = cn(menuRowClass, 'h-10 pl-3 pr-2.5 text-sm');

export default function FolderSelect({ value, onChange, className, isMixed }: FolderSelectProps) {
  const t = useT();
  const folders = useStore((s) => s.folders);
  const addFolder = useStore((s) => s.addFolder);

  const [isCreating, setIsCreating] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isCreating) inputRef.current?.focus();
  }, [isCreating]);

  const stopCreating = useCallback(() => {
    setIsCreating(false);
    setNewFolderName('');
  }, []);

  const label = isMixed ? t('Mixed') : value || t('No folder');

  return (
    <MorphMenu
      label={label}
      icon={FolderOpen}
      texts={[t('No folder'), t('New folder'), ...folders]}
      size="sm"
      align="left"
      minOpenWidth={150}
      className={className}
      labelClassName={isMixed ? 'italic' : undefined}
      ariaLabel={t('Choose folder')}
      title={isMixed ? t('Several folders') : label}
      onClosed={stopCreating}
    >
      {({ isOpen, close }) => {
        const tabIndex = isOpen ? 0 : -1;
        const select = (folder: string) => {
          onChange(folder);
          close();
        };
        const create = () => {
          const name = newFolderName.trim();
          if (!name) return;
          addFolder(name);
          select(name);
        };
        const isCurrent = (folder: string) => !isMixed && value === folder;
        const row = (folder: string, name: string) => (
          <button
            key={folder}
            type="button"
            tabIndex={tabIndex}
            onClick={() => select(folder)}
            aria-current={isCurrent(folder) || undefined}
            className={cn(rowClass, isCurrent(folder) && 'font-medium !text-accent')}
          >
            <span className="truncate">{name}</span>
            {isCurrent(folder) && <Check size={14} strokeWidth={2.5} className="shrink-0" />}
          </button>
        );
        return (
          <>
            {row('', t('No folder'))}
            {folders.map((f) => row(f, f))}

            {isCreating ? (
              <div className="flex items-center gap-1.5 border-t border-border p-1.5">
                <input
                  ref={inputRef}
                  type="text"
                  value={newFolderName}
                  onChange={(e) => setNewFolderName(e.target.value)}
                  placeholder={t('Folder name')}
                  onKeyDown={(e) => {
                    if (e.key !== 'Enter' && e.key !== 'Escape') return;
                    e.preventDefault();
                    e.stopPropagation();
                    if (e.key === 'Enter') create();
                    else stopCreating();
                  }}
                  className="min-w-0 flex-1 rounded-lg bg-surface border border-accent/40 px-2 py-1 text-xs text-foreground outline-none"
                />
                <button
                  type="button"
                  tabIndex={tabIndex}
                  onClick={create}
                  className="shrink-0 rounded-lg bg-accent px-1.5 py-1 text-xs font-semibold text-accent-fg hover:opacity-90"
                  aria-label={t('Create folder')}
                >
                  <Check size={14} />
                </button>
              </div>
            ) : (
              <button
                type="button"
                tabIndex={tabIndex}
                onClick={() => setIsCreating(true)}
                className="flex h-10 w-full items-center gap-1.5 border-t border-border px-3 text-sm text-foreground hover:bg-surface-hover transition-colors cursor-pointer"
              >
                <Plus size={14} className="shrink-0" />
                <span className="truncate">{t('New folder')}</span>
              </button>
            )}
          </>
        );
      }}
    </MorphMenu>
  );
}
