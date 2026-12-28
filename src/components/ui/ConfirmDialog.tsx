'use client';

import * as Dialog from '@radix-ui/react-dialog';
import { useT } from '@/lib/i18n';

interface ConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  confirmLabel: string;
  onConfirm: () => void;
}

/** For steps that cannot be undone. Everything else uses a toast with undo. */
export default function ConfirmDialog({
  open, onOpenChange, title, description, confirmLabel, onConfirm,
}: ConfirmDialogProps) {
  const t = useT();
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="dialog-overlay fixed inset-0 z-[80] bg-black/40 backdrop-blur-sm" />
        <Dialog.Content className="dialog-scale-in fixed left-1/2 top-1/2 z-[80] w-[90vw] max-w-sm -translate-x-1/2 -translate-y-1/2 rounded-2xl p-6 shadow-2xl menu-surface">
          <Dialog.Title className="text-base font-semibold mb-2">{title}</Dialog.Title>
          <Dialog.Description className="text-sm text-muted mb-5">{description}</Dialog.Description>
          <div className="flex justify-end gap-2">
            <button
              onClick={() => onOpenChange(false)}
              className="rounded-xl px-4 py-2 text-sm font-medium text-muted hover:text-foreground hover:bg-surface-hover transition-colors"
            >
              {t('Cancel')}
            </button>
            <button
              onClick={onConfirm}
              className="rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-500 active:scale-95 transition-all shadow-md"
            >
              {confirmLabel}
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
