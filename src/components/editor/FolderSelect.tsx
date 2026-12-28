'use client';

import { useState, useRef, useEffect } from 'react';
import { FolderOpen, ChevronDown, Check, Plus } from 'lucide-react';
import { useT } from '@/lib/i18n';
import { useStore } from '@/store/useStore';
import { cn } from '@/lib/utils';

interface FolderSelectProps {
  value: string;
  onChange: (folder: string) => void;
  /** When true, the trigger fills available width */
  expand?: boolean;
  className?: string;
  isMixed?: boolean;
}

/** Truncate folder name for tight spaces */
function truncateFolder(name: string): string {
  if (name.length <= 8) return name;
  return name.slice(0, 8) + '…';
}

export default function FolderSelect({
  value,
  onChange,
  expand,
  className,
  isMixed,
}: FolderSelectProps) {
  const t = useT();
  const folders = useStore((s) => s.folders);
  const addFolder = useStore((s) => s.addFolder);

  const [isCreating, setIsCreating] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [open, setOpen] = useState(false);
  const [isElevated, setIsElevated] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    };
  }, []);

  const setDropdownOpen = (next: boolean) => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    if (next) {
      setIsElevated(true);
      setOpen(true);
    } else {
      setOpen(false);
      // Wait for collapse animation before lowering z-index and resetting create input
      closeTimerRef.current = setTimeout(() => {
        setIsElevated(false);
        setIsCreating(false);
        setNewFolderName('');
        closeTimerRef.current = null;
      }, 220);
    }
  };

  // Close on outside click or Escape
  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (e: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (isCreating) {
          setIsCreating(false);
          setNewFolderName('');
        } else {
          setDropdownOpen(false);
        }
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, isCreating]);

  useEffect(() => {
    if (isCreating && open && inputRef.current) {
      inputRef.current.focus();
    }
  }, [isCreating, open]);

  const handleSelect = (folderValue: string) => {
    onChange(folderValue);
    setDropdownOpen(false);
  };

  const handleCreateFolder = () => {
    const trimmed = newFolderName.trim();
    if (trimmed) {
      addFolder(trimmed);
      onChange(trimmed);
      setDropdownOpen(false);
    }
  };

  const displayText = isMixed ? t('Mixed') : value || t('No folder');
  const renderedLabel = expand ? displayText : truncateFolder(displayText);

  // Exclude the currently displayed option from the list below so it is not duplicated
  const showNoneOption = isMixed || value !== '';
  const otherFolders = isMixed ? folders : folders.filter((f) => f !== value);

  return (
    <div
      ref={containerRef}
      className={cn(
        'relative min-w-0',
        expand ? 'w-full max-w-[220px]' : 'max-w-[140px]',
        isElevated && 'z-40',
        className,
      )}
    >
      {/* Invisible spacer reserves exact closed width & height so layout never shifts */}
      <div
        className="invisible flex w-full items-center justify-between gap-1.5 border border-transparent px-2.5 py-1.5 text-xs font-medium whitespace-nowrap"
        aria-hidden="true"
      >
        <FolderOpen size={14} className="flex-shrink-0" />
        <span className="truncate flex-1 text-left">{renderedLabel}</span>
        <ChevronDown size={12} className="flex-shrink-0" />
      </div>

      {/* Single unified morphing container — same background & border top to bottom */}
      <div
        className={cn(
          'absolute left-0 right-0 top-0 overflow-hidden rounded-xl border border-[var(--menu-border)] bg-[var(--menu-bg)]',
          'transition-[box-shadow] duration-200 ease-[cubic-bezier(0.2,0.8,0.2,1)]',
          open ? 'shadow-xl' : 'shadow-none',
        )}
      >
        {/* Selected folder header (never shrinks like a pressed button) */}
        <button
          type="button"
          onClick={() => setDropdownOpen(!open)}
          aria-expanded={open}
          aria-label={t('Choose folder')}
          title={isMixed ? t('Several folders') : value || t('No folder')}
          className="flex w-full items-center justify-between gap-1.5 px-2.5 py-1.5 text-xs text-foreground outline-none cursor-pointer"
        >
          <FolderOpen size={14} className="flex-shrink-0 text-accent" />
          <span className={cn('truncate text-xs flex-1 text-left font-medium', isMixed && 'italic')}>
            {renderedLabel}
          </span>
          <ChevronDown
            size={12}
            className={cn(
              'flex-shrink-0 text-muted transition-transform duration-200 ease-[cubic-bezier(0.2,0.8,0.2,1)]',
              open && 'rotate-180',
            )}
          />
        </button>

        {/* Smoothly expanding / retracting options panel (excludes selected folder) */}
        <div
          className={cn(
            'grid transition-[grid-template-rows,opacity] duration-200 ease-[cubic-bezier(0.2,0.8,0.2,1)]',
            open ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0 pointer-events-none',
          )}
          aria-hidden={!open}
        >
          <div className="min-h-0 overflow-hidden">
            <div className="max-h-60 overflow-y-auto">
              {showNoneOption && (
                <button
                  type="button"
                  tabIndex={open ? 0 : -1}
                  onClick={() => handleSelect('')}
                  className="flex w-full items-center border-t border-border/30 px-2.5 py-2 text-xs font-medium text-left text-foreground hover:bg-surface-hover transition-colors cursor-pointer"
                >
                  <span className="truncate">{t('No folder')}</span>
                </button>
              )}

              {otherFolders.map((f) => (
                <button
                  key={f}
                  type="button"
                  tabIndex={open ? 0 : -1}
                  onClick={() => handleSelect(f)}
                  className="flex w-full items-center border-t border-border/30 px-2.5 py-2 text-xs font-medium text-left text-foreground hover:bg-surface-hover transition-colors cursor-pointer"
                >
                  <span className="truncate">{f}</span>
                </button>
              ))}

              {/* Create New Folder Row at the bottom */}
              <div className="border-t border-border/30">
                {isCreating ? (
                  <div className="flex items-center gap-1.5 p-1.5">
                    <input
                      ref={inputRef}
                      type="text"
                      value={newFolderName}
                      onChange={(e) => setNewFolderName(e.target.value)}
                      placeholder={t('Folder name')}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          e.stopPropagation();
                          handleCreateFolder();
                        } else if (e.key === 'Escape') {
                          e.preventDefault();
                          e.stopPropagation();
                          setIsCreating(false);
                          setNewFolderName('');
                        }
                      }}
                      className="min-w-0 flex-1 rounded-lg bg-surface border border-accent/40 px-2 py-1 text-xs text-foreground outline-none"
                    />
                    <button
                      type="button"
                      tabIndex={open ? 0 : -1}
                      onClick={handleCreateFolder}
                      className="shrink-0 rounded-lg bg-accent px-1.5 py-1 text-xs font-semibold text-accent-fg hover:opacity-90"
                      aria-label={t('Create folder')}
                    >
                      <Check size={14} />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    tabIndex={open ? 0 : -1}
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setIsCreating(true);
                    }}
                    className="flex w-full items-center gap-1.5 px-2.5 py-2 text-xs font-semibold text-accent hover:bg-accent/10 transition-colors cursor-pointer"
                  >
                    <Plus size={14} className="shrink-0" />
                    <span className="truncate">{t('New folder')}</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
