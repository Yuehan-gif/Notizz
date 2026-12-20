'use client';

import * as Popover from '@radix-ui/react-popover';
import { Palette, Check } from 'lucide-react';
import { cn } from '@/lib/utils';

const COLORS = [
  { key: 'default', label: 'Default' },
  { key: 'coral', label: 'Coral' },
  { key: 'peach', label: 'Peach' },
  { key: 'sand', label: 'Sand' },
  { key: 'mint', label: 'Mint' },
  { key: 'sage', label: 'Sage' },
  { key: 'fog', label: 'Fog' },
  { key: 'storm', label: 'Storm' },
];

const PREVIEW_COLORS: Record<string, string> = {
  default: '#8b8b9e',
  coral: '#ec5c5c',
  peach: '#e98b3c',
  sand: '#d1b838',
  mint: '#3cbd8c',
  sage: '#64b446',
  fog: '#508cdc',
  storm: '#9664dc',
};

interface ColorPickerProps {
  value: string;
  onChange: (color: string) => void;
  className?: string;
}

export default function ColorPicker({ value, onChange, className }: ColorPickerProps) {
  return (
    <Popover.Root>
      <Popover.Trigger asChild>
        <button
          className={cn(
            'rounded-xl p-2 text-muted transition-all duration-100 active:scale-95 hover:bg-surface-hover hover:text-foreground',
            className,
          )}
          aria-label="Pick note color"
          title="Note color"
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
          <div className="grid grid-cols-4 gap-2">
            {COLORS.map((c) => (
              <button
                key={c.key}
                onClick={() => onChange(c.key)}
                className={cn(
                  'h-9 w-9 rounded-full border-2 transition-transform hover:scale-110 shadow-md flex items-center justify-center relative',
                  `note-${c.key}`,
                  value === c.key
                    ? 'ring-2 ring-white scale-105 z-10'
                    : 'opacity-85 hover:opacity-100',
                )}
                style={{
                  backgroundColor: 'var(--note-bg)',
                  borderColor: PREVIEW_COLORS[c.key],
                }}
                aria-label={c.label}
                title={c.label}
              >
                {value === c.key && (
                  <Check size={14} className="text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.6)]" />
                )}
              </button>
            ))}
          </div>
          <Popover.Arrow className="fill-[var(--glass-border)]" />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
