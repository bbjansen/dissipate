'use client';

import { useState, useCallback, useRef, useEffect } from 'react';
import { useSavedViews } from '@/shared/hooks/use-saved-views.hook';
import { useToast } from '@/shared/components/toast-provider';
import { useAuthStore } from '@/shared/stores/auth.store';

interface Props {
  page: string;
  getFilters: () => Record<string, string>;
}

export function SaveViewButton({ page, getFilters }: Props) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [justSaved, setJustSaved] = useState(false);
  const { saveView } = useSavedViews();
  const { toast } = useToast();
  const nameRef = useRef<HTMLInputElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open && nameRef.current) {
      nameRef.current.focus();
    }
  }, [open]);

  // Close on outside click
  useEffect(() => {
    if (!open) return;
    function handleClick(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [open]);

  // Reset justSaved after brief delay
  useEffect(() => {
    if (!justSaved) return;
    const timer = setTimeout(() => setJustSaved(false), 2000);
    return () => clearTimeout(timer);
  }, [justSaved]);

  const handleSave = useCallback(() => {
    const trimmed = name.trim();
    if (!trimmed) return;
    const filters = getFilters();
    saveView(trimmed, page, filters, description.trim() || undefined);
    toast(`View "${trimmed}" saved`, 'success');
    setName('');
    setDescription('');
    setOpen(false);
    setJustSaved(true);
  }, [name, description, page, getFilters, saveView, toast]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        handleSave();
      }
      if (e.key === 'Escape') {
        setOpen(false);
      }
    },
    [handleSave]
  );

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => {
          if (isAuthenticated) setOpen((prev) => !prev);
        }}
        disabled={!isAuthenticated}
        title={!isAuthenticated ? 'Connect with X to use this feature' : undefined}
        className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-all ${
          !isAuthenticated
            ? 'opacity-50 cursor-not-allowed'
            : justSaved
              ? 'border-emerald-500/50 bg-emerald-500/10 text-emerald-400'
              : open
                ? 'border-cyan-500/50 bg-cyan-500/10 text-cyan-300'
                : 'border-border bg-gray-800/60 text-content-secondary hover:border-gray-600 hover:text-content'
        }`}
      >
        {justSaved ? (
          <svg
            className="h-3.5 w-3.5"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
          </svg>
        ) : (
          <svg
            className="h-3.5 w-3.5"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M17.593 3.322c1.1.128 1.907 1.077 1.907 2.185V21L12 17.25 4.5 21V5.507c0-1.108.806-2.057 1.907-2.185a48.507 48.507 0 0111.186 0z"
            />
          </svg>
        )}
        {justSaved ? 'Saved' : 'Save View'}
      </button>

      {open && isAuthenticated && (
        <div className="absolute left-0 top-full z-30 mt-2 w-72 rounded-lg border border-border bg-surface-secondary p-3 shadow-xl shadow-black/40 animate-in fade-in slide-in-from-top-1 duration-150">
          <div className="space-y-2.5">
            <div>
              <label
                htmlFor="save-view-name"
                className="mb-1 block text-[10px] font-medium uppercase tracking-wider text-content-muted"
              >
                Name
              </label>
              <input
                ref={nameRef}
                id="save-view-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="My investigation..."
                className="w-full rounded-md border border-border bg-gray-800 px-2.5 py-1.5 text-xs text-content placeholder-content-muted transition-colors focus:border-cyan-500 focus:outline-none focus:ring-1 focus:ring-cyan-500/30"
              />
            </div>
            <div>
              <label
                htmlFor="save-view-desc"
                className="mb-1 block text-[10px] font-medium uppercase tracking-wider text-content-muted"
              >
                Description (optional)
              </label>
              <input
                id="save-view-desc"
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="What this view tracks..."
                className="w-full rounded-md border border-border bg-gray-800 px-2.5 py-1.5 text-xs text-content placeholder-content-muted transition-colors focus:border-cyan-500 focus:outline-none focus:ring-1 focus:ring-cyan-500/30"
              />
            </div>
            <button
              type="button"
              onClick={handleSave}
              disabled={!name.trim()}
              className="w-full rounded-md bg-cyan-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-cyan-500 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Save
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
