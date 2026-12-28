'use client';

import { useState, useCallback } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { useT } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import SettingsContent from './SettingsContent';

interface SettingsModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/**
 * Desktop-only settings modal (rendered via Radix Dialog).
 * On mobile, settings are shown as a slide-in panel in AppShell instead.
 */
export default function SettingsModal({ open, onOpenChange }: SettingsModalProps) {
  const t = useT();
  const [isClosing, setIsClosing] = useState(false);

  const animatedClose = useCallback(() => {
    if (isClosing) return;
    setIsClosing(true);
    setTimeout(() => {
      setIsClosing(false);
      onOpenChange(false);
    }, 200);
  }, [isClosing, onOpenChange]);

  return (
    <Dialog.Root open={open} onOpenChange={(o) => { if (!o) animatedClose(); }}>
      <Dialog.Portal>
        <Dialog.Overlay className={cn(
          'fixed inset-0 z-50 bg-black/40 backdrop-blur-sm',
          isClosing ? 'dialog-overlay-closing' : 'dialog-overlay',
        )} />
        <Dialog.Content className={cn(
          'fixed left-1/2 top-1/2 z-50 w-[90vw] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-3xl p-6 shadow-2xl max-h-[85vh] overflow-y-auto bg-background border border-border',
          isClosing ? 'dialog-scale-out' : 'dialog-scale-in',
        )}>
          <Dialog.Title className="sr-only">{t('Settings')}</Dialog.Title>
          <Dialog.Description className="sr-only">{t('App settings')}</Dialog.Description>
          <SettingsContent onClose={animatedClose} />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
