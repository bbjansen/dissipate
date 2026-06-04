/* eslint-disable jsx-a11y/no-autofocus, max-lines -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */
'use client';

import { useState, useMemo } from 'react';
import Link from 'next/link';
import {
  useAddItem,
  useRemoveItem,
  useTogglePin,
  type InvestigationItem,
} from '../hooks/use-investigations';
import { ConfirmDialog } from '@/shared/components/confirm-dialog';
import { useInvestigationDetailContext } from '../context/investigation-detail-context';

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const ITEM_TYPES = ['observation', 'account', 'campaign', 'entity', 'alert'] as const;

const ITEM_TYPE_STYLES: Record<string, string> = {
  observation: 'bg-blue-500/15 text-blue-400',
  account: 'bg-emerald-500/15 text-emerald-400',
  campaign: 'bg-purple-500/15 text-purple-400',
  entity: 'bg-amber-500/15 text-amber-400',
  alert: 'bg-red-500/15 text-red-400',
};

const ITEM_TYPE_ICON_PATHS: Record<string, string> = {
  observation:
    'M2.036 12.322a1.012 1.012 0 010-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178zM15 12a3 3 0 11-6 0 3 3 0 016 0z',
  account:
    'M15.75 6a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0zM4.501 20.118a7.5 7.5 0 0114.998 0A17.933 17.933 0 0112 21.75c-2.676 0-5.216-.584-7.499-1.632z',
  campaign:
    'M3 3v1.5M3 21v-6m0 0l2.77-.693a9 9 0 016.208.682l.108.054a9 9 0 006.086.71l3.114-.732a48.524 48.524 0 01-.005-10.499l-3.11.732a9 9 0 01-6.085-.711l-.108-.054a9 9 0 00-6.208-.682L3 4.5M3 15V4.5',
  entity:
    'M2.25 21h19.5m-18-18v18m10.5-18v18m6-13.5V21M6.75 6.75h.75m-.75 3h.75m-.75 3h.75m3-6h.75m-.75 3h.75m-.75 3h.75M6.75 21v-3.375c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125V21M3 3h12m-.75 4.5H21m-3.75 3.75h.008v.008h-.008v-.008zm0 3h.008v.008h-.008v-.008zm0 3h.008v.008h-.008v-.008z',
  alert:
    'M14.857 17.082a23.848 23.848 0 005.454-1.31A8.967 8.967 0 0118 9.75v-.7V9A6 6 0 006 9v.75a8.967 8.967 0 01-2.312 6.022c1.733.64 3.56 1.085 5.455 1.31m5.714 0a24.255 24.255 0 01-5.714 0m5.714 0a3 3 0 11-5.714 0',
};

const ITEM_TYPE_LINK_PREFIX: Record<string, string> = {
  observation: '/activity',
  account: '/accounts',
  campaign: '/campaigns',
  entity: '/entities',
  alert: '/alerts',
};

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function formatRelative(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  const months = Math.floor(days / 30);
  return `${months}mo ago`;
}

// ---------------------------------------------------------------------------
// EvidenceItem
// ---------------------------------------------------------------------------

function EvidenceItem({
  item,
  onPin,
  onRemove,
}: {
  item: InvestigationItem;
  onPin: () => void;
  onRemove: () => void;
}) {
  const [showRemoveConfirm, setShowRemoveConfirm] = useState(false);
  const linkPrefix = ITEM_TYPE_LINK_PREFIX[item.item_type];

  return (
    <>
      <div
        className={`group flex items-start gap-3 rounded-lg p-3 transition-all ${
          item.pinned
            ? 'border border-cyan-500/20 bg-cyan-500/[0.03]'
            : 'border border-white/[0.04] bg-white/[0.02] hover:bg-white/[0.04]'
        }`}
      >
        {item.pinned && (
          <svg
            className="mt-0.5 h-3 w-3 shrink-0 text-cyan-400"
            fill="currentColor"
            viewBox="0 0 24 24"
          >
            <path d="M16 12V4h1V2H7v2h1v8l-2 2v2h5.2v6h1.6v-6H18v-2l-2-2z" />
          </svg>
        )}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span
              className={`inline-flex rounded px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider ${ITEM_TYPE_STYLES[item.item_type] ?? 'bg-gray-500/15 text-content-secondary'}`}
            >
              {item.item_type}
            </span>
            <span className="truncate text-xs font-medium text-content">
              {item.label || item.item_id}
            </span>
            <span className="ml-auto shrink-0 text-[10px] font-mono tabular-nums text-content-muted">
              {formatRelative(item.added_at)}
            </span>
          </div>
          {item.notes && (
            <p className="mt-1 text-xs text-content-muted line-clamp-2">{item.notes}</p>
          )}
          <div className="mt-0.5 flex items-center gap-2">
            <p className="text-[10px] font-mono text-content-muted truncate">{item.item_id}</p>
            {linkPrefix && (
              <Link
                href={`${linkPrefix}/${item.item_id}`}
                onClick={(e) => e.stopPropagation()}
                className="text-[10px] text-cyan-500/60 transition-colors hover:text-cyan-400"
                title="View source"
              >
                <svg
                  className="h-3 w-3"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2}
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M13.5 6H5.25A2.25 2.25 0 003 8.25v10.5A2.25 2.25 0 005.25 21h10.5A2.25 2.25 0 0018 18.75V10.5m-10.5 6L21 3m0 0h-5.25M21 3v5.25"
                  />
                </svg>
              </Link>
            )}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100">
          <button
            type="button"
            onClick={onPin}
            title={item.pinned ? 'Unpin' : 'Pin'}
            className="rounded p-1 text-content-muted transition-colors hover:bg-white/[0.06] hover:text-cyan-400"
          >
            <svg
              className="h-3 w-3"
              fill={item.pinned ? 'currentColor' : 'none'}
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path d="M16 12V4h1V2H7v2h1v8l-2 2v2h5.2v6h1.6v-6H18v-2l-2-2z" />
            </svg>
          </button>
          <button
            type="button"
            onClick={() => setShowRemoveConfirm(true)}
            className="rounded p-1 text-content-muted transition-colors hover:bg-red-500/10 hover:text-red-400"
            title="Remove evidence"
          >
            <svg
              className="h-3 w-3"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
      </div>

      {showRemoveConfirm && (
        <ConfirmDialog
          title="Remove Evidence"
          message={`Remove "${item.label || item.item_id}" from this investigation? This does not delete the original item.`}
          confirmLabel="Remove"
          confirmStyle="danger"
          onConfirm={() => {
            onRemove();
            setShowRemoveConfirm(false);
          }}
          onCancel={() => setShowRemoveConfirm(false)}
        />
      )}
    </>
  );
}

