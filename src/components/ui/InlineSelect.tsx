'use client';

import { useState, useRef, useEffect } from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface InlineSelectOption {
  value: string;
  label: string;
}

interface InlineSelectProps {
  value: string;
  options: InlineSelectOption[];
  onChange: (value: string) => void;
  className?: string;
}

export default function InlineSelect({ value, options, onChange, className }: InlineSelectProps) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const selectedLabel = options.find((o) => o.value === value)?.label ?? value;

  // Close on outside click
  useEffect(() => {
    if (!isOpen) return;
    const handleClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('pointerdown', handleClick);
    return () => document.removeEventListener('pointerdown', handleClick);
  }, [isOpen]);

  const handleSelect = (optionValue: string) => {
    onChange(optionValue);
    setIsOpen(false);
  };

  return (
    <div ref={containerRef} className={cn('relative', className)}>
      {/* Trigger button */}
      <button
        type="button"
        onClick={() => setIsOpen((o) => !o)}
        className={cn(
          'flex w-full items-center justify-between gap-2 rounded-xl border border-border/80 bg-background/60 px-3 py-1.5 text-sm outline-none transition-all duration-100 active:scale-98 min-w-[120px] text-left hover:bg-surface-hover',
          isOpen && 'rounded-b-none border-b-transparent active:scale-100',
        )}
      >
        <span className="truncate">{selectedLabel}</span>
        <ChevronDown
          size={14}
          className={cn(
            'shrink-0 text-muted transition-transform duration-200',
            isOpen && 'rotate-180',
          )}
        />
      </button>

      {/* Expanded options — grows downward from trigger */}
      {isOpen && (
        <div className="absolute left-0 right-0 z-20 rounded-b-xl border border-t-0 border-border/80 menu-surface overflow-hidden dropdown-expand">
          {options.map((option, i) => (
            <button
              key={option.value}
              type="button"
              onClick={() => handleSelect(option.value)}
              className={cn(
                'flex w-full items-center px-3 py-1.5 text-sm text-left transition-colors',
                option.value === value
                  ? 'text-accent font-medium bg-accent/8'
                  : 'text-foreground hover:bg-surface-hover',
                i > 0 && 'border-t border-border/30',
              )}
            >
              <span className="truncate">{option.label}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
