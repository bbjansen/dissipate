'use client';

import { useEffect, useRef, useCallback, useState } from 'react';
import { useRouter } from 'next/navigation';

export interface ShortcutDefinition {
  keys: string;
  label: string;
  description: string;
  action: () => void;
}

const G_PREFIX_TIMEOUT_MS = 500;

export function useKeyboardShortcuts() {
  const router = useRouter();
  const [helpOpen, setHelpOpen] = useState(false);
  const gPrefixActiveRef = useRef(false);
  const gPrefixTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const toggleHelp = useCallback(() => {
    setHelpOpen((prev) => !prev);
  }, []);

  const closeHelp = useCallback(() => {
    setHelpOpen(false);
  }, []);

  const shortcuts: ShortcutDefinition[] = [
    {
      keys: 'g c',
      label: 'g c',
      description: 'Go to Campaigns',
      action: () => router.push('/campaigns'),
    },
    {
      keys: 'g a',
      label: 'g a',
      description: 'Go to Accounts',
      action: () => router.push('/accounts'),
    },
    {
      keys: 'g n',
      label: 'g n',
      description: 'Go to Network',
      action: () => router.push('/network'),
    },
    {
      keys: 'g e',
      label: 'g e',
      description: 'Go to Entities',
      action: () => router.push('/entities'),
    },
    {
      keys: 'g l',
      label: 'g l',
      description: 'Go to Alerts',
      action: () => router.push('/alerts'),
    },
    {
      keys: 'g w',
      label: 'g w',
      description: 'Go to Workspace',
      action: () => router.push('/workspace'),
    },
    {
      keys: 'g r',
      label: 'g r',
      description: 'Go to Reports',
      action: () => router.push('/reports'),
    },
    { keys: 'g h', label: 'g h', description: 'Go to Home', action: () => router.push('/') },
    { keys: '?', label: '?', description: 'Show keyboard shortcuts', action: toggleHelp },
    {
      keys: 'Escape',
      label: 'Esc',
      description: 'Close any open modal or panel',
      action: closeHelp,
    },
  ];

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement;
      const isInput =
        target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.tagName === 'SELECT' ||
        target.isContentEditable;

      if (isInput) return;

      if (e.key === 'Escape') {
        setHelpOpen(false);
        return;
      }

      if (e.key === '?' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        setHelpOpen((prev) => !prev);
        return;
      }

      if (e.key === 'g' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        gPrefixActiveRef.current = true;
        if (gPrefixTimerRef.current) clearTimeout(gPrefixTimerRef.current);
        gPrefixTimerRef.current = setTimeout(() => {
          gPrefixActiveRef.current = false;
        }, G_PREFIX_TIMEOUT_MS);
        return;
      }

      if (gPrefixActiveRef.current && !e.metaKey && !e.ctrlKey && !e.altKey) {
        gPrefixActiveRef.current = false;
        if (gPrefixTimerRef.current) {
          clearTimeout(gPrefixTimerRef.current);
          gPrefixTimerRef.current = null;
        }

        switch (e.key) {
          case 'c':
            e.preventDefault();
            router.push('/campaigns');
            break;
          case 'a':
            e.preventDefault();
            router.push('/accounts');
            break;
          case 'n':
            e.preventDefault();
            router.push('/network');
            break;
          case 'e':
            e.preventDefault();
            router.push('/entities');
            break;
          case 'l':
            e.preventDefault();
            router.push('/alerts');
            break;
          case 'w':
            e.preventDefault();
            router.push('/workspace');
            break;
          case 'r':
            e.preventDefault();
            router.push('/reports');
            break;
          case 'h':
            e.preventDefault();
            router.push('/');
            break;
        }
      }
    }

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      if (gPrefixTimerRef.current) clearTimeout(gPrefixTimerRef.current);
    };
  }, [router]);

  return { helpOpen, closeHelp, toggleHelp, shortcuts };
}
