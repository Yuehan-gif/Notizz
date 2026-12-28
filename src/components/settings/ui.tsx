'use client';

import type { ReactNode } from 'react';
import * as Switch from '@radix-ui/react-switch';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

/** Building blocks shared by all settings */

export const inputClass =
  'w-full rounded-xl border border-border bg-black/10 dark:bg-black/20 px-3 py-2 text-sm outline-none focus:border-accent focus:ring-1 focus:ring-accent/30 shadow-[inset_0_1px_3px_rgba(0,0,0,0.1)] placeholder:text-muted/60';

export function SettingsGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="mb-2 px-1 text-xs font-semibold uppercase tracking-wider text-accent">{title}</h2>
      <div className="divide-y divide-border rounded-2xl border border-border bg-[var(--glass-bg)]">{children}</div>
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
    <div className="flex items-center gap-3 px-4 py-3">
      <Icon size={18} className="shrink-0 text-muted" />
      <div className="min-w-0 flex-1">
        <span className="text-sm font-medium">{label}</span>
        {hint && <p className="mt-0.5 text-xs text-muted">{hint}</p>}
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

export function Toggle({ label, checked, onChange }: ToggleProps) {
  return (
    <Switch.Root
      checked={checked}
      onCheckedChange={onChange}
      aria-label={label}
      className="relative h-6 w-11 shrink-0 rounded-full bg-border/40 border border-border/10 transition-colors data-[state=checked]:bg-accent data-[state=checked]:border-accent/10 shadow-[inset_0_1.5px_3px_rgba(0,0,0,0.15)] outline-none focus-visible:ring-2 focus-visible:ring-accent/50"
    >
      <Switch.Thumb className="block h-5 w-5 translate-x-0.5 rounded-full bg-white shadow-[0_2px_4px_rgba(0,0,0,0.25)] transition-transform data-[state=checked]:translate-x-[1.35rem]" />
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
  plain: 'border border-border text-foreground hover:bg-surface-hover',
  primary: 'bg-accent text-accent-fg hover:opacity-90',
  danger: 'border border-red-500/30 text-red-400 hover:bg-red-500/10',
};

export function SettingsButton({ onClick, children, variant = 'plain', disabled, className }: ButtonProps) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={cn(
        'flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-medium transition-all duration-100 active:scale-[0.98] disabled:opacity-50 disabled:active:scale-100',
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
    <p role="status" className={cn('flex items-start gap-1.5 text-xs', tone === 'ok' ? 'text-accent' : 'text-red-400')}>
      <Icon size={14} className="mt-px shrink-0" />
      <span>{children}</span>
    </p>
  );
}
