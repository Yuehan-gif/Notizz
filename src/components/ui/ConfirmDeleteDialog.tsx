'use client';

import * as Dialog from '@radix-ui/react-dialog';

interface ConfirmDeleteDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  count?: number;
  onConfirm: () => void;
}

export default function ConfirmDeleteDialog({
  open,
  onOpenChange,
  count = 1,
  onConfirm,
}: ConfirmDeleteDialogProps) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[80] bg-black/40 backdrop-blur-sm dialog-overlay" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-[80] w-[90vw] max-w-sm -translate-x-1/2 -translate-y-1/2 rounded-2xl p-6 shadow-2xl dialog-scale-in menu-surface">
          <Dialog.Title className="text-base font-semibold mb-2">
            {count === 1 ? 'Delete note?' : `Delete ${count} notes?`}
          </Dialog.Title>
          <Dialog.Description className="text-sm text-muted mb-5">
            {count === 1
              ? 'Are you sure you want to delete this note?'
              : `Are you sure you want to delete these ${count} selected notes?`}
          </Dialog.Description>
          <div className="flex justify-end gap-2">
            <button
              onClick={() => onOpenChange(false)}
              className="rounded-xl px-4 py-2 text-sm font-medium text-muted hover:text-foreground hover:bg-surface-hover transition-colors"
            >
              Cancel
            </button>
            <button
              onClick={onConfirm}
              className="rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-500 active:scale-95 transition-all shadow-md"
            >
              Delete
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
