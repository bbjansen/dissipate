/* eslint-disable jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions, jsx-a11y/no-static-element-interactions -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */
'use client';

import { useEffect } from 'react';
import type { ShortcutDefinition } from '@/shared/hooks/use-keyboard-shortcuts.hook';

interface Props {
  open: boolean;
  onClose: () => void;
  shortcuts: ShortcutDefinition[];
}

export function ShortcutsHelpModal({ open, onClose, shortcuts }: Props) {
  useEffect(() => {
    if (!open) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center animate-in fade-in duration-150"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" />

      {/* Modal */}
      <div
        className="relative w-full max-w-md rounded-xl border border-border bg-surface-secondary shadow-2xl shadow-black/50 animate-in slide-in-from-top-4 fade-in duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border px-5 py-3.5">
          <h2 className="text-xs font-semibold text-content">Keyboard Shortcuts</h2>
          <button
            onClick={onClose}
            className="rounded-md p-1 text-content-muted transition-colors hover:bg-surface-card-hover hover:text-content"
          >
            <svg
              className="h-4 w-4"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Shortcuts table */}
        <div className="px-5 py-4">
          <table className="w-full">
            <thead>
              <tr className="text-left text-[10px] font-semibold uppercase tracking-wider text-content-muted">
                <th className="pb-2">Shortcut</th>
                <th className="pb-2">Action</th>
              </tr>
            </thead>
            <tbody className="text-xs">
              {shortcuts.map((shortcut) => (
                <tr key={shortcut.keys} className="bg-white/[0.02]">
                  <td className="py-2.5 pr-6">
                    <div className="flex items-center gap-1">
                      {shortcut.label.split(' ').map((key, i) => (
                        <span key={i}>
                          {i > 0 && <span className="mx-0.5 text-content-muted">then</span>}
                          <kbd className="inline-flex min-w-[24px] items-center justify-center rounded border border-border bg-surface-card-hover px-1.5 py-0.5 text-xs font-mono text-content">
                            {key}
                          </kbd>
                        </span>
                      ))}
                    </div>
                  </td>
                  <td className="py-2.5 text-content-secondary">{shortcut.description}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Footer */}
        <div className="border-t border-border px-5 py-3 text-center text-[10px] text-content-muted">
          Press{' '}
          <kbd className="rounded border border-border bg-surface-card-hover px-1 py-0.5 font-mono text-content-muted">
            ?
          </kbd>{' '}
          to toggle this dialog
        </div>
      </div>
    </div>
  );
}
