'use client';

import { useEffect, useState, useCallback, useRef } from 'react';
import { X } from 'lucide-react';
import { useT } from '@/lib/i18n';
import { cn } from '@/lib/utils';

export interface ToastData {
  id: string;
  message: string;
  action?: {
    label: string;
    onClick: () => void;
  };
  durationMs?: number;
}

/** Simple singleton toast state — avoids extra store deps */
type ToastListener = (toast: ToastData | null) => void;
let _listener: ToastListener | null = null;
let _dismissTimer: ReturnType<typeof setTimeout> | null = null;

/** Show a toast from anywhere in the app */
export function showToast(toast: Omit<ToastData, 'id'>) {
  if (_dismissTimer) clearTimeout(_dismissTimer);
  const data: ToastData = { ...toast, id: Date.now().toString() };
  _listener?.(data);
  const dur = toast.durationMs ?? 4000;
  _dismissTimer = setTimeout(() => {
    _listener?.(null);
  }, dur);
}

/** Dismiss the current toast */
export function dismissToast() {
  if (_dismissTimer) clearTimeout(_dismissTimer);
  _listener?.(null);
}

export default function ToastContainer() {
  const t = useT();
  const [toast, setToast] = useState<ToastData | null>(null);
  const [isExiting, setIsExiting] = useState(false);
  const exitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    _listener = (t) => {
      if (exitTimerRef.current) {
        clearTimeout(exitTimerRef.current);
        exitTimerRef.current = null;
      }
      if (t) {
        // Show new toast
        setIsExiting(false);
        setToast(t);
      } else {
        // Start exit animation
        setIsExiting(true);
        exitTimerRef.current = setTimeout(() => {
          setToast(null);
          setIsExiting(false);
          exitTimerRef.current = null;
        }, 250);
      }
    };
    return () => {
      _listener = null;
      if (exitTimerRef.current) {
        clearTimeout(exitTimerRef.current);
        exitTimerRef.current = null;
      }
    };
  }, []);

  const handleDismiss = useCallback(() => {
    dismissToast();
  }, []);

  const handleAction = useCallback(() => {
    if (toast?.action) {
      toast.action.onClick();
      dismissToast();
    }
  }, [toast]);

  if (!toast) return null;

  return (
    <div
      role="status"
      data-toast
      className={cn(
        'pointer-events-auto fixed inset-x-0 bottom-[calc(5.5rem+var(--safe-bottom))] md:bottom-6 z-[100] mx-auto w-[90vw] max-w-sm',
        isExiting ? 'toast-exit' : 'toast-enter',
      )}
    >
      <div className="flex items-center gap-1 rounded-[1.75rem] py-1.5 pl-5 pr-1.5 shadow-xl menu-surface">
        <p className="flex-1 text-sm text-foreground font-medium">{toast.message}</p>
        {toast.action && (
          <button
            onClick={handleAction}
            className="h-11 shrink-0 rounded-full px-3 text-[15px] font-semibold text-accent transition-all duration-150 hover:bg-accent/10 active:scale-105"
          >
            {toast.action.label}
          </button>
        )}
        <button
          onClick={handleDismiss}
          className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-muted hover:text-foreground transition-all duration-150 active:scale-125"
          aria-label={t('Close')}
        >
          <X size={18} />
        </button>
      </div>
    </div>
  );
}
