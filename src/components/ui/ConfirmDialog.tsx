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
        <Dialog.Content className="dialog-scale-in fixed left-1/2 top-1/2 z-[80] w-[90vw] max-w-[340px] -translate-x-1/2 -translate-y-1/2 rounded-[2.375rem] p-3.5 shadow-2xl menu-surface">
          <Dialog.Title className="px-2.5 pt-2.5 text-xl font-bold tracking-tight mb-1.5">{title}</Dialog.Title>
          <Dialog.Description className="px-2.5 text-[15px] leading-snug text-muted mb-6">{description}</Dialog.Description>
          <div className="flex flex-col-reverse gap-2.5">
            <button
              onClick={() => onOpenChange(false)}
              className="h-12 rounded-full bg-foreground/[0.06] px-4 text-base font-medium hover:bg-foreground/10 transition-colors"
            >
              {t('Cancel')}
            </button>
            <button
              onClick={onConfirm}
              className="h-12 rounded-full bg-[#c62f2f] px-4 text-base font-medium text-white hover:bg-[#b32828] active:scale-[1.02] transition-all"
            >
              {confirmLabel}
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
