'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronDown, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

const DURATION_MS = 220;
const EASE = 'duration-[220ms] ease-[cubic-bezier(0.2,0.8,0.2,1)]';
/** Space to the edge of the screen */
const MARGIN = 8;

const SIZES = {
  sm: { row: 'gap-1.5 h-9 pl-3 pr-2.5 text-sm font-medium', icon: 16, chevron: 14, list: 'max-h-[13.75rem]' },
  md: { row: 'gap-2 h-10 pl-4 pr-3 text-[15px] font-medium', icon: 16, chevron: 16, list: 'max-h-[13.75rem]' },
  lg: { row: 'gap-2 h-11 pl-4 pr-3.5 text-lg font-bold tracking-tight', icon: 18, chevron: 18, list: 'max-h-[17.875rem]' },
};

export const menuRowClass =
  'flex w-full items-center justify-between gap-2 border-t border-border text-left text-foreground hover:bg-surface-hover active:bg-surface-hover transition-colors cursor-pointer';

interface MorphMenuProps {
  /** Text on the closed button */
  label: string;
  icon?: LucideIcon;
  /** All texts in the menu. The open menu is as wide as the longest one. */
  texts: string[];
  size?: keyof typeof SIZES;
  /** Closed it is only text and arrow, the surface appears with the list */
  plain?: boolean;
  /** Edge that stays in place when the menu gets wider */
  align?: 'left' | 'right';
  minOpenWidth?: number;
  className?: string;
  labelClassName?: string;
  ariaLabel?: string;
  title?: string;
  /** Called when the menu has closed completely */
  onClosed?: () => void;
  children: (menu: { isOpen: boolean; close: () => void }) => ReactNode;
}

/**
 * A button that grows into a menu. Closed it is as wide as its text, open as
 * wide as the longest entry, and it glides between the two.
 */
export default function MorphMenu({
  label, icon: Icon, texts, size = 'md', plain = false, align = 'right', minOpenWidth = 0,
  className, labelClassName, ariaLabel, title, onClosed, children,
}: MorphMenuProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [isElevated, setIsElevated] = useState(false);
  const [closedWidth, setClosedWidth] = useState<number | null>(null);
  const [openWidth, setOpenWidth] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const measureRef = useRef<HTMLDivElement>(null);
  const styles = SIZES[size];

  // Stays on top until it has closed completely
  useEffect(() => {
    if (isOpen || !isElevated) return;
    const timer = setTimeout(() => {
      setIsElevated(false);
      onClosed?.();
    }, DURATION_MS);
    return () => clearTimeout(timer);
  }, [isOpen, isElevated, onClosed]);

  // The invisible copy of the button in the layout tells how wide it is when closed.
  // The extra pixel keeps rounding from cutting off the last letter.
  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const measure = () => setClosedWidth(container.offsetWidth + 1);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(container);
    return () => observer.disconnect();
  }, []);

  const open = () => {
    const container = containerRef.current;
    if (container && measureRef.current) {
      const { left, right } = container.getBoundingClientRect();
      const space = (align === 'right' ? right : window.innerWidth - left) - MARGIN;
      const wanted = Math.max(measureRef.current.offsetWidth + 1, container.offsetWidth, minOpenWidth);
      setOpenWidth(Math.min(wanted, space, 320));
    }
    setIsElevated(true);
    setIsOpen(true);
  };

  const close = useCallback(() => setIsOpen(false), []);

  // Close on outside click or Escape
  useEffect(() => {
    if (!isOpen) return;
    const handlePointerDown = (e: PointerEvent) => {
      if (!containerRef.current?.contains(e.target as Node)) close();
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, close]);

  const row = (text: string, isButton: boolean) => (
    <>
      {Icon && <Icon size={styles.icon} className="shrink-0 text-muted max-[359px]:hidden" />}
      <span className={cn('min-w-0 flex-1 truncate text-left', labelClassName)}>{text}</span>
      <ChevronDown
        size={styles.chevron}
        className={cn('shrink-0 text-muted transition-transform', EASE, isButton && isOpen && 'rotate-180')}
      />
    </>
  );

  return (
    <div ref={containerRef} className={cn('relative min-w-0', isElevated && 'z-40', className)}>
      {/* Reserves the size of the closed button, so nothing around it moves */}
      <div aria-hidden className={cn('invisible flex items-center whitespace-nowrap border border-transparent', styles.row)}>
        {row(label, false)}
      </div>

      {/* Only there to measure the longest entry */}
      <div aria-hidden className="invisible absolute left-0 top-0 h-0 w-0 overflow-hidden">
        <div ref={measureRef} className="w-max">
          {[label, ...texts].map((text, i) => (
            <div key={i} className={cn('flex items-center whitespace-nowrap border border-transparent', styles.row)}>
              {row(text, false)}
            </div>
          ))}
        </div>
      </div>

      <div
        className={cn(
          'absolute top-0 overflow-hidden rounded-[1.375rem] border',
          'transition-[width,box-shadow,background-color,border-color]', EASE,
          plain && !isOpen ? 'border-transparent bg-transparent' : 'border-[var(--menu-border)] bg-[var(--menu-bg)]',
          align === 'right' ? 'right-0' : 'left-0',
          isOpen ? 'shadow-xl' : 'shadow-none',
        )}
        style={{ width: isOpen ? openWidth : closedWidth ?? '100%' }}
      >
        <button
          type="button"
          onClick={isOpen ? close : open}
          aria-expanded={isOpen}
          aria-label={ariaLabel}
          title={title}
          className={cn('flex w-full items-center text-foreground outline-none cursor-pointer', styles.row)}
        >
          {row(label, true)}
        </button>

        <div
          className={cn(
            'grid transition-[grid-template-rows,opacity]', EASE,
            isOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0 pointer-events-none',
          )}
          aria-hidden={!isOpen}
        >
          <div className="min-h-0 overflow-hidden">
            <div className={cn('overflow-y-auto overscroll-contain', styles.list)}>{children({ isOpen, close })}</div>
          </div>
        </div>
      </div>
    </div>
  );
}
