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
  const [isElevated, setIsElevated] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const selectedLabel = options.find((o) => o.value === value)?.label ?? value;
  const otherOptions = options.filter((o) => o.value !== value);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    };
  }, []);

  const setOpen = (next: boolean) => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    if (next) {
      setIsElevated(true);
      setIsOpen(true);
    } else {
      setIsOpen(false);
      closeTimerRef.current = setTimeout(() => {
        setIsElevated(false);
        closeTimerRef.current = null;
      }, 220);
    }
  };

  // Close on outside click or Escape
  useEffect(() => {
    if (!isOpen) return;
    const handlePointerDown = (e: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const handleSelect = (optionValue: string) => {
    onChange(optionValue);
    setOpen(false);
  };

  return (
    <div
      ref={containerRef}
      className={cn('relative min-w-[120px]', isElevated && 'z-40', className)}
    >
      {/* Invisible spacer keeps the parent row height & width fixed while open */}
      <div
        className="invisible flex w-full items-center justify-between gap-2 border border-transparent px-3 py-1.5 text-sm whitespace-nowrap"
        aria-hidden="true"
      >
        <span className="truncate">{selectedLabel}</span>
        <ChevronDown size={14} className="shrink-0" />
      </div>

      {/* Single unified morphing container — same background & border top to bottom */}
      <div
        className={cn(
          'absolute left-0 right-0 top-0 overflow-hidden rounded-xl border border-[var(--menu-border)] bg-[var(--menu-bg)]',
          'transition-[box-shadow] duration-200 ease-[cubic-bezier(0.2,0.8,0.2,1)]',
          isOpen ? 'shadow-xl' : 'shadow-none',
        )}
      >
        {/* Selected option header (never shrinks like a pressed button) */}
        <button
          type="button"
          onClick={() => setOpen(!isOpen)}
          aria-expanded={isOpen}
          className="flex w-full items-center justify-between gap-2 px-3 py-1.5 text-sm text-foreground text-left outline-none cursor-pointer"
        >
          <span className="truncate">{selectedLabel}</span>
          <ChevronDown
            size={14}
            className={cn(
              'shrink-0 text-muted transition-transform duration-200 ease-[cubic-bezier(0.2,0.8,0.2,1)]',
              isOpen && 'rotate-180',
            )}
          />
        </button>

        {/* Smoothly expanding / retracting options panel (excludes selected option) */}
        <div
          className={cn(
            'grid transition-[grid-template-rows,opacity] duration-200 ease-[cubic-bezier(0.2,0.8,0.2,1)]',
            isOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0 pointer-events-none',
          )}
          aria-hidden={!isOpen}
        >
          <div className="min-h-0 overflow-hidden">
            <div className="max-h-60 overflow-y-auto">
              {otherOptions.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  tabIndex={isOpen ? 0 : -1}
                  onClick={() => handleSelect(option.value)}
                  className="flex w-full items-center border-t border-border/30 px-3 py-1.5 text-sm text-left text-foreground hover:bg-surface-hover transition-colors cursor-pointer"
                >
                  <span className="truncate">{option.label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
