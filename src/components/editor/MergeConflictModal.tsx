'use client';

import { useState, useEffect } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import TaskList from '@tiptap/extension-task-list';
import TaskItem from '@tiptap/extension-task-item';
import Underline from '@tiptap/extension-underline';
import Placeholder from '@tiptap/extension-placeholder';
import { Note, useStore } from '@/store/useStore';
import { cn, stripHtml } from '@/lib/utils';
import { AlertTriangle, Smartphone, Server, Check, X, Pin } from 'lucide-react';
import ColorPicker from './ColorPicker';
import FolderSelect from './FolderSelect';

interface MergeConflictModalProps {
  noteId: string;
  onClose: () => void;
}

export default function MergeConflictModal({ noteId, onClose }: MergeConflictModalProps) {
  const note = useStore((s) => s.notes.find((n) => n.id === noteId));
  const resolveConflict = useStore((s) => s.resolveConflict);

  // Local Merged States
  const [mergedTitle, setMergedTitle] = useState('');
  const [mergedFolder, setMergedFolder] = useState('');
  const [mergedColor, setMergedColor] = useState('default');
  const [mergedIsPinned, setMergedIsPinned] = useState(false);

  // Initialize TipTap for merged content editor
  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
        bulletList: {},
        orderedList: {},
        trailingNode: false,
      }),
      TaskList,
      TaskItem.configure({ nested: false }),
      Underline,
      Placeholder.configure({
        placeholder: 'Merge content here…',
      }),
    ],
    content: '',
    immediatelyRender: false,
  });

  // Populate initial values once when the modal opens for this noteId
  useEffect(() => {
    if (!editor) return;
    const initial = useStore.getState().notes.find((n) => n.id === noteId);
    if (!initial) return;
    setMergedTitle(initial.title);
    setMergedFolder(initial.folder);
    setMergedColor(initial.color);
    setMergedIsPinned(initial.isPinned);
    editor.commands.setContent(initial.content);
  }, [noteId, editor]);

  if (!note || !note.conflict) return null;

  const conflict = note.conflict;

  const handleKeepLocal = () => {
    resolveConflict(note.id, 'local');
    onClose();
  };

  const handleKeepRemote = () => {
    resolveConflict(note.id, 'remote');
    onClose();
  };

  const handleAcceptMerged = () => {
    if (!editor) return;
    resolveConflict(note.id, 'merged', {
      title: mergedTitle,
      content: editor.getHTML(),
      folder: mergedFolder,
      color: mergedColor,
      isPinned: mergedIsPinned,
    });
    onClose();
  };

  const formatTimestamp = (ts: number): string => {
    return new Date(ts).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' });
  };

  return (
    <Dialog.Root open onOpenChange={(open) => { if (!open) onClose(); }}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/55 backdrop-blur-md note-editor-overlay" />
        <Dialog.Content 
          className="fixed inset-x-4 top-1/2 -translate-y-1/2 z-50 flex flex-col max-h-[90vh] md:max-w-4xl md:left-1/2 md:-translate-x-1/2 rounded-3xl card-3d menu-surface border border-border/15 p-6 shadow-2xl overflow-y-auto"
          onOpenAutoFocus={(e) => e.preventDefault()}
        >
          <Dialog.Title className="sr-only">Resolve Sync Conflict</Dialog.Title>
          <Dialog.Description className="sr-only">
            Resolve overlapping changes between local and cloud version of note.
          </Dialog.Description>

          {/* Header Warning */}
          <div className="flex items-center gap-3 border-b border-border/10 pb-4 mb-5">
            <div className="bg-amber-500/15 border border-amber-500/35 rounded-xl p-2.5 text-amber-400">
              <AlertTriangle size={20} />
            </div>
            <div>
              <h2 className="text-lg font-bold text-foreground leading-tight">Sync Conflict Detected</h2>
              <p className="text-xs text-muted">
                Overlapping edits were made both locally and in the Nextcloud cloud note.
              </p>
            </div>
          </div>

          {/* Comparison Cards (Local vs Cloud) */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
            {/* Local Version Card */}
            <div className={cn(
              `note-${note.color || 'default'}`,
              "rounded-2xl border border-border/10 p-4 flex flex-col gap-3 relative shadow-inner bg-black/10 dark:bg-black/20"
            )}>
              <div className="flex items-center justify-between border-b border-border/10 pb-2">
                <span className="text-xs font-bold uppercase text-muted flex items-center gap-1.5">
                  <Smartphone size={13} className="text-accent" />
                  Local Note (Device)
                </span>
                <span className="text-[10px] text-muted">{formatTimestamp(note.updatedAt)}</span>
              </div>
              <div className="flex-1 flex flex-col gap-2 min-h-[100px]">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-foreground truncate max-w-[80%]">
                    {note.title || <span className="italic opacity-40">Untitled</span>}
                  </h3>
                  {note.isPinned && <Pin size={12} className="text-accent fill-accent shrink-0" />}
                </div>
                <p className="text-xs text-muted/80 line-clamp-4 leading-relaxed break-words">
                  {stripHtml(note.content) || <span className="italic opacity-40">No content</span>}
                </p>
                <div className="mt-auto flex flex-wrap gap-2 pt-2 border-t border-border/5">
                  {note.folder && (
                    <span className="rounded-full bg-accent/10 px-2 py-0.5 text-[9px] font-semibold text-accent border border-accent/20">
                      {note.folder}
                    </span>
                  )}
                  <span className="rounded-full bg-white/5 px-2 py-0.5 text-[9px] font-semibold text-muted border border-border/10 uppercase">
                    Color: {note.color}
                  </span>
                </div>
              </div>
              <button
                onClick={handleKeepLocal}
                className="w-full mt-2 rounded-xl bg-surface-hover hover:bg-surface-hover/80 text-foreground py-2 text-xs font-semibold transition-all border border-border/10 shadow-sm active:scale-[0.98]"
              >
                Keep Local Version
              </button>
            </div>

            {/* Cloud Version Card */}
            <div className={cn(
              `note-${conflict.remoteColor || 'default'}`,
              "rounded-2xl border border-border/10 p-4 flex flex-col gap-3 relative shadow-inner bg-black/10 dark:bg-black/20"
            )}>
              <div className="flex items-center justify-between border-b border-border/10 pb-2">
                <span className="text-xs font-bold uppercase text-muted flex items-center gap-1.5">
                  <Server size={13} className="text-sky-400" />
                  Cloud Note (Nextcloud)
                </span>
                <span className="text-[10px] text-muted">{formatTimestamp(conflict.remoteUpdatedAt)}</span>
              </div>
              <div className="flex-1 flex flex-col gap-2 min-h-[100px]">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-foreground truncate max-w-[80%]">
                    {conflict.remoteTitle || <span className="italic opacity-40">Untitled</span>}
                  </h3>
                  {conflict.remoteIsPinned && <Pin size={12} className="text-accent fill-accent shrink-0" />}
                </div>
                <p className="text-xs text-muted/80 line-clamp-4 leading-relaxed break-words">
                  {stripHtml(conflict.remoteContent) || <span className="italic opacity-40">No content</span>}
                </p>
                <div className="mt-auto flex flex-wrap gap-2 pt-2 border-t border-border/5">
                  {conflict.remoteFolder && (
                    <span className="rounded-full bg-accent/10 px-2 py-0.5 text-[9px] font-semibold text-accent border border-accent/20">
                      {conflict.remoteFolder}
                    </span>
                  )}
                  <span className="rounded-full bg-white/5 px-2 py-0.5 text-[9px] font-semibold text-muted border border-border/10 uppercase">
                    Color: {conflict.remoteColor}
                  </span>
                </div>
              </div>
              <button
                onClick={handleKeepRemote}
                className="w-full mt-2 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 text-sky-400 py-2 text-xs font-semibold transition-all border border-sky-500/20 shadow-sm active:scale-[0.98]"
              >
                Keep Cloud Version
              </button>
            </div>
          </div>

          {/* Merged Editor Section */}
          <div className="flex flex-col gap-3 border-t border-border/10 pt-4 mb-4">
            <h4 className="text-xs font-bold uppercase text-muted tracking-wider">
              Edit Merged Result
            </h4>

            {/* Editor Container */}
            <div className={cn(
              `note-${mergedColor}`,
              "rounded-2xl border border-border/10 overflow-hidden flex flex-col bg-background/5 p-4 gap-3 shadow-inner"
            )}>
              <input
                type="text"
                value={mergedTitle}
                onChange={(e) => setMergedTitle(e.target.value)}
                placeholder="Merged Title"
                className="w-full bg-transparent text-sm font-bold placeholder:text-muted/40 outline-none border-b border-border/5 pb-2"
              />

              <div className="min-h-[140px] max-h-[200px] overflow-y-auto cursor-text text-sm editor-merge-pane">
                <EditorContent editor={editor} className="tiptap min-h-[120px] outline-none" />
              </div>

              {/* Toolbar controls */}
              <div className="flex items-center justify-between border-t border-border/5 pt-2 flex-wrap gap-2">
                <div className="flex items-center gap-1.5">
                  <FolderSelect value={mergedFolder} onChange={setMergedFolder} />
                  <ColorPicker value={mergedColor} onChange={setMergedColor} />
                  <button
                    onClick={() => setMergedIsPinned((p) => !p)}
                    className={cn(
                      "rounded-xl p-2 transition-all duration-100 active:scale-95 border border-transparent",
                      mergedIsPinned
                        ? "bg-accent/15 text-accent border-accent/20"
                        : "text-muted hover:bg-surface-hover hover:text-foreground"
                    )}
                    title="Toggle pin"
                  >
                    <Pin size={16} className={mergedIsPinned ? 'fill-accent' : ''} />
                  </button>
                </div>

                <div className="text-[10px] text-muted/60">
                  Choose folder, color, and pin state for the final note
                </div>
              </div>
            </div>
          </div>

          {/* Final Action Controls */}
          <div className="flex gap-2 justify-end mt-2 pt-4 border-t border-border/10">
            <button
              onClick={onClose}
              className="rounded-xl px-4 py-2 text-xs font-semibold text-muted hover:text-foreground flex items-center gap-1.5 transition-colors active:scale-95"
            >
              <X size={15} />
              Resolve Later
            </button>
            <button
              onClick={handleAcceptMerged}
              className="rounded-xl bg-accent text-accent-fg px-4 py-2 text-xs font-semibold hover:opacity-90 flex items-center gap-1.5 transition-all shadow-[inset_0_1px_0_rgba(255,255,255,0.2),_0_4px_12px_rgba(0,0,0,0.15)] active:scale-95"
            >
              <Check size={15} />
              Accept Merged Version
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
