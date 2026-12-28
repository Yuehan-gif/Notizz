'use client';

import { useState, useMemo, type Ref } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { showToast } from '@/components/ui/Toast';
import { useT } from '@/lib/i18n';
import { useStore } from '@/store/useStore';
import {
  Inbox, Archive, FolderOpen, Plus, Trash2, Pencil, Pin, ArrowLeft, Hash, MoreVertical, ArrowUp, ArrowDown,
} from 'lucide-react';
import * as Dialog from '@radix-ui/react-dialog';
import * as Popover from '@radix-ui/react-popover';
import {
  DndContext,
  closestCenter,
  PointerSensor,
  TouchSensor,
  useSensor,
  useSensors,
  DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  verticalListSortingStrategy,
  useSortable,
  arrayMove,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { cn, abbreviateText, noteTags } from '@/lib/utils';

interface SidebarProps {
  /** AppShell moves the panel on phones */
  panelRef: Ref<HTMLElement>;
  onClose: () => void;
}

interface SortableFolderItemProps {
  folder: string;
  isActive: boolean;
  isPinned: boolean;
  isFirst: boolean;
  isLast: boolean;
  useAbbreviations: boolean;
  onClick: () => void;
  onRename: () => void;
  onTogglePin: () => void;
  onDelete: () => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
}

function SortableFolderItem({
  folder,
  isActive,
  isPinned,
  isFirst,
  isLast,
  useAbbreviations,
  onClick,
  onRename,
  onTogglePin,
  onDelete,
  onMoveUp,
  onMoveDown,
}: SortableFolderItemProps) {
  const t = useT();
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: folder });

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
    zIndex: isDragging ? 20 : 'auto',
  };

  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <div
      ref={setNodeRef}
      style={{ ...style, touchAction: 'none' }}
      {...attributes}
      {...listeners}
      className="group flex items-center gap-0.5 rounded-xl py-0.5 px-0.5"
    >
      {/* Main Folder Button */}
      <button
        onClick={onClick}
        className={cn(
          'flex flex-1 items-center gap-2.5 rounded-xl px-2.5 py-2 text-sm font-medium transition-all select-none min-w-0',
          isActive
            ? 'bg-accent/15 text-accent shadow-[inset_0_1px_0_rgba(255,255,255,0.1),_0_2px_4px_rgba(0,0,0,0.15)] border border-accent/20 font-semibold'
            : 'text-muted border border-transparent hover:bg-surface-hover hover:text-foreground',
        )}
      >
        <FolderOpen size={16} className="shrink-0 text-accent" />
        <span className="truncate flex-1 text-left max-w-[120px] text-xs font-semibold" title={folder}>
          {useAbbreviations && folder.includes(' ') && folder.length > 16
            ? abbreviateText(folder)
            : folder}
        </span>
        {isPinned && <Pin size={11} className="text-accent/70 fill-accent/70 shrink-0 ml-auto" />}
      </button>

      {/* 3-Dot Menu */}
      <Popover.Root open={menuOpen} onOpenChange={setMenuOpen}>
        <Popover.Trigger asChild>
          <button
            onClick={(e) => {
              e.stopPropagation();
            }}
            className="rounded-lg p-1.5 text-muted opacity-60 group-hover:opacity-100 hover:bg-surface-hover hover:text-foreground transition-all shrink-0 active:scale-95"
            aria-label={t('Folder options')}
            title={t('Options')}
          >
            <MoreVertical size={15} />
          </button>
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Content
            className="z-[70] min-w-[140px] rounded-xl p-1 shadow-xl menu-surface border border-border/30"
            sideOffset={4}
            align="end"
          >
            <button
              onClick={() => {
                setMenuOpen(false);
                onRename();
              }}
              className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-xs text-foreground hover:bg-surface-hover transition-colors font-medium"
            >
              <Pencil size={14} className="text-muted" /> {t('Rename')}
            </button>
            <button
              onClick={() => {
                setMenuOpen(false);
                onTogglePin();
              }}
              className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-xs text-foreground hover:bg-surface-hover transition-colors font-medium"
            >
              <Pin size={14} className={isPinned ? 'text-accent fill-accent' : 'text-muted'} />
              {isPinned ? t('Unpin') : t('Pin to top')}
            </button>
            <button
              onClick={() => {
                setMenuOpen(false);
                onMoveUp();
              }}
              disabled={isFirst}
              className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-xs text-foreground hover:bg-surface-hover transition-colors font-medium disabled:opacity-40"
            >
              <ArrowUp size={14} className="text-muted" /> {t('Move up')}
            </button>
            <button
              onClick={() => {
                setMenuOpen(false);
                onMoveDown();
              }}
              disabled={isLast}
              className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-xs text-foreground hover:bg-surface-hover transition-colors font-medium disabled:opacity-40"
            >
              <ArrowDown size={14} className="text-muted" /> {t('Move down')}
            </button>
            <button
              onClick={() => {
                setMenuOpen(false);
                onDelete();
              }}
              className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-xs text-red-400 hover:bg-red-500/10 transition-colors font-medium"
            >
              <Trash2 size={14} /> {t('Delete')}
            </button>
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
    </div>
  );
}

