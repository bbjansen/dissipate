'use client';

import { useState } from 'react';
import { WORKSPACE_PRESETS } from './workspace.workspace';

interface WorkspaceCreateDialogProps {
  onCancel: () => void;
  onCreateBlank: (name: string) => void;
  onCreateFromPreset: (name: string, presetKey: string) => void;
}

export function WorkspaceCreateDialog({
  onCancel,
  onCreateBlank,
  onCreateFromPreset,
}: WorkspaceCreateDialogProps) {
  const [name, setName] = useState('');

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
      <div className="w-full max-w-lg rounded-xl border border-border/60 bg-surface p-6 shadow-2xl">
        <h2 className="text-sm font-semibold text-content">New Dashboard</h2>
        <p className="mt-1 text-xs text-content-muted">
          Create a blank dashboard or start from a preset layout.
        </p>

        <div className="mt-4">
          {/* eslint-disable-next-line jsx-a11y/label-has-associated-control -- label paired with input via DOM order */}
          <label className="text-[10px] font-medium uppercase tracking-wider text-content-muted">
            Name
          </label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="My Investigation Board"
            // eslint-disable-next-line jsx-a11y/no-autofocus -- create dialog opens in response to user click, autofocus accelerates flow
            autoFocus
            className="mt-1 w-full rounded-lg border border-border bg-white/[0.03] px-3 py-2 text-xs text-content placeholder:text-gray-700 outline-none focus:border-cyan-500/40 focus:ring-1 focus:ring-cyan-500/20"
          />
        </div>

        <div className="mt-5">
          <p className="text-[10px] font-medium uppercase tracking-wider text-content-muted mb-2">
            Start from preset
          </p>
          <div className="grid grid-cols-2 gap-2">
            {WORKSPACE_PRESETS.map((preset) => (
              <button
                key={preset.key}
                disabled={!name.trim()}
                onClick={() => onCreateFromPreset(name.trim(), preset.key)}
                className="group rounded-lg border border-border/60 bg-white/[0.02] px-3 py-2.5 text-left transition-all hover:bg-white/[0.04] hover:border-cyan-500/20 disabled:opacity-30 disabled:cursor-not-allowed"
              >
                <div className="flex items-center gap-2">
                  <svg
                    className="h-3.5 w-3.5 text-content-muted group-hover:text-cyan-400 transition-colors"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={1.5}
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" d={preset.icon} />
                  </svg>
                  <span className="text-xs font-medium text-content">{preset.name}</span>
                </div>
                <p className="mt-1 text-[10px] text-content-muted leading-relaxed">
                  {preset.description}
                </p>
              </button>
            ))}
          </div>
        </div>

        <div className="mt-5 flex items-center justify-end gap-2">
          <button
            onClick={onCancel}
            className="rounded-lg px-3 py-1.5 text-xs text-content-secondary transition-colors hover:bg-white/[0.04] hover:text-content"
          >
            Cancel
          </button>
          <button
            disabled={!name.trim()}
            onClick={() => onCreateBlank(name.trim())}
            className="rounded-lg bg-cyan-500/10 px-4 py-1.5 text-xs font-medium text-cyan-400 transition-colors hover:bg-cyan-500/20 disabled:opacity-30 disabled:cursor-not-allowed"
          >
            Create Blank
          </button>
        </div>
      </div>
    </div>
  );
}
