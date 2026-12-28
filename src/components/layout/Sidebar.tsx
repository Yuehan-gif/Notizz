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
      className="group flex items-center rounded-full"
    >
      {/* Main Folder Button */}
      <button
        onClick={onClick}
        className={cn(
          'flex h-11 flex-1 items-center gap-3 rounded-full px-3.5 text-[15px] font-medium transition-all select-none min-w-0',
          isActive
            ? 'bg-accent/15 text-accent'
            : 'text-foreground hover:bg-surface-hover',
        )}
      >
        <FolderOpen size={18} className="shrink-0" />
        <span className="truncate flex-1 text-left" title={folder}>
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
            className="grid h-11 w-9 shrink-0 place-items-center text-muted transition-all hover:text-foreground active:scale-125"
            aria-label={t('Folder options')}
            title={t('Options')}
          >
            <MoreVertical size={18} />
          </button>
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Content
            className="z-[70] min-w-[180px] rounded-3xl p-1.5 shadow-xl menu-surface fade-in"
            sideOffset={4}
            align="end"
          >
            <button
              onClick={() => {
                setMenuOpen(false);
                onRename();
              }}
              className="flex w-full items-center h-10 gap-3 rounded-full px-3 text-[15px] text-foreground hover:bg-surface-hover transition-colors"
            >
              <Pencil size={17} className="text-muted" /> {t('Rename')}
            </button>
            <button
              onClick={() => {
                setMenuOpen(false);
                onTogglePin();
              }}
              className="flex w-full items-center h-10 gap-3 rounded-full px-3 text-[15px] text-foreground hover:bg-surface-hover transition-colors"
            >
              <Pin size={17} className={isPinned ? 'text-accent fill-accent' : 'text-muted'} />
              {isPinned ? t('Unpin') : t('Pin to top')}
            </button>
            <button
              onClick={() => {
                setMenuOpen(false);
                onMoveUp();
              }}
              disabled={isFirst}
              className="flex w-full items-center h-10 gap-3 rounded-full px-3 text-[15px] text-foreground hover:bg-surface-hover transition-colors disabled:opacity-40"
            >
              <ArrowUp size={17} className="text-muted" /> {t('Move up')}
            </button>
            <button
              onClick={() => {
                setMenuOpen(false);
                onMoveDown();
              }}
              disabled={isLast}
              className="flex w-full items-center h-10 gap-3 rounded-full px-3 text-[15px] text-foreground hover:bg-surface-hover transition-colors disabled:opacity-40"
            >
              <ArrowDown size={17} className="text-muted" /> {t('Move down')}
            </button>
            <button
              onClick={() => {
                setMenuOpen(false);
                onDelete();
              }}
              className="flex w-full items-center h-10 gap-3 rounded-full px-3 text-[15px] text-danger hover:bg-danger/10 transition-colors"
            >
              <Trash2 size={17} /> {t('Delete')}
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
        className="fixed inset-y-0 left-0 z-50 w-64 flex flex-col bg-background border-r border-border md:static md:!transform-none"
        // Closed until AppShell takes over
        style={{ transform: 'translateX(-100%)' }}
      >
        {/* Header — arrow-left on the left, Notizz on the right */}
        <div className="flex top-bar shrink-0 items-center justify-between pl-2 pr-4 md:pl-5">
          <button
            onClick={onClose}
            className="grid h-11 w-11 place-items-center rounded-full hover:bg-surface-hover text-muted hover:text-foreground md:hidden transition-transform active:scale-110 duration-150"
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
                  'flex h-11 w-full items-center gap-3 rounded-full px-3.5 text-[15px] font-medium transition-all active:scale-[0.98]',
                  activeView === item.id
                    ? 'bg-accent/15 text-accent'
                    : 'text-foreground hover:bg-surface-hover',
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
            <div className="flex h-9 items-center justify-between pl-3.5">
              <span className="text-[13px] font-medium text-muted">
                {t('Folders')}
              </span>
              <Dialog.Root open={folderDialogOpen} onOpenChange={setFolderDialogOpen}>
                <Dialog.Trigger asChild>
                  <button
                    className="grid h-9 w-9 place-items-center text-muted hover:text-foreground transition-transform active:scale-125"
                    aria-label={t('Create folder')}
                  >
                    <Plus size={18} />
                  </button>
                </Dialog.Trigger>
                <Dialog.Portal>
                  <Dialog.Overlay className="fixed inset-0 z-[60] bg-black/40 backdrop-blur-sm" />
                  <Dialog.Content className="fixed left-1/2 top-1/2 z-[60] w-[90vw] max-w-sm -translate-x-1/2 -translate-y-1/2 rounded-[1.75rem] p-5 shadow-2xl menu-surface dialog-scale-in">
                    <Dialog.Title className="text-xl font-bold tracking-tight mb-4">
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
                      className="h-12 w-full rounded-full bg-foreground/[0.06] px-4 text-base outline-none placeholder:text-muted"
                    />
                    <div className="mt-4 grid grid-cols-2 gap-2">
                      <Dialog.Close asChild>
                        <button className="h-12 rounded-full bg-foreground/[0.06] px-4 text-[15px] font-medium">
                          {t('Cancel')}
                        </button>
                      </Dialog.Close>
                      <button
                        onClick={handleAddFolder}
                        className="h-12 rounded-full bg-accent px-4 text-[15px] font-medium text-accent-fg hover:opacity-90 active:scale-95 transition-transform duration-100"
                      >
                        {t('Create')}
                      </button>
                    </div>
                  </Dialog.Content>
                </Dialog.Portal>
              </Dialog.Root>
            </div>

            {sortedFolders.length === 0 && (
              <p className="px-3.5 text-sm text-muted">{t('No folders yet')}</p>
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
            <div className="pt-4">
              <div className="flex h-9 items-center justify-between pl-3.5">
                <span className="text-[13px] font-medium text-muted">
                  {t('Tags')}
                </span>
              </div>

              {allTags.length === 0 && (
                <p className="px-3.5 text-sm text-muted">{t('No tags found')}</p>
              )}

              <div className="space-y-1">
                {allTags.map((tag) => {
                  const isActive = activeView === `tag:${tag}`;
                  return (
                    <button
                      key={tag}
                      onClick={() => handleNav(`tag:${tag}`)}
                      className={cn(
                        'flex h-11 w-full items-center gap-3 rounded-full px-3.5 text-[15px] font-medium transition-all select-none active:scale-[0.98]',
                        isActive
                          ? 'bg-accent/15 text-accent'
                          : 'text-foreground hover:bg-surface-hover',
                      )}
                    >
                      <Hash size={18} className="shrink-0" />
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
          <Dialog.Content className="fixed left-1/2 top-1/2 z-[60] w-[90vw] max-w-sm -translate-x-1/2 -translate-y-1/2 rounded-[1.75rem] p-5 shadow-2xl menu-surface dialog-scale-in">
            <Dialog.Title className="text-xl font-bold tracking-tight mb-4">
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
              className="h-12 w-full rounded-full bg-foreground/[0.06] px-4 text-base outline-none placeholder:text-muted"
            />
            <div className="mt-4 grid grid-cols-2 gap-2">
              <button
                onClick={() => { setIsRenaming(false); setManagedFolder(null); }}
                className="h-12 rounded-full bg-foreground/[0.06] px-4 text-[15px] font-medium"
              >
                {t('Cancel')}
              </button>
              <button
                onClick={handleRenameSubmit}
                disabled={!renameValue.trim()}
                className="h-12 rounded-full bg-accent px-4 text-[15px] font-medium text-accent-fg hover:opacity-90 disabled:opacity-50 active:scale-95 transition-transform duration-100"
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
