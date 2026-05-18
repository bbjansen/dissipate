'use client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useState } from 'react'
import { Toaster } from 'react-hot-toast'
import { SocketProvider } from '@/shared/providers/SocketProvider'
import { Sidebar } from '@/shared/components/Sidebar'
import { CommandPalette } from '@/shared/components/CommandPalette'
import { KeyboardShortcutsProvider } from '@/shared/components/KeyboardShortcutsProvider'
import '../globals.css'

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(() => new QueryClient({
    defaultOptions: { queries: { staleTime: 30_000, retry: 1 } },
  }))

  return (
    <html lang="en" className="dark">
      <body className="bg-gray-950 text-gray-100 h-screen flex antialiased">
        <QueryClientProvider client={queryClient}>
          <SocketProvider>
            <CommandPalette />
            <KeyboardShortcutsProvider />
            <Sidebar />
            <main className="flex-1 overflow-y-auto bg-gray-950">
              {children}
            </main>
          </SocketProvider>
          <Toaster
            position="bottom-right"
            toastOptions={{
              className: '!bg-gray-900 !text-gray-100 !border !border-gray-800 !shadow-xl',
            }}
          />
        </QueryClientProvider>
      </body>
    </html>
  )
}
