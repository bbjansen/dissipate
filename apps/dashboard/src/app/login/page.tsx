'use client';

import { ConnectXButton } from '@/shared/components/connect-x-button';

export default function LoginPage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-surface">
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute left-1/2 top-1/3 h-[420px] w-[420px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-cyan-500/5 blur-[100px]" />
      </div>

      <div className="relative z-10 flex flex-col items-center gap-6 text-center">
        <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-cyan-500/10 border border-cyan-500/20">
          <svg
            className="h-8 w-8 text-cyan-400"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z"
            />
          </svg>
        </div>

        <div>
          <h1 className="text-2xl font-bold text-[var(--text-primary)]">Welcome to Dissipate</h1>
          <p className="mt-2 text-sm text-[var(--text-secondary)]">
            Connect your X account to unlock workspaces, investigations, reports, and more.
          </p>
        </div>

        <ConnectXButton size="lg" />

        <p className="mt-4 max-w-xs text-xs text-[var(--text-muted)]">
          By connecting, you agree to share your public X profile data. Your data helps power
          coordinated inauthentic behavior detection.
        </p>
      </div>
    </main>
  );
}
