'use client';

import { Check } from 'lucide-react';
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
      {({ isOpen, close }) => options.map((option) => (
        <button
          key={option.value}
          type="button"
          tabIndex={isOpen ? 0 : -1}
          onClick={() => {
            onChange(option.value);
            close();
          }}
          aria-current={option.value === value || undefined}
          className={cn(menuRowClass, 'h-10 pl-4 pr-3 text-[15px]', option.value === value && 'font-medium !text-accent')}
        >
          <span className="truncate">{option.label}</span>
          {option.value === value && <Check size={16} strokeWidth={2.5} className="shrink-0" />}
        </button>
      ))}
    </MorphMenu>
  );
}
