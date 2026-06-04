'use client';
/* eslint-disable react-hooks/exhaustive-deps -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */

import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';

export type ToastType = 'success' | 'error' | 'info' | 'warning';

interface ToastItem {
  id: number;
  message: string;
  type: ToastType;
  exiting: boolean;
}

interface ToastContextValue {
  toast: (message: string, type?: ToastType) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

const TOAST_DURATION = 4000;
const MAX_TOASTS = 3;

const TYPE_STYLES: Record<ToastType, { border: string; icon: string; bg: string }> = {
  success: {
    border: 'border-green-500/40',
    bg: 'bg-green-500/10',
    icon: 'text-green-400',
  },
  error: {
    border: 'border-red-500/40',
    bg: 'bg-red-500/10',
    icon: 'text-red-400',
  },
  info: {
    border: 'border-cyan-500/40',
    bg: 'bg-cyan-500/10',
    icon: 'text-cyan-400',
  },
  warning: {
    border: 'border-amber-500/40',
    bg: 'bg-amber-500/10',
    icon: 'text-amber-400',
  },
};

const TYPE_ICONS: Record<ToastType, ReactNode> = {
  success: (
    <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
    </svg>
  ),
  error: (
    <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
    </svg>
  ),
  info: (
    <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M11.25 11.25l.041-.02a.75.75 0 011.063.852l-.708 2.836a.75.75 0 001.063.853l.041-.021M21 12a9 9 0 11-18 0 9 9 0 0118 0zm-9-3.75h.008v.008H12V8.25z"
      />
    </svg>
  ),
  warning: (
    <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z"
      />
    </svg>
  ),
};

let nextId = 0;

let _globalToast: (message: string, type?: ToastType) => void = () => {};
export function globalToast(message: string, type?: ToastType) {
  _globalToast(message, type);
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const timersRef = useRef<Map<number, ReturnType<typeof setTimeout>>>(new Map());

  const dismiss = useCallback((id: number) => {
    // Start exit animation
    setToasts((prev) => prev.map((t) => (t.id === id ? { ...t, exiting: true } : t)));
    // Remove after animation (300ms)
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 300);
  }, []);

  const toast = useCallback(
    (message: string, type: ToastType = 'info') => {
      const id = nextId++;
      setToasts((prev) => {
        // If we already have MAX_TOASTS, remove the oldest
        const trimmed = prev.length >= MAX_TOASTS ? prev.slice(1) : prev;
        return [...trimmed, { id, message, type, exiting: false }];
      });

      // Auto-dismiss after duration
      const timer = setTimeout(() => {
        dismiss(id);
        timersRef.current.delete(id);
      }, TOAST_DURATION);
      timersRef.current.set(id, timer);
    },
    [dismiss]
  );

  useEffect(() => {
    _globalToast = toast;
    return () => {
      _globalToast = () => {};
    };
  }, [toast]);

  // Clean up timers on unmount
  useEffect(() => {
    return () => {
      timersRef.current.forEach((timer) => clearTimeout(timer));
    };
  }, []);

  return (
    <ToastContext.Provider value={{ toast }}>
      {children}
      {/* Toast container */}
      <div
        className="fixed bottom-4 right-4 z-50 flex flex-col-reverse gap-2 print:hidden"
        aria-live="polite"
        role="status"
      >
        {toasts.map((t) => {
          const style = TYPE_STYLES[t.type];
          return (
            <div
              key={t.id}
              className={`flex items-center gap-2.5 rounded-lg border bg-gray-800 px-4 py-3 shadow-xl shadow-black/30 transition-all duration-300 ${style.border} ${
                t.exiting
                  ? 'translate-x-full opacity-0'
                  : 'translate-x-0 opacity-100 animate-slide-in-right'
              }`}
            >
              <span className={`shrink-0 rounded-md p-1 ${style.bg} ${style.icon}`}>
                {TYPE_ICONS[t.type]}
              </span>
              <span className="text-xs font-medium text-content">{t.message}</span>
              <button
                onClick={() => dismiss(t.id)}
                className="ml-2 shrink-0 rounded p-0.5 text-content-muted transition-colors hover:text-content"
                aria-label="Dismiss notification"
              >
                <svg
                  className="h-3.5 w-3.5"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2}
                >
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast must be used within a ToastProvider');
  }
  return ctx;
}
