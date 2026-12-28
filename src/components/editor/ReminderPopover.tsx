'use client';

import { useState, type Ref } from 'react';
import * as Popover from '@radix-ui/react-popover';
import { Bell, Trash2, Calendar, Check, X } from 'lucide-react';
import { formatDateTime, useT } from '@/lib/i18n';
import { cn } from '@/lib/utils';

interface ReminderPopoverProps {
  reminder: number | null;
  onChange: (timestamp: number | null) => void;
  /** The button is only visible once there is a reminder, before that the menu opens it */
  triggerRef?: Ref<HTMLButtonElement>;
}

export default function ReminderPopover({ reminder, onChange, triggerRef }: ReminderPopoverProps) {
  const t = useT();
  // ISO string local format helper for <input type="datetime-local" />: "YYYY-MM-DDTHH:MM"
  const getLocalDateTimeString = (timestamp: number | null): string => {
    if (!timestamp) return '';
    const date = new Date(timestamp);
    const tzOffset = date.getTimezoneOffset() * 60000; // in milliseconds
    const localISOTime = new Date(date.getTime() - tzOffset).toISOString().slice(0, 16);
    return localISOTime;
  };

  const [dateVal, setDateVal] = useState(getLocalDateTimeString(reminder));
  const [open, setOpen] = useState(false);
  const [nowTs, setNowTs] = useState(() => 0);

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (nextOpen) {
      setDateVal(getLocalDateTimeString(reminder));
      setNowTs(Date.now());
    }
  };

  const selectedTime = dateVal ? new Date(dateVal).getTime() : null;
  const isPast = selectedTime !== null && !isNaN(selectedTime) && nowTs > 0 && selectedTime < nowTs;

  const handleSave = () => {
    if (!dateVal) return;
    const timestamp = new Date(dateVal).getTime();
    if (isNaN(timestamp)) return;
    if (timestamp < Date.now()) {
      setNowTs(Date.now());
      return;
    }
    onChange(timestamp);
    setOpen(false);
  };

  const handleClear = () => {
    onChange(null);
    setDateVal('');
    setOpen(false);
  };

  const hasReminder = !!reminder;

  return (
    <Popover.Root open={open} onOpenChange={handleOpenChange}>
      <Popover.Trigger asChild>
        <button
          ref={triggerRef}
          tabIndex={hasReminder ? 0 : -1}
          className={cn(
            'flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-full transition-all duration-150 active:scale-110',
            hasReminder
              ? 'tool-active min-w-11 text-accent sm:px-3'
              : 'pointer-events-none w-0 opacity-0',
          )}
          aria-label={t('Reminder')}
          title={hasReminder ? t('Reminder on {date}', { date: formatDateTime(reminder) }) : t('Reminder')}
        >
          <Bell size={19} className={hasReminder ? 'fill-accent' : ''} />
          {hasReminder && (
            <span className="hidden pr-1 text-xs font-semibold sm:inline">
              {formatDateTime(reminder)}
            </span>
          )}
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          className="z-[70] soft-menu menu-pop p-4 shadow-xl menu-surface w-72 flex flex-col gap-3 outline-none"
          sideOffset={8}
          collisionPadding={8}
          align="end"
        >
          <h4 className="text-sm font-semibold flex items-center gap-2 border-b border-border/10 pb-2">
            <Calendar size={15} className="text-accent" />
            {t('Reminder')}
          </h4>

          {hasReminder && (
            <div className="text-xs text-muted flex items-center justify-between bg-black/10 dark:bg-black/20 p-2.5 rounded-xl border border-border/10">
              <span className="truncate max-w-[80%]">{t('Active:')} {formatDateTime(reminder)}</span>
              <button
                onClick={handleClear}
                className="text-red-400 hover:text-red-300 p-0.5 rounded transition-colors"
                title={t('Remove reminder')} aria-label={t('Remove reminder')}
              >
                <Trash2 size={14} />
              </button>
            </div>
          )}

          <div className="flex flex-col gap-1.5">
            <label htmlFor="reminder-datetime" className="text-[13px] text-muted">
              {t('Date and time')}
            </label>
            <input
              id="reminder-datetime"
              type="datetime-local"
              value={dateVal}
              onChange={(e) => {
                setDateVal(e.target.value);
                setNowTs(Date.now());
              }}
              className={cn(
                "h-11 w-full rounded-full border bg-foreground/5 px-4 text-base outline-none focus:ring-1 text-foreground",
                isPast
                  ? "border-red-500/50 focus:border-red-500 focus:ring-red-500/30"
                  : "border-border focus:border-accent focus:ring-1 focus:ring-accent/30"
              )}
            />
            {isPast && (
              <span className="text-xs text-danger font-medium mt-0.5">
                {t('This time is in the past')}
              </span>
            )}
          </div>

          <div className="flex gap-2 justify-end mt-2 pt-2 border-t border-border/10">
            <button
              onClick={() => setOpen(false)}
              className="h-10 rounded-full px-4 text-sm font-medium text-muted hover:text-foreground flex items-center gap-1 transition-colors"
            >
              <X size={14} />
              {t('Cancel')}
            </button>
            <button
              onClick={handleSave}
              disabled={!dateVal || isPast}
              className="h-10 rounded-full bg-accent text-accent-fg px-4 text-sm font-medium hover:opacity-90 disabled:opacity-50 flex items-center gap-1 transition-all"
            >
              <Check size={14} />
              {t('Save')}
            </button>
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
