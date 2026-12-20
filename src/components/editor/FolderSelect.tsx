'use client';

import { useState } from 'react';
import * as Select from '@radix-ui/react-select';
import { FolderOpen, ChevronDown, Check, Plus } from 'lucide-react';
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
  if (!name) return 'None';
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
  const folders = useStore((s) => s.folders);
  const addFolder = useStore((s) => s.addFolder);

  const [isCreating, setIsCreating] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [open, setOpen] = useState(false);

  const handleCreateFolder = () => {
    const trimmed = newFolderName.trim();
    if (trimmed) {
      addFolder(trimmed);
      onChange(trimmed);
      setNewFolderName('');
      setIsCreating(false);
      setOpen(false);
    }
  };

  const displayText = isMixed
    ? 'Mixed'
    : value || 'None';

  return (
    <Select.Root
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (!o) {
          setIsCreating(false);
          setNewFolderName('');
        }
      }}
      value={isMixed ? '__mixed__' : value || '__none__'}
      onValueChange={(v) => {
        if (v === '__create__') return;
        onChange(v === '__none__' ? '' : v);
      }}
    >
      <Select.Trigger
        className={cn(
          'inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs text-muted transition-all duration-100 active:scale-95 hover:bg-surface-hover hover:text-foreground outline-none border border-border/20 bg-surface-hover/30',
          expand ? 'w-full max-w-[220px] justify-between' : 'max-w-[140px]',
          className,
        )}
        aria-label="Select folder"
        title={isMixed ? 'Multiple folders' : value || 'No folder'}
      >
        <FolderOpen size={14} className="flex-shrink-0 text-accent" />
        <span className="truncate text-xs flex-1 text-left font-medium">
          {expand ? displayText : truncateFolder(displayText)}
        </span>
        <ChevronDown size={12} className="flex-shrink-0 opacity-70" />
      </Select.Trigger>

      <Select.Portal>
        <Select.Content
          className="z-[70] min-w-[180px] overflow-hidden rounded-2xl shadow-xl dialog-scale-in menu-surface border border-border/30"
          position="popper"
          sideOffset={8}
        >
          <Select.Viewport className="p-1 space-y-0.5">
            {isMixed && (
              <Select.Item
                value="__mixed__"
                disabled
                className="flex items-center gap-2 rounded-xl px-3 py-2 text-xs text-muted italic outline-none"
              >
                <Select.ItemText>Mixed folders</Select.ItemText>
              </Select.Item>
            )}

            <Select.Item
              value="__none__"
              className="flex cursor-pointer items-center gap-2 rounded-xl px-3 py-2 text-xs outline-none hover:bg-surface-hover data-[highlighted]:bg-surface-hover font-medium"
            >
              <Select.ItemText>None</Select.ItemText>
              <Select.ItemIndicator>
                <Check size={14} className="text-accent" />
              </Select.ItemIndicator>
            </Select.Item>

            {folders.map((f) => (
              <Select.Item
                key={f}
                value={f}
                className="flex cursor-pointer items-center gap-2 rounded-xl px-3 py-2 text-xs outline-none hover:bg-surface-hover data-[highlighted]:bg-surface-hover font-medium"
              >
                <Select.ItemText>{f}</Select.ItemText>
                <Select.ItemIndicator>
                  <Check size={14} className="text-accent" />
                </Select.ItemIndicator>
              </Select.Item>
            ))}

            {/* Create New Folder Row at the bottom */}
            <div className="border-t border-border/20 pt-1 mt-1">
              {isCreating ? (
                <div className="flex items-center gap-1.5 px-2 py-1">
                  <input
                    type="text"
                    autoFocus
                    value={newFolderName}
                    onChange={(e) => setNewFolderName(e.target.value)}
                    placeholder="Folder name..."
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        e.stopPropagation();
                        handleCreateFolder();
                      } else if (e.key === 'Escape') {
                        setIsCreating(false);
                      }
                    }}
                    className="w-full rounded-xl bg-surface border border-accent/40 px-2.5 py-1 text-xs text-foreground outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleCreateFolder}
                    className="shrink-0 rounded-xl bg-accent px-2 py-1 text-xs font-semibold text-accent-fg hover:opacity-90 active:scale-95"
                  >
                    <Check size={14} />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setIsCreating(true);
                  }}
                  className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-accent hover:bg-accent/10 transition-colors"
                >
                  <Plus size={14} />
                  New Folder
                </button>
              )}
            </div>
          </Select.Viewport>
        </Select.Content>
      </Select.Portal>
    </Select.Root>
  );
}

