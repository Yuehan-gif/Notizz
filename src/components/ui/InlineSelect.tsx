'use client';

import { cn } from '@/lib/utils';
import MorphMenu, { menuRowClass } from './MorphMenu';

export interface InlineSelectOption {
  value: string;
  label: string;
}

interface InlineSelectProps {
  value: string;
  options: InlineSelectOption[];
  onChange: (value: string) => void;
}

export default function InlineSelect({ value, options, onChange }: InlineSelectProps) {
  return (
    <MorphMenu
      label={options.find((o) => o.value === value)?.label ?? value}
      texts={options.map((o) => o.label)}
      className="max-w-[60%]"
    >
      {({ isOpen, close }) => options.filter((o) => o.value !== value).map((option) => (
        <button
          key={option.value}
          type="button"
          tabIndex={isOpen ? 0 : -1}
          onClick={() => {
            onChange(option.value);
            close();
          }}
          className={cn(menuRowClass, 'px-3 py-1.5 text-sm')}
        >
          <span className="truncate">{option.label}</span>
        </button>
      ))}
    </MorphMenu>
  );
}
