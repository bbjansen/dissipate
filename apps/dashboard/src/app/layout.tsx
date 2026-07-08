'use client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState, useEffect } from 'react';
import { SocketProvider } from '@/shared/providers/socket-provider';
import { ToastProvider, globalToast } from '@/shared/components/toast-provider';
import { Sidebar } from '@/shared/components/sidebar';
import { CommandPalette } from '@/shared/components/command-palette';
import { KeyboardShortcutsProvider } from '@/shared/components/keyboard-shortcuts-provider';
import { BottomBar } from '@/shared/components/bottom-bar';
import { NudgeProvider } from '@/shared/components/nudge-provider';
import { ErrorBoundary } from '@/shared/components/error-boundary';
import { ExtensionGate } from '@/shared/components/extension-gate';
import { useAuthStore } from '@/shared/stores/auth.store';
import '../globals.css';

function AuthHydrator({ children }: { children: React.ReactNode }) {
  const hydrate = useAuthStore((s) => s.hydrate);
  useEffect(() => {
    hydrate();
  }, [hydrate]);
  return <>{children}</>;
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { staleTime: 30_000, retry: 1 },
          mutations: {
            onError: (error: Error) => {
              globalToast(error.message || 'Something went wrong', 'error');
            },
          },
        },
      })
  );

  return (
    <html lang="en" className="dark" suppressHydrationWarning>
      <body
        className="bg-[var(--bg-primary)] text-[var(--text-primary)] h-screen flex antialiased"
        suppressHydrationWarning
      >
        <QueryClientProvider client={queryClient}>
          <ToastProvider>
            <SocketProvider>
              <AuthHydrator>
                <ExtensionGate>
                  <CommandPalette />
                  <KeyboardShortcutsProvider />
                  <Sidebar />
                  <main className="flex-1 min-w-0 overflow-hidden pb-7 flex flex-col">
                    <ErrorBoundary>
                      <NudgeProvider>{children}</NudgeProvider>
                    </ErrorBoundary>
                  </main>
                  <BottomBar />
                </ExtensionGate>
              </AuthHydrator>
            </SocketProvider>
          </ToastProvider>
        </QueryClientProvider>
      </body>
    </html>
  );
}
