'use client';

import { useRef, useState, type PointerEvent, type ReactNode } from 'react';
import * as Switch from '@radix-ui/react-switch';
import type { LucideIcon } from 'lucide-react';
import { cn, vibrate } from '@/lib/utils';

/** Building blocks shared by all settings */

export const inputClass =
  'h-11 w-full rounded-full bg-foreground/[0.06] px-4 text-base outline-none focus-visible:ring-1 focus-visible:ring-foreground/20 placeholder:text-muted';

export function SettingsGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="mb-2 px-4 text-[13px] font-medium text-muted">{title}</h2>
      <div className="settings-group rounded-[1.75rem] border border-border bg-surface">{children}</div>
    </section>
  );
}

interface RowProps {
  icon: LucideIcon;
  label: string;
  hint?: string;
  /** Control on the right */
  children?: ReactNode;
}

export function SettingsRow({ icon: Icon, label, hint, children }: RowProps) {
  return (
    <div className="relative flex min-h-14 items-center gap-3 py-2 pl-4 pr-4 has-[button[aria-expanded]]:pr-2">
      <Icon size={18} className="shrink-0 text-muted" />
      <div className="min-w-0 flex-1">
        <span className="text-[15px]">{label}</span>
        {hint && <p className="text-[13px] leading-snug text-muted">{hint}</p>}
      </div>
      {children}
    </div>
  );
}

/** A row with its own content below the heading */
export function SettingsBlock({ children, ...row }: RowProps) {
  return (
    <div className="pb-4">
      <SettingsRow {...row} />
      <div className="space-y-2 px-4">{children}</div>
    </div>
  );
}

interface ToggleProps {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

/** Way of the thumb between off and on */
const THUMB_WAY = 20;

/** Tap anywhere in the row, or hold the thumb and drag it over */
export function Toggle({ label, checked, onChange }: ToggleProps) {
  // Position of the thumb while a finger drags it, otherwise null
  const [dragX, setDragX] = useState<number | null>(null);
  const [isPressed, setIsPressed] = useState(false);
  const dragRef = useRef({ startX: 0, isDragging: false });

  const restX = checked ? THUMB_WAY : 0;
  const isOn = dragX === null ? checked : dragX > THUMB_WAY / 2;

  // Only the thumb can be dragged: swiping over the rest of the row closes the settings
  const handleDown = (e: PointerEvent<HTMLButtonElement>) => {
    dragRef.current = { startX: e.clientX, isDragging: false };
    setIsPressed((e.target as Element).hasAttribute('data-own-swipe'));
  };

  const handleMove = (e: PointerEvent<HTMLButtonElement>) => {
    if (!isPressed) return;
    const drag = dragRef.current;
    const way = e.clientX - drag.startX;
    if (!drag.isDragging) {
      if (Math.abs(way) < 4) return;
      drag.isDragging = true;
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    const next = Math.min(THUMB_WAY, Math.max(0, restX + way));
    if (next > THUMB_WAY / 2 !== isOn) vibrate(8);
    setDragX(next);
  };

  const release = (isValid: boolean) => {
    if (isValid && dragX !== null && isOn !== checked) onChange(isOn);
    setDragX(null);
    setIsPressed(false);
  };

  return (
    <Switch.Root
      checked={checked}
      onCheckedChange={(next) => {
        // The click that follows a drag must not switch again
        if (dragRef.current.isDragging) dragRef.current.isDragging = false;
        else onChange(next);
      }}
      onPointerDown={handleDown}
      onPointerMove={handleMove}
      onPointerUp={() => release(true)}
      onPointerCancel={() => release(false)}
      onPointerLeave={() => { if (!dragRef.current.isDragging) release(false); }}
      onKeyDown={() => { dragRef.current.isDragging = false; }}
      aria-label={label}
      className={cn(
        'h-[1.625rem] w-[2.875rem] shrink-0 touch-pan-y rounded-full p-[3px] outline-none transition-colors duration-200',
        'after:absolute after:inset-0 after:content-[""] focus-visible:ring-2 focus-visible:ring-accent/50',
        isOn ? 'bg-accent' : 'bg-[var(--track)]',
      )}
    >
      <Switch.Thumb
        data-own-swipe
        className={cn(
          'relative z-10 block h-5 w-5 before:absolute before:-inset-2 before:content-[""] rounded-full bg-white shadow-[0_1px_3px_rgba(0,0,0,0.25)]',
          dragX === null && 'transition-transform duration-[280ms] ease-[cubic-bezier(0.22,1,0.36,1)]',
        )}
        style={{ transform: `translateX(${dragX ?? restX}px) scale(${isPressed ? 1.1 : 1})` }}
      />
    </Switch.Root>
  );
}

interface ButtonProps {
  onClick: () => void;
  children: ReactNode;
  variant?: 'plain' | 'primary' | 'danger';
  disabled?: boolean;
  className?: string;
}

const VARIANTS = {
  plain: 'bg-foreground/[0.06] text-foreground hover:bg-foreground/10',
  primary: 'bg-accent text-accent-fg hover:opacity-90',
  danger: 'bg-danger/10 text-danger hover:bg-danger/15',
};

export function SettingsButton({ onClick, children, variant = 'plain', disabled, className }: ButtonProps) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={cn(
        'flex w-full items-center justify-center gap-2 min-h-11 rounded-full px-4 py-2 text-[15px] font-medium transition-all duration-150 active:scale-[1.02] disabled:opacity-50 disabled:active:scale-100',
        VARIANTS[variant],
        className,
      )}
    >
      {children}
    </button>
  );
}

export function StatusLine({ icon: Icon, tone, children }: { icon: LucideIcon; tone: 'ok' | 'error'; children: ReactNode }) {
  return (
    <p role="status" className={cn('flex items-start gap-1.5 text-xs', tone === 'ok' ? 'text-accent' : 'text-danger')}>
      <Icon size={14} className="mt-px shrink-0" />
      <span>{children}</span>
    </p>
  );
}