export default function Sidebar({ panelRef, onClose }: SidebarProps) {
  const t = useT();
  const activeView = useStore((s) => s.activeView);
  const folders = useStore((s) => s.folders);
  const folderOrder = useStore((s) => s.folderOrder);
  const pinnedFolders = useStore((s) => s.pinnedFolders);
  const setActiveView = useStore((s) => s.setActiveView);
  const addFolder = useStore((s) => s.addFolder);
  const removeFolder = useStore((s) => s.removeFolder);
  const renameFolder = useStore((s) => s.renameFolder);
  const reorderFolders = useStore((s) => s.reorderFolders);
  const toggleFolderPin = useStore((s) => s.toggleFolderPin);
  const useAbbreviations = useStore((s) => s.useAbbreviations);
  const trashCount = useStore((s) => s.trash.length);
  const enableHashtags = useStore((s) => s.enableHashtags);

  const [folderDialogOpen, setFolderDialogOpen] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');

  // Folder rename modal state
  const [managedFolder, setManagedFolder] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [isRenaming, setIsRenaming] = useState(false);

  // dnd-kit sensors: PointerSensor + TouchSensor with activation distance
  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 5,
      },
    }),
    useSensor(TouchSensor, {
      activationConstraint: {
        delay: 300,
        tolerance: 5,
      },
    }),
  );

  // Derive sorted folder list: pinned first, then by folderOrder
  const sortedFolders = useMemo(() => {
    const ordered = folderOrder.length > 0
      ? folderOrder.filter((f) => folders.includes(f))
      : folders;

    const remaining = folders.filter((f) => !ordered.includes(f));
    const all = [...ordered, ...remaining];

    const pinned = all.filter((f) => pinnedFolders.includes(f));
    const unpinned = all.filter((f) => !pinnedFolders.includes(f));
    return [...pinned, ...unpinned];
  }, [folders, folderOrder, pinnedFolders]);

  // Shallow comparison: editing a note only re-renders the sidebar if its tags changed
  const allTags = useStore(
    useShallow((s) =>
      s.enableHashtags
        ? [...new Set(s.notes.filter((n) => !n.isArchived).flatMap(noteTags))].sort()
        : [],
    ),
  );

  const handleDeleteFolder = (name: string) => {
    const removed = removeFolder(name);
    showToast({
      message: t('Folder “{name}” deleted. Its notes are kept.', { name }),
      action: { label: t('Undo'), onClick: () => useStore.getState().undoRemoveFolder(removed) },
      durationMs: 6000,
    });
  };

  const handleNav = (view: string) => {
    setActiveView(view);
    onClose();
  };

  const handleAddFolder = () => {
    const trimmed = newFolderName.trim().slice(0, 25);
    if (trimmed) {
      addFolder(trimmed);
      setNewFolderName('');
      setFolderDialogOpen(false);
    }
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (over && active.id !== over.id) {
      const oldIndex = sortedFolders.indexOf(String(active.id));
      const newIndex = sortedFolders.indexOf(String(over.id));
      if (oldIndex !== -1 && newIndex !== -1) {
        const newOrder = arrayMove(sortedFolders, oldIndex, newIndex);
        reorderFolders(newOrder);
      }
    }
  };

  const handleMoveUp = (folderIndex: number) => {
    if (folderIndex > 0) {
      const newOrder = arrayMove(sortedFolders, folderIndex, folderIndex - 1);
      reorderFolders(newOrder);
    }
  };

  const handleMoveDown = (folderIndex: number) => {
    if (folderIndex < sortedFolders.length - 1) {
      const newOrder = arrayMove(sortedFolders, folderIndex, folderIndex + 1);
      reorderFolders(newOrder);
    }
  };

  const handleRenameSubmit = () => {
    const trimmed = renameValue.trim().slice(0, 25);
    if (managedFolder && trimmed && trimmed !== managedFolder) {
      renameFolder(managedFolder, trimmed);
    }
    setIsRenaming(false);
    setManagedFolder(null);
  };

  const navItems = [
    { id: 'all', label: t('All notes'), icon: Inbox },
    { id: 'archive', label: t('Archive'), icon: Archive },
    { id: 'trash', label: t('Trash'), icon: Trash2, count: trashCount },
  ];

  return (
    <>
      {/* Sidebar panel */}
      <aside
        ref={panelRef}
        className="fixed inset-y-0 left-0 z-50 w-64 flex flex-col glass-heavy border-y-0 border-l-0 shadow-2xl md:static md:!transform-none md:shadow-none md:border-r md:border-border/10 md:bg-background/25"
        // Closed until AppShell takes over
        style={{ transform: 'translateX(-100%)' }}
      >
        {/* Header — arrow-left on the left, Notizz on the right */}
        <div className="flex top-bar shrink-0 items-center justify-between px-4 border-b border-border/10">
          <button
            onClick={onClose}
            className="rounded-xl p-1.5 hover:bg-surface-hover text-muted hover:text-foreground md:hidden transition-transform active:scale-95 duration-100"
            aria-label={t('Close menu')}
          >
            <ArrowLeft size={20} />
          </button>
          <span className="text-xl font-bold tracking-wider uppercase">
            <span className="text-accent">N</span>otizz
          </span>
        </div>

        {/* Navigation with overscroll-y-contain to prevent browser pull-to-refresh */}
        <nav className="flex-1 overflow-y-auto overscroll-y-contain px-2 pt-3 pb-[calc(0.75rem+var(--safe-bottom))] space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                onClick={() => handleNav(item.id)}
                className={cn(
                  'flex w-full items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-all active:scale-[0.98]',
                  activeView === item.id
                    ? 'bg-accent/15 text-accent shadow-[inset_0_1px_0_rgba(255,255,255,0.1),_0_2px_4px_rgba(0,0,0,0.15)] border border-accent/20 font-semibold'
                    : 'text-muted border border-transparent hover:bg-surface-hover hover:text-foreground',
                )}
              >
                <Icon size={18} />
                <span className="flex-1 text-left">{item.label}</span>
                {!!item.count && <span className="text-xs tabular-nums opacity-70">{item.count}</span>}
              </button>
            );
          })}

          {/* Folders section */}
          <div className="pt-4">
            <div className="flex items-center justify-between px-3 pb-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted">
                {t('Folders')}
              </span>
              <Dialog.Root open={folderDialogOpen} onOpenChange={setFolderDialogOpen}>
                <Dialog.Trigger asChild>
                  <button
                    className="rounded-xl p-1 text-muted hover:bg-surface-hover hover:text-foreground transition-transform active:scale-90"
                    aria-label={t('Create folder')}
                  >
                    <Plus size={16} />
                  </button>
                </Dialog.Trigger>
                <Dialog.Portal>
                  <Dialog.Overlay className="fixed inset-0 z-[60] bg-black/40 backdrop-blur-sm" />
                  <Dialog.Content className="fixed left-1/2 top-1/2 z-[60] w-[90vw] max-w-sm -translate-x-1/2 -translate-y-1/2 rounded-2xl p-6 shadow-2xl menu-surface">
                    <Dialog.Title className="text-base font-semibold mb-4">
                      {t('New folder')}
                    </Dialog.Title>
                    <Dialog.Description className="sr-only">{t('Create a folder for your notes')}</Dialog.Description>
                    <input
                      autoFocus
                      maxLength={25}
                      value={newFolderName}
                      onChange={(e) => setNewFolderName(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && handleAddFolder()}
                      placeholder={t('Name (up to 25 characters)')}
                      className="w-full rounded-xl border border-border bg-black/10 dark:bg-black/20 px-3 py-2 text-sm outline-none focus:border-accent focus:ring-1 focus:ring-accent/30 shadow-[inset_0_1px_3px_rgba(0,0,0,0.1)]"
                    />
                    <div className="mt-4 flex justify-end gap-2">
                      <Dialog.Close asChild>
                        <button className="rounded-xl px-4 py-2 text-sm text-muted hover:text-foreground">
                          {t('Cancel')}
                        </button>
                      </Dialog.Close>
                      <button
                        onClick={handleAddFolder}
                        className="rounded-xl bg-accent px-4 py-2 text-sm font-medium text-accent-fg hover:opacity-90 active:scale-95 transition-transform duration-100 shadow-[inset_0_1px_0_rgba(255,255,255,0.2),_0_2px_4px_rgba(0,0,0,0.15)]"
                      >
                        {t('Create')}
                      </button>
                    </div>
                  </Dialog.Content>
                </Dialog.Portal>
              </Dialog.Root>
            </div>

            {sortedFolders.length === 0 && (
              <p className="px-3 text-xs text-muted/60">{t('No folders yet')}</p>
            )}

            {/* Drag and Drop Folder List */}
            <DndContext
              sensors={sensors}
              collisionDetection={closestCenter}
              onDragEnd={handleDragEnd}
            >
              <SortableContext
                items={sortedFolders}
                strategy={verticalListSortingStrategy}
              >
                <div className="space-y-0.5">
                  {sortedFolders.map((folder, idx) => (
                    <SortableFolderItem
                      key={folder}
                      folder={folder}
                      isActive={activeView === folder}
                      isPinned={pinnedFolders.includes(folder)}
                      isFirst={idx === 0}
                      isLast={idx === sortedFolders.length - 1}
                      useAbbreviations={useAbbreviations}
                      onClick={() => {
                        setActiveView(folder);
                        onClose();
                      }}
                      onRename={() => {
                        setManagedFolder(folder);
                        setRenameValue(folder);
                        setIsRenaming(true);
                      }}
                      onTogglePin={() => toggleFolderPin(folder)}
                      onDelete={() => handleDeleteFolder(folder)}
                      onMoveUp={() => handleMoveUp(idx)}
                      onMoveDown={() => handleMoveDown(idx)}
                    />
                  ))}
                </div>
              </SortableContext>
            </DndContext>
          </div>

          {/* Tags section */}
          {enableHashtags && (
            <div className="pt-4 border-t border-border/10 mt-4">
              <div className="flex items-center justify-between px-3 pb-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-muted">
                  {t('Tags')}
                </span>
              </div>

              {allTags.length === 0 && (
                <p className="px-3 text-xs text-muted/60">{t('No tags found')}</p>
              )}

              <div className="space-y-1">
                {allTags.map((tag) => {
                  const isActive = activeView === `tag:${tag}`;
                  return (
                    <button
                      key={tag}
                      onClick={() => handleNav(`tag:${tag}`)}
                      className={cn(
                        'flex w-full items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-all select-none active:scale-[0.98]',
                        isActive
                          ? 'bg-accent/15 text-accent shadow-[inset_0_1px_0_rgba(255,255,255,0.1),_0_2px_4px_rgba(0,0,0,0.15)] border border-accent/20'
                          : 'text-muted border border-transparent hover:bg-surface-hover hover:text-foreground',
                      )}
                    >
                      <Hash size={18} className={isActive ? 'text-accent' : 'text-muted'} />
                      <span className="truncate flex-1 text-left" title={tag}>
                        {tag}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </nav>
      </aside>

      {/* Rename Dialog */}
      <Dialog.Root open={isRenaming} onOpenChange={(open) => { if (!open) { setIsRenaming(false); setManagedFolder(null); } }}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-[60] bg-black/40 backdrop-blur-sm" />
          <Dialog.Content className="fixed left-1/2 top-1/2 z-[60] w-[90vw] max-w-sm -translate-x-1/2 -translate-y-1/2 rounded-2xl p-6 shadow-2xl menu-surface">
            <Dialog.Title className="text-base font-semibold mb-4">
              {t('Rename folder')}
            </Dialog.Title>
            <Dialog.Description className="sr-only">{t('Rename the selected folder')}</Dialog.Description>
            <input
              autoFocus
              maxLength={25}
              value={renameValue}
              onChange={(e) => setRenameValue(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleRenameSubmit()}
              placeholder={t('New name (up to 25 characters)')}
              className="w-full rounded-xl border border-border bg-black/10 dark:bg-black/20 px-3 py-2 text-sm outline-none focus:border-accent focus:ring-1 focus:ring-accent/30 shadow-[inset_0_1px_3px_rgba(0,0,0,0.1)]"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                onClick={() => { setIsRenaming(false); setManagedFolder(null); }}
                className="rounded-xl px-4 py-2 text-sm text-muted hover:text-foreground"
              >
                {t('Cancel')}
              </button>
              <button
                onClick={handleRenameSubmit}
                disabled={!renameValue.trim()}
                className="rounded-xl bg-accent px-4 py-2 text-sm font-medium text-accent-fg hover:opacity-90 disabled:opacity-50 active:scale-95 transition-transform duration-100 shadow-[inset_0_1px_0_rgba(255,255,255,0.2),_0_2px_4px_rgba(0,0,0,0.15)]"
              >
                {t('Rename')}
              </button>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  );
}