// ---------------------------------------------------------------------------
// AddItemForm
// ---------------------------------------------------------------------------

function AddItemForm({ investigationId }: { investigationId: string }) {
  const addItem = useAddItem();
  const [itemType, setItemType] = useState<string>('observation');
  const [itemId, setItemId] = useState('');
  const [label, setLabel] = useState('');
  const [notes, setNotes] = useState('');
  const [expanded, setExpanded] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!itemId.trim()) return;
    addItem.mutate(
      {
        investigationId,
        item_type: itemType,
        item_id: itemId.trim(),
        label: label.trim() || undefined,
        notes: notes.trim() || undefined,
      },
      {
        onSuccess: () => {
          setItemId('');
          setLabel('');
          setNotes('');
          setExpanded(false);
        },
      }
    );
  };

  if (!expanded) {
    return (
      <button
        type="button"
        onClick={() => setExpanded(true)}
        className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-white/[0.08] py-2.5 text-xs text-content-muted transition-colors hover:border-white/[0.15] hover:text-content"
      >
        <svg
          className="h-3.5 w-3.5"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={2}
        >
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
        </svg>
        Add Evidence
      </button>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-lg border border-white/[0.08] bg-white/[0.02] p-3 space-y-2.5"
    >
      <div className="flex gap-2">
        <select
          value={itemType}
          onChange={(e) => setItemType(e.target.value)}
          className="rounded border border-white/[0.08] bg-white/[0.03] px-2 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-content outline-none"
        >
          {ITEM_TYPES.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
        <input
          type="text"
          value={itemId}
          onChange={(e) => setItemId(e.target.value)}
          placeholder="ID (UUID or identifier)"
          autoFocus
          className="flex-1 rounded border border-white/[0.08] bg-white/[0.03] px-2.5 py-1.5 text-xs text-content placeholder-content-muted outline-none focus:border-cyan-500/50"
        />
      </div>
      <input
        type="text"
        value={label}
        onChange={(e) => setLabel(e.target.value)}
        placeholder="Label (optional)"
        className="w-full rounded border border-white/[0.08] bg-white/[0.03] px-2.5 py-1.5 text-xs text-content placeholder-content-muted outline-none focus:border-cyan-500/50"
      />
      <textarea
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
        placeholder="Notes (optional)"
        rows={2}
        className="w-full rounded border border-white/[0.08] bg-white/[0.03] px-2.5 py-1.5 text-xs text-content placeholder-content-muted outline-none focus:border-cyan-500/50 resize-none"
      />
      {addItem.isError && (
        <div className="rounded-lg border border-red-500/20 bg-red-500/10 px-3 py-2 text-xs text-red-400">
          Failed to add evidence. Please try again.
        </div>
      )}
      <div className="flex justify-end gap-2">
        <button
          type="button"
          onClick={() => setExpanded(false)}
          className="rounded px-3 py-1.5 text-xs text-content-muted transition-colors hover:text-content"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={!itemId.trim() || addItem.isPending}
          className="rounded bg-cyan-500/20 px-3 py-1.5 text-xs font-medium text-cyan-400 ring-1 ring-cyan-500/30 transition-all hover:bg-cyan-500/30 disabled:opacity-40"
        >
          {addItem.isPending ? 'Adding...' : 'Add'}
        </button>
      </div>
    </form>
  );
}

// ---------------------------------------------------------------------------
// CollapsibleGroup
// ---------------------------------------------------------------------------

function CollapsibleGroup({
  type,
  items,
  investigationId,
  defaultOpen,
}: {
  type: string;
  items: InvestigationItem[];
  investigationId: string;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen ?? true);
  const removeItem = useRemoveItem();
  const togglePin = useTogglePin();

  const iconPath = ITEM_TYPE_ICON_PATHS[type];

  return (
    <div>
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="flex w-full items-center gap-2 rounded-md px-1 py-1 text-left transition-colors hover:bg-white/[0.02]"
      >
        <svg
          className={`h-3 w-3 text-content-muted transition-transform ${open ? 'rotate-90' : ''}`}
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={2}
        >
          <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 4.5l7.5 7.5-7.5 7.5" />
        </svg>
        {iconPath && (
          <svg
            className={`h-3 w-3 ${ITEM_TYPE_STYLES[type]?.includes('text-') ? ITEM_TYPE_STYLES[type].split(' ').find((c) => c.startsWith('text-')) : 'text-content-secondary'}`}
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={1.5}
          >
            <path strokeLinecap="round" strokeLinejoin="round" d={iconPath} />
          </svg>
        )}
        <span
          className={`inline-flex rounded px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider ${ITEM_TYPE_STYLES[type] ?? 'bg-gray-500/15 text-content-secondary'}`}
        >
          {type}s
        </span>
        <span className="font-mono tabular-nums text-[10px] text-content-muted">
          {items.length}
        </span>
      </button>
      {open && (
        <div className="mt-1.5 space-y-1.5 pl-2">
          {items.map((item) => (
            <EvidenceItem
              key={item.id}
              item={item}
              onPin={() => togglePin.mutate({ investigationId, itemId: item.id })}
              onRemove={() => removeItem.mutate({ investigationId, itemId: item.id })}
            />
          ))}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// EvidenceBoard
// ---------------------------------------------------------------------------

function EvidenceBoard({
  investigationId,
  items,
}: {
  investigationId: string;
  items: InvestigationItem[];
}) {
  const removeItem = useRemoveItem();
  const togglePin = useTogglePin();

  const pinnedItems = useMemo(() => items.filter((i) => i.pinned), [items]);
  const unpinnedItems = useMemo(() => items.filter((i) => !i.pinned), [items]);

  const groupedItems = useMemo(() => {
    const groups: Record<string, InvestigationItem[]> = {};
    for (const item of unpinnedItems) {
      const key = item.item_type;
      if (!groups[key]) groups[key] = [];
      groups[key].push(item);
    }
    return groups;
  }, [unpinnedItems]);

  const typeOrder = ['observation', 'account', 'campaign', 'entity', 'alert'];
  const sortedGroupKeys = Object.keys(groupedItems).sort(
    (a, b) => typeOrder.indexOf(a) - typeOrder.indexOf(b)
  );

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-xs font-semibold uppercase tracking-widest text-content-muted">
          Evidence Board
        </h2>
        <span className="text-[10px] font-mono tabular-nums text-content-muted">
          {items.length} items
        </span>
      </div>

      {/* Pinned items */}
      {pinnedItems.length > 0 && (
        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-widest text-cyan-500">
            <svg className="h-3 w-3" fill="currentColor" viewBox="0 0 24 24">
              <path d="M16 12V4h1V2H7v2h1v8l-2 2v2h5.2v6h1.6v-6H18v-2l-2-2z" />
            </svg>
            Pinned
          </div>
          {pinnedItems.map((item) => (
            <EvidenceItem
              key={item.id}
              item={item}
              onPin={() => togglePin.mutate({ investigationId, itemId: item.id })}
              onRemove={() => removeItem.mutate({ investigationId, itemId: item.id })}
            />
          ))}
        </div>
      )}

      {/* Grouped unpinned items with collapsible headers */}
      {sortedGroupKeys.map((type) => (
        <CollapsibleGroup
          key={type}
          type={type}
          items={groupedItems[type]}
          investigationId={investigationId}
          defaultOpen
        />
      ))}

      {items.length === 0 && (
        <div className="rounded-lg border border-dashed border-white/[0.06] px-6 py-8 text-center">
          <svg
            className="mx-auto h-8 w-8 text-gray-700 mb-2"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={1}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z"
            />
          </svg>
          <p className="text-xs text-content-muted">No evidence collected yet.</p>
          <p className="mt-1 text-[10px] text-content-muted">
            Add observations, accounts, campaigns, or entities to build your case.
          </p>
        </div>
      )}

      <AddItemForm investigationId={investigationId} />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Panel export
// ---------------------------------------------------------------------------

export function EvidenceBoardPanel() {
  const { investigationId, investigation } = useInvestigationDetailContext();
  if (!investigation) return null;
  return <EvidenceBoard investigationId={investigationId} items={investigation.items} />;
}
