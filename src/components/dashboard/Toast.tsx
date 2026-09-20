'use client';

import {useCallback, useEffect, useState} from 'react';
import {CheckCircle2, TriangleAlert, X} from 'lucide-react';
import {cn} from '@/lib/utils';

export type ToastTone = 'success' | 'error';
export type ToastMessage = {text: string; tone: ToastTone};

const DISMISS_AFTER_MS = 6000;

/**
 * Feedback for actions whose form is long enough that an inline message can
 * land off-screen (creating a run, for one).
 */
export function useToast() {
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const notify = useCallback((text: string, tone: ToastTone = 'success') => {
    setToast({text, tone});
  }, []);

  const dismiss = useCallback(() => setToast(null), []);

  return {toast, notify, dismiss};
}

export function Toast({toast, onDismiss}: {toast: ToastMessage | null; onDismiss: () => void}) {
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(onDismiss, DISMISS_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, [toast, onDismiss]);

  if (!toast) return null;

  const isError = toast.tone === 'error';
  const Icon = isError ? TriangleAlert : CheckCircle2;

  return (
    <div
      role={isError ? 'alert' : 'status'}
      aria-live={isError ? 'assertive' : 'polite'}
      className={cn(
        'fixed left-1/2 top-20 z-[60] flex w-[min(92vw,26rem)] -translate-x-1/2 items-start gap-3 rounded-xl border p-4 shadow-[0_18px_36px_-20px_rgba(1,19,67,0.5)] md:top-24',
        isError ? 'border-red-200 bg-red-50 text-red-800' : 'border-green-200 bg-green-50 text-green-800',
      )}
    >
      <Icon size={18} className="mt-0.5 shrink-0" aria-hidden />
      <p className="flex-1 text-sm font-medium">{toast.text}</p>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss notification"
        className="shrink-0 rounded-full p-1 text-current opacity-60 transition hover:opacity-100"
      >
        <X size={15} />
      </button>
    </div>
  );
}
