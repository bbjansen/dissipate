'use client';

import { useState } from 'react';
import { useAddNote, type InvestigationNote } from '../hooks/use-investigations';
import { useInvestigationDetailContext } from '../context/investigation-detail-context';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function getInitials(name: string): string {
  return name
    .split(/\s+/)
    .map((w) => w[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);
}

function formatTimestamp(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

// ---------------------------------------------------------------------------
// NoteEntry
// ---------------------------------------------------------------------------

function NoteEntry({ note }: { note: InvestigationNote }) {
  return (
    <div className="rounded-lg bg-white/[0.02] p-3">
      <div className="flex items-center gap-2 mb-1.5">
        <div className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-cyan-500/15 text-[8px] font-bold text-cyan-400">
          {getInitials(note.author || 'AN')}
        </div>
        <span className="text-[10px] font-medium text-content-secondary">
          {note.author || 'Analyst'}
        </span>
        <span className="ml-auto text-[10px] font-mono tabular-nums text-content-muted">
          {formatTimestamp(note.created_at)}
        </span>
      </div>
      <p className="text-xs text-content whitespace-pre-wrap leading-relaxed pl-7">
        {note.content}
      </p>
    </div>
  );
}

// ---------------------------------------------------------------------------
// AddNoteForm
// ---------------------------------------------------------------------------

function AddNoteForm({ investigationId }: { investigationId: string }) {
  const addNote = useAddNote();
  const [content, setContent] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!content.trim()) return;
    addNote.mutate(
      { investigationId, content: content.trim() },
      { onSuccess: () => setContent('') }
    );
  };

  return (
    <form onSubmit={handleSubmit} className="mt-3 border-t border-white/[0.04] pt-3">
      {addNote.isError && (
        <div className="mb-2 rounded-lg border border-red-500/20 bg-red-500/10 px-3 py-2 text-xs text-red-400">
          Failed to add note. Please try again.
        </div>
      )}
      <textarea
        value={content}
        onChange={(e) => setContent(e.target.value)}
        placeholder="Add a note..."
        rows={3}
        className="w-full rounded-lg border border-white/[0.08] bg-white/[0.03] px-3 py-2 text-xs text-content placeholder-content-muted outline-none transition-colors focus:border-cyan-500/50 resize-none"
      />
      <div className="mt-2 flex justify-end">
        <button
          type="submit"
          disabled={!content.trim() || addNote.isPending}
          className="rounded bg-cyan-500/20 px-3 py-1.5 text-xs font-medium text-cyan-400 ring-1 ring-cyan-500/30 transition-all hover:bg-cyan-500/30 disabled:opacity-40"
        >
          {addNote.isPending ? 'Saving...' : 'Add Note'}
        </button>
      </div>
    </form>
  );
}

// ---------------------------------------------------------------------------
// Panel export
// ---------------------------------------------------------------------------

export function InvestigationNotesPanel() {
  const { investigationId, investigation } = useInvestigationDetailContext();
  if (!investigation) return null;

  const notes = investigation.notes;

  return (
    <div className="space-y-3">
      <h2 className="text-xs font-semibold uppercase tracking-widest text-content-muted">
        Notes ({notes.length})
      </h2>

      <div className="space-y-2">
        {notes.length > 0 ? (
          notes.map((note) => <NoteEntry key={note.id} note={note} />)
        ) : (
          <div className="rounded-lg border border-dashed border-white/[0.06] px-6 py-8 text-center">
            <p className="text-xs text-content-muted">No notes yet.</p>
            <p className="mt-1 text-[10px] text-content-muted">
              Add analyst notes to document findings and theories.
            </p>
          </div>
        )}
      </div>
      <AddNoteForm investigationId={investigationId} />
    </div>
  );
}
