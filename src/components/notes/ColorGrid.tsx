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
    <div className="grid grid-cols-4 gap-2">
      {COLORS.map((c) => (
        <button
          key={c.key}
          onClick={() => onChange(c.key)}
          className={cn(
            'h-9 w-9 rounded-full border-2 transition-transform hover:scale-110 shadow-md flex items-center justify-center relative',
            `note-${c.key}`,
            value === c.key ? 'ring-2 ring-white scale-105 z-10' : 'opacity-85 hover:opacity-100',
          )}
          style={{ backgroundColor: 'var(--note-bg)', borderColor: c.ring }}
          aria-label={t(c.label)}
          aria-pressed={value === c.key}
          title={t(c.label)}
        >
          {value === c.key && (
            <Check size={14} className="text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.6)]" />
          )}
        </button>
      ))}
    </div>
  );
}
