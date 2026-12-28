'use client';

import { Check } from 'lucide-react';
import { useT } from '@/lib/i18n';
import { cn } from '@/lib/utils';

const COLORS = [
  { key: 'default', label: 'Default', ring: '#8b8b9e' },
  { key: 'coral', label: 'Coral', ring: '#ec5c5c' },
  { key: 'peach', label: 'Peach', ring: '#e98b3c' },
  { key: 'sand', label: 'Sand', ring: '#d1b838' },
  { key: 'mint', label: 'Mint', ring: '#3cbd8c' },
  { key: 'sage', label: 'Sage', ring: '#64b446' },
  { key: 'fog', label: 'Fog', ring: '#508cdc' },
  { key: 'storm', label: 'Storm', ring: '#9664dc' },
] as const;

interface ColorGridProps {
  /** Null when several notes with different colours are selected */
  value: string | null;
  onChange: (color: string) => void;
}

export default function ColorGrid({ value, onChange }: ColorGridProps) {
  const t = useT();
  return (
    <div className="grid grid-cols-4 gap-1">
      {COLORS.map((c) => (
        <button
          key={c.key}
          onClick={() => onChange(c.key)}
          className={cn(
            'group grid h-11 w-11 place-items-center rounded-full',
            `note-${c.key}`,
          )}
          aria-label={t(c.label)}
          aria-pressed={value === c.key}
          title={t(c.label)}
        >
          <span
            className={cn(
              'grid h-9 w-9 place-items-center rounded-full border transition-transform duration-150 group-active:scale-110',
              value === c.key && 'ring-2 ring-accent ring-offset-2 ring-offset-[var(--menu-bg)]',
            )}
            style={{ backgroundColor: 'var(--note-bg)', borderColor: c.ring }}
          >
            {value === c.key && <Check size={16} strokeWidth={2.5} className="text-accent" />}
          </span>
        </button>
      ))}
    </div>
  );
}
