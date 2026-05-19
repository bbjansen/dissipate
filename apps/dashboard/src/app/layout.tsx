'use client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useState } from 'react'
import { SocketProvider } from '@/shared/providers/SocketProvider'
import { ToastProvider } from '@/shared/components/ToastProvider'
import { Sidebar } from '@/shared/components/Sidebar'
import { CommandPalette } from '@/shared/components/CommandPalette'
import { KeyboardShortcutsProvider } from '@/shared/components/KeyboardShortcutsProvider'
import { BottomBar } from '@/shared/components/BottomBar'
import '../globals.css'

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(() => new QueryClient({
    defaultOptions: { queries: { staleTime: 30_000, retry: 1 } },
  }))

  return (
    <html lang="en" className="dark" suppressHydrationWarning>
      <body className="bg-[var(--bg-primary)] text-[var(--text-primary)] h-screen flex antialiased" suppressHydrationWarning>
        <QueryClientProvider client={queryClient}>
          <ToastProvider>
            <SocketProvider>
              <CommandPalette />
              <KeyboardShortcutsProvider />
              <Sidebar />
              <main className="flex-1 min-w-0 overflow-hidden pb-7">
                {children}
              </main>
              <BottomBar />
            </SocketProvider>
          </ToastProvider>
        </QueryClientProvider>
      </body>
    </html>
  )
}
