'use client';

import { useState, useCallback } from 'react';

interface PanelIdPromptProps {
  label: string;
  placeholder?: string;
  onSubmit: (id: string) => void;
}

export function PanelIdPrompt({ label, placeholder, onSubmit }: PanelIdPromptProps) {
  const [value, setValue] = useState('');

  const handleSubmit = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      const trimmed = value.trim();
      if (trimmed) onSubmit(trimmed);
    },
    [value, onSubmit]
  );

  return (
    <div className="flex h-full flex-col items-center justify-center gap-4 p-6">
      <div className="text-center">
        <p className="text-xs font-medium text-content">Enter {label}</p>
        <p className="mt-1 text-[10px] text-content-muted">Paste the UUID to load this panel</p>
      </div>
      <form onSubmit={handleSubmit} className="flex w-full max-w-xs gap-2">
        <input
          type="text"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder={placeholder ?? `Paste ${label.toLowerCase()}...`}
          className="flex-1 rounded-md border border-border bg-gray-800 px-3 py-1.5 text-xs text-content placeholder:text-content-muted focus:border-cyan-500 focus:outline-none focus:ring-1 focus:ring-cyan-500/50"
        />
        <button
          type="submit"
          disabled={!value.trim()}
          className="rounded-md bg-cyan-600 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-cyan-500 disabled:cursor-not-allowed disabled:opacity-40"
        >
          Load
        </button>
      </form>
    </div>
  );
}
