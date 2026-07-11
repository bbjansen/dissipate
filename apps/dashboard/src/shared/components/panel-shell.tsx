'use client';

import type { ReactNode } from 'react';
import { LoadingSkeleton } from './loading-skeleton';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface PanelDataState<T> {
  data: T | undefined;
  isLoading: boolean;
  isEmpty: boolean;
  isError: boolean;
  error?: Error;
  retry?: () => void;
}

interface PanelShellProps<T> {
  state: PanelDataState<T>;
  children: (data: T) => ReactNode;
  loadingFallback?: ReactNode;
  emptyFallback?: ReactNode;
  errorFallback?: ReactNode;
  emptyMessage?: string;
  /**
   * Optional secondary line under the empty message — use it to reassure the
   * user the system is working and point them at the next action, so an empty
   * panel reads as "nothing yet" rather than "broken".
   */
  emptyHint?: string;
  className?: string;
}

// ---------------------------------------------------------------------------
// Default states
// ---------------------------------------------------------------------------

function DefaultError({ error, retry }: { error?: Error; retry?: () => void }) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
      <div className="rounded-full bg-red-500/10 p-3">
        <svg
          className="h-6 w-6 text-red-400"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={1.5}
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z"
          />
        </svg>
      </div>
      <p className="text-xs font-medium text-content">Something went wrong</p>
      {error?.message && <p className="max-w-xs text-[10px] text-content-muted">{error.message}</p>}
      {retry && (
        <button
          onClick={retry}
          className="rounded-md border border-border px-3 py-1.5 text-xs text-content transition-colors hover:border-gray-600 hover:text-white"
        >
          Retry
        </button>
      )}
    </div>
  );
}

function DefaultEmpty({ message, hint }: { message: string; hint?: string }) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center">
      <svg
        className="h-6 w-6 text-content-muted"
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
        strokeWidth={1}
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M20.25 7.5l-.625 10.632a2.25 2.25 0 01-2.247 2.118H6.622a2.25 2.25 0 01-2.247-2.118L3.75 7.5M10 11.25h4M3.375 7.5h17.25c.621 0 1.125-.504 1.125-1.125v-1.5c0-.621-.504-1.125-1.125-1.125H3.375c-.621 0-1.125.504-1.125 1.125v1.5c0 .621.504 1.125 1.125 1.125z"
        />
      </svg>
      <p className="text-xs text-content-muted">{message}</p>
      {hint && <p className="max-w-xs text-[10px] text-content-muted/70">{hint}</p>}
    </div>
  );
}

// ---------------------------------------------------------------------------
// PanelShell — state-aware wrapper
// ---------------------------------------------------------------------------

export function PanelShell<T>({
  state,
  children,
  loadingFallback,
  emptyFallback,
  errorFallback,
  emptyMessage = 'No data available',
  emptyHint,
  className,
}: PanelShellProps<T>) {
  const wrapperClass = `flex h-full w-full flex-col overflow-auto p-2 ${className ?? ''}`;

  // Evaluation order: loading > error > empty > render
  if (state.isLoading) {
    return (
      <div className={wrapperClass}>
        {loadingFallback ?? <LoadingSkeleton count={4} className="h-12" />}
      </div>
    );
  }

  if (state.isError) {
    return (
      <div className={wrapperClass}>
        {errorFallback ?? <DefaultError error={state.error} retry={state.retry} />}
      </div>
    );
  }

  if (state.isEmpty) {
    return (
      <div className={wrapperClass}>
        {emptyFallback ?? <DefaultEmpty message={emptyMessage} hint={emptyHint} />}
      </div>
    );
  }

  return <div className={wrapperClass}>{children(state.data as T)}</div>;
}

// ---------------------------------------------------------------------------
// PanelShellBasic — simple wrapper without state management
// Used by panels that manage their own loading/error internally.
// ---------------------------------------------------------------------------

export function PanelShellBasic({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={`flex h-full w-full flex-col overflow-auto p-2 ${className ?? ''}`}>
      {children}
    </div>
  );
}
