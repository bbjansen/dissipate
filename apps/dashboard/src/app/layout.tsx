'use client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useState } from 'react'
import { Toaster } from 'react-hot-toast'
import { SocketProvider } from '@/shared/providers/SocketProvider'
import { ConnectionStatusIndicator } from '@/shared/components/ConnectionStatusIndicator'
import '../globals.css'

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(() => new QueryClient({
    defaultOptions: { queries: { staleTime: 30_000, retry: 1 } },
  }))

  return (
    <html lang="en">
      <body className="bg-gray-950 text-gray-100 min-h-screen">
        <QueryClientProvider client={queryClient}>
          <SocketProvider>
            <nav className="flex items-center justify-between border-b border-gray-800 px-6 py-3">
              <span className="text-sm font-semibold text-gray-300">Dissipate</span>
              <ConnectionStatusIndicator />
            </nav>
            <main>{children}</main>
          </SocketProvider>
          <Toaster position="bottom-right" />
        </QueryClientProvider>
      </body>
    </html>
  )
}
