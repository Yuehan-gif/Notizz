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
            'grid h-11 w-9 sm:w-11 place-items-center rounded-full text-foreground/70 transition-all duration-150 active:scale-110 hover:bg-foreground/5 hover:text-foreground',
            className,
          )}
          aria-label={t('Choose color')}
          title={t('Color')}
        >
          <Palette size={19} />
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          className="z-[70] rounded-3xl shadow-xl fade-in menu-surface p-2"
          sideOffset={8}
          collisionPadding={8}
          align="center"
        >
          <ColorGrid value={value} onChange={onChange} />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
