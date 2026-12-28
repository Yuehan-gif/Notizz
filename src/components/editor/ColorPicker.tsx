'use client';

import * as Popover from '@radix-ui/react-popover';
import { Palette } from 'lucide-react';
import ColorGrid from '@/components/notes/ColorGrid';
import { useT } from '@/lib/i18n';
import { cn } from '@/lib/utils';

interface ColorPickerProps {
  value: string;
  onChange: (color: string) => void;
  className?: string;
}

export default function ColorPicker({ value, onChange, className }: ColorPickerProps) {
  const t = useT();
  return (
    <Popover.Root>
      <Popover.Trigger asChild>
        <button
          className={cn(
            'rounded-xl p-2 text-muted transition-all duration-100 active:scale-95 hover:bg-surface-hover hover:text-foreground',
            className,
          )}
          aria-label={t('Choose color')}
          title={t('Color')}
        >
          <Palette size={17} />
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          className="z-[70] rounded-2xl shadow-xl fade-in menu-surface p-3"
          sideOffset={8}
          collisionPadding={8}
          align="center"
        >
          <ColorGrid value={value} onChange={onChange} />
          <Popover.Arrow className="fill-[var(--glass-border)]" />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
