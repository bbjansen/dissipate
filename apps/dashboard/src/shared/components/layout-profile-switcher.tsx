/* eslint-disable max-lines -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */
'use client';

import { useState, useCallback, useRef, useEffect } from 'react';
import { useLayoutProfiles, type LayoutProfile } from '@/shared/hooks/use-layout-profiles.hook';
import { useToast } from '@/shared/components/toast-provider';
import { useAuthStore } from '@/shared/stores/auth.store';

interface Props {
  page: string;
  userId?: string;
  currentLayoutData?: unknown;
}

type DropdownView = 'list' | 'new' | 'rename';

export function LayoutProfileSwitcher({ page, userId, currentLayoutData }: Props) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const {
    profiles,
    activeProfile,
    isOffline,
    saveProfile,
    updateProfile,
    deleteProfile,
    setDefault,
    duplicateProfile,
    toggleShare,
    isSaving,
  } = useLayoutProfiles(page, userId);
  const { toast } = useToast();

  const [open, setOpen] = useState(false);
  const [view, setView] = useState<DropdownView>('list');
  const [inputValue, setInputValue] = useState('');
  const [renameTarget, setRenameTarget] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Close on outside click
  useEffect(() => {
    if (!open) return;
    function handleClick(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
        resetView();
      }
    }
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [open]);

  // Focus input when switching to new/rename views
  useEffect(() => {
    if ((view === 'new' || view === 'rename') && inputRef.current) {
      inputRef.current.focus();
    }
  }, [view]);

  function resetView() {
    setView('list');
    setInputValue('');
    setRenameTarget(null);
    setConfirmDelete(null);
  }

  const handleSwitch = useCallback(
    async (id: string) => {
      try {
        await setDefault(id);
        toast('Profile activated', 'success');
        setOpen(false);
        resetView();
      } catch {
        toast('Failed to switch profile', 'error');
      }
    },
    [setDefault, toast]
  );

  const handleCreate = useCallback(async () => {
    const name = inputValue.trim();
    if (!name) return;
    try {
      const created = await saveProfile(name, currentLayoutData ?? {});
      if (created) {
        await setDefault(created.id);
      }
      toast(`Profile "${name}" created`, 'success');
      setOpen(false);
      resetView();
    } catch {
      toast('Failed to create profile', 'error');
    }
  }, [inputValue, currentLayoutData, saveProfile, setDefault, toast]);

  const handleRename = useCallback(async () => {
    const name = inputValue.trim();
    if (!name || !renameTarget) return;
    try {
      await updateProfile(renameTarget, { name });
      toast('Profile renamed', 'success');
      resetView();
    } catch {
      toast('Failed to rename profile', 'error');
    }
  }, [inputValue, renameTarget, updateProfile, toast]);

  const handleDelete = useCallback(
    async (id: string) => {
      try {
        await deleteProfile(id);
        toast('Profile deleted', 'success');
        setConfirmDelete(null);
      } catch {
        toast('Failed to delete profile', 'error');
      }
    },
    [deleteProfile, toast]
  );

  const handleDuplicate = useCallback(
    async (profile: LayoutProfile) => {
      try {
        await duplicateProfile(profile.id, `${profile.name} (copy)`);
        toast('Profile duplicated', 'success');
      } catch {
        toast('Failed to duplicate profile', 'error');
      }
    },
    [duplicateProfile, toast]
  );

  const handleToggleShare = useCallback(
    async (id: string) => {
      try {
        await toggleShare(id);
        toast('Share setting updated', 'success');
      } catch {
        toast('Failed to update share setting', 'error');
      }
    },
    [toggleShare, toast]
  );

  const startRename = useCallback((profile: LayoutProfile) => {
    setRenameTarget(profile.id);
    setInputValue(profile.name);
    setView('rename');
  }, []);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        if (view === 'new') handleCreate();
        else if (view === 'rename') handleRename();
      }
      if (e.key === 'Escape') {
        if (view !== 'list') {
          resetView();
        } else {
          setOpen(false);
        }
      }
    },
    [view, handleCreate, handleRename]
  );

  const activeName = activeProfile?.name ?? 'Default';
  const totalProfileCount =
    profiles.user.length + profiles.defaults.length + profiles.shared.length;

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => {
          if (!isAuthenticated) return;
          setOpen((prev) => !prev);
          if (open) resetView();
        }}
        disabled={!isAuthenticated}
        title={!isAuthenticated ? 'Connect with X to use this feature' : undefined}
        className={`flex items-center gap-1.5 rounded px-2 py-0.5 text-[10px] font-medium transition-all ${
          !isAuthenticated
            ? 'opacity-50 cursor-not-allowed'
            : open
              ? 'bg-cyan-500/10 text-cyan-300'
              : activeProfile
                ? 'text-accent hover:text-cyan-300 hover:bg-cyan-500/5'
                : 'text-content-secondary hover:text-content hover:bg-white/[0.04]'
        }`}
      >
        <svg
          className="h-3 w-3 flex-shrink-0"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={2}
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M3.75 6A2.25 2.25 0 016 3.75h2.25A2.25 2.25 0 0110.5 6v2.25a2.25 2.25 0 01-2.25 2.25H6a2.25 2.25 0 01-2.25-2.25V6zM3.75 15.75A2.25 2.25 0 016 13.5h2.25a2.25 2.25 0 012.25 2.25V18a2.25 2.25 0 01-2.25 2.25H6A2.25 2.25 0 013.75 18v-2.25zM13.5 6a2.25 2.25 0 012.25-2.25H18A2.25 2.25 0 0120.25 6v2.25A2.25 2.25 0 0118 10.5h-2.25a2.25 2.25 0 01-2.25-2.25V6zM13.5 15.75a2.25 2.25 0 012.25-2.25H18a2.25 2.25 0 012.25 2.25V18A2.25 2.25 0 0118 20.25h-2.25A2.25 2.25 0 0113.5 18v-2.25z"
          />
        </svg>
        <span className="truncate max-w-[100px]">{activeName}</span>
        {totalProfileCount > 0 && (
          <span className="rounded-full bg-white/[0.06] px-1 py-px text-[8px] font-mono text-content-muted tabular-nums">
            {totalProfileCount}
          </span>
        )}
        {isSaving && (
          <span className="ml-0.5 h-1.5 w-1.5 rounded-full bg-amber-400 animate-pulse" />
        )}
        {isOffline && <span className="ml-0.5 text-[8px] text-amber-500">(offline)</span>}
        <svg
          className={`h-2.5 w-2.5 transition-transform ${open ? 'rotate-180' : ''}`}
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={2}
        >
          <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 15.75l7.5-7.5 7.5 7.5" />
        </svg>
      </button>

      {open && isAuthenticated && (
        <div className="absolute right-0 top-full z-[60] mt-2 w-72 rounded-lg border border-border bg-surface-secondary shadow-xl shadow-black/40">
          {/* Input view for create/rename */}
          {(view === 'new' || view === 'rename') && (
            <div className="border-b border-border p-3">
              <label className="mb-1 block text-[10px] font-medium uppercase tracking-wider text-content-muted">
                {view === 'new' ? 'New Profile Name' : 'Rename Profile'}
              </label>
              <div className="flex gap-2">
                <input
                  ref={inputRef}
                  type="text"
                  value={inputValue}
                  onChange={(e) => setInputValue(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder={view === 'new' ? 'My layout...' : 'New name...'}
                  className="flex-1 rounded-md border border-border bg-surface-card-hover px-2.5 py-1.5 text-xs text-content placeholder-content-muted transition-colors focus:border-border-accent focus:outline-none focus:ring-1 focus:ring-cyan-500/30"
                />
                <button
                  type="button"
                  onClick={view === 'new' ? handleCreate : handleRename}
                  disabled={!inputValue.trim()}
                  className="rounded-md bg-cyan-600 px-3 py-1.5 text-[10px] font-semibold text-white transition-colors hover:bg-cyan-500 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {view === 'new' ? 'Save' : 'Rename'}
                </button>
              </div>
              <button
                type="button"
                onClick={resetView}
                className="mt-1.5 text-[10px] text-content-muted hover:text-content transition-colors"
              >
                Cancel
              </button>
            </div>
          )}

          {/* Profile lists */}
          {view === 'list' && (
            <div className="max-h-80 overflow-y-auto">
              {/* My Profiles */}
              {profiles.user.length > 0 && (
                <div className="p-2">
                  <div className="flex items-center justify-between px-2 py-1">
                    <span className="text-[9px] font-semibold uppercase tracking-widest text-content-muted">
                      My Profiles
                    </span>
                    <span className="text-[9px] font-mono text-content-muted">
                      {profiles.user.length}
                    </span>
                  </div>
                  {profiles.user.map((profile) => (
                    <ProfileRow
                      key={profile.id}
                      profile={profile}
                      isActive={activeProfile?.id === profile.id}
                      editable
                      onSwitch={() => handleSwitch(profile.id)}
                      onRename={() => startRename(profile)}
                      onDuplicate={() => handleDuplicate(profile)}
                      onDelete={() => {
                        if (confirmDelete === profile.id) {
                          handleDelete(profile.id);
                        } else {
                          setConfirmDelete(profile.id);
                        }
                      }}
                      confirmingDelete={confirmDelete === profile.id}
                      onToggleShare={() => handleToggleShare(profile.id)}
                      isShared={profile.is_shared}
                    />
                  ))}
                </div>
              )}

              {/* Role Defaults */}
              {profiles.defaults.length > 0 && (
                <div className="border-t border-border p-2">
                  <div className="flex items-center justify-between px-2 py-1">
                    <span className="text-[9px] font-semibold uppercase tracking-widest text-content-muted">
                      Role Defaults
                    </span>
                    <span className="text-[9px] font-mono text-content-muted">
                      {profiles.defaults.length}
                    </span>
                  </div>
                  {profiles.defaults.map((profile) => (
                    <ProfileRow
                      key={profile.id}
                      profile={profile}
                      isActive={activeProfile?.id === profile.id}
                      editable={false}
                      onSwitch={() => handleDuplicate(profile)}
                      onDuplicate={() => handleDuplicate(profile)}
                    />
                  ))}
                </div>
              )}

              {/* Shared */}
              {profiles.shared.length > 0 && (
                <div className="border-t border-border p-2">
                  <div className="flex items-center justify-between px-2 py-1">
                    <span className="text-[9px] font-semibold uppercase tracking-widest text-content-muted">
                      Shared
                    </span>
                    <span className="text-[9px] font-mono text-content-muted">
                      {profiles.shared.length}
                    </span>
                  </div>
                  {profiles.shared.map((profile) => (
                    <ProfileRow
                      key={profile.id}
                      profile={profile}
                      isActive={activeProfile?.id === profile.id}
                      editable={false}
                      onSwitch={() => handleDuplicate(profile)}
                      onDuplicate={() => handleDuplicate(profile)}
                    />
                  ))}
                </div>
              )}

              {/* Empty state */}
              {profiles.user.length === 0 &&
                profiles.defaults.length === 0 &&
                profiles.shared.length === 0 && (
                  <div className="p-4 text-center text-xs text-content-muted">
                    No layout profiles yet
                  </div>
                )}
            </div>
          )}

          {/* Footer actions */}
          {view === 'list' && (
            <div className="border-t border-border p-2 flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setView('new');
                  setInputValue('');
                }}
                className="flex-1 rounded-md border border-border bg-surface-card-hover px-2.5 py-1.5 text-[10px] font-medium text-content transition-colors hover:border-border hover:text-content"
              >
                + New Profile
              </button>
              {activeProfile && (
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await deleteProfile(activeProfile.id);
                      toast('Reset to default', 'success');
                    } catch {
                      toast('Failed to reset', 'error');
                    }
                  }}
                  className="rounded-md px-2.5 py-1.5 text-[10px] font-medium text-content-muted transition-colors hover:text-red-400"
                >
                  Reset
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// Individual profile row in the dropdown
interface ProfileRowProps {
  profile: LayoutProfile;
  isActive: boolean;
  editable: boolean;
  onSwitch: () => void;
  onRename?: () => void;
  onDuplicate?: () => void;
  onDelete?: () => void;
  confirmingDelete?: boolean;
  onToggleShare?: () => void;
  isShared?: boolean;
}

function ProfileRow({
  profile,
  isActive,
  editable,
  onSwitch,
  onRename,
  onDuplicate,
  onDelete,
  confirmingDelete,
  onToggleShare,
  isShared,
}: ProfileRowProps) {
  const [showActions, setShowActions] = useState(false);

  return (
    <div
      className={`group relative flex items-center gap-2 rounded-md px-2 py-1.5 transition-colors ${
        isActive
          ? 'bg-cyan-500/10 text-cyan-300'
          : 'text-content hover:bg-white/[0.04] hover:text-content'
      }`}
      onMouseEnter={() => setShowActions(true)}
      onMouseLeave={() => setShowActions(false)}
    >
      <button type="button" onClick={onSwitch} className="flex-1 text-left text-xs truncate">
        <span className="flex items-center gap-1.5">
          {isActive && <span className="h-1.5 w-1.5 rounded-full bg-cyan-400 flex-shrink-0" />}
          <span className="truncate">{profile.name}</span>
          {profile.role_default && (
            <span className="flex-shrink-0 rounded bg-border/50 px-1 py-0.5 text-[8px] uppercase tracking-wider text-content-muted">
              {profile.role_default}
            </span>
          )}
          {isShared && (
            <svg
              className="h-2.5 w-2.5 flex-shrink-0 text-content-muted"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M7.217 10.907a2.25 2.25 0 100 2.186m0-2.186c.18.324.283.696.283 1.093s-.103.77-.283 1.093m0-2.186l9.566-5.314m-9.566 7.5l9.566 5.314m0 0a2.25 2.25 0 103.935 2.186 2.25 2.25 0 00-3.935-2.186zm0-12.814a2.25 2.25 0 103.933-2.185 2.25 2.25 0 00-3.933 2.185z"
              />
            </svg>
          )}
        </span>
      </button>

      {editable && showActions && (
        <div className="flex items-center gap-0.5">
          {onRename && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onRename();
              }}
              className="rounded p-0.5 text-content-muted hover:text-content transition-colors"
              title="Rename"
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
                  d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L6.832 19.82a4.5 4.5 0 01-1.897 1.13l-2.685.8.8-2.685a4.5 4.5 0 011.13-1.897L16.863 4.487z"
                />
              </svg>
            </button>
          )}
          {onDuplicate && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onDuplicate();
              }}
              className="rounded p-0.5 text-content-muted hover:text-content transition-colors"
              title="Duplicate"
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
                  d="M15.75 17.25v3.375c0 .621-.504 1.125-1.125 1.125h-9.75a1.125 1.125 0 01-1.125-1.125V7.875c0-.621.504-1.125 1.125-1.125H6.75a9.06 9.06 0 011.5.124m7.5 10.376h3.375c.621 0 1.125-.504 1.125-1.125V11.25c0-4.46-3.243-8.161-7.5-8.876a9.06 9.06 0 00-1.5-.124H9.375c-.621 0-1.125.504-1.125 1.125v3.5m7.5 10.375H9.375a1.125 1.125 0 01-1.125-1.125v-9.25m12 6.625v-1.875a3.375 3.375 0 00-3.375-3.375h-1.5a1.125 1.125 0 01-1.125-1.125v-1.5a3.375 3.375 0 00-3.375-3.375H9.75"
                />
              </svg>
            </button>
          )}
          {onToggleShare && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleShare();
              }}
              className={`rounded p-0.5 transition-colors ${isShared ? 'text-accent hover:text-cyan-300' : 'text-content-muted hover:text-content'}`}
              title={isShared ? 'Unshare' : 'Share'}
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
                  d="M7.217 10.907a2.25 2.25 0 100 2.186m0-2.186c.18.324.283.696.283 1.093s-.103.77-.283 1.093m0-2.186l9.566-5.314m-9.566 7.5l9.566 5.314m0 0a2.25 2.25 0 103.935 2.186 2.25 2.25 0 00-3.935-2.186zm0-12.814a2.25 2.25 0 103.933-2.185 2.25 2.25 0 00-3.933 2.185z"
                />
              </svg>
            </button>
          )}
          {onDelete && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onDelete();
              }}
              className={`rounded p-0.5 transition-colors ${confirmingDelete ? 'text-red-400' : 'text-content-muted hover:text-red-400'}`}
              title={confirmingDelete ? 'Click again to confirm' : 'Delete'}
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
                  d="M14.74 9l-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 01-2.244 2.077H8.084a2.25 2.25 0 01-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 00-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 013.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 00-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 00-7.5 0"
                />
              </svg>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
