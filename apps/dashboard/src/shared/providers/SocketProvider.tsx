'use client'

import { createContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { io, type Socket } from 'socket.io-client'
import type { ConnectionStatus } from '@/shared/types/socket.types'

export interface SocketContextValue {
  socket: Socket | null
  status: ConnectionStatus
}

export const SocketContext = createContext<SocketContextValue>({
  socket: null,
  status: 'disconnected',
})

const WS_URL = process.env.NEXT_PUBLIC_WS_URL ?? 'http://localhost:3002'
const WS_KEY = process.env.NEXT_PUBLIC_WS_KEY ?? ''

interface Props {
  children: ReactNode
}

export function SocketProvider({ children }: Props) {
  const socketRef = useRef<Socket | null>(null)
  const [status, setStatus] = useState<ConnectionStatus>('disconnected')

  useEffect(() => {
    if (!WS_KEY) {
      setStatus('disconnected')
      return
    }

    const socket = io(WS_URL, {
      withCredentials: true,
      transports: ['websocket'],
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
      auth: { token: WS_KEY },
    })
    socketRef.current = socket

    socket.on('connect', () => setStatus('connected'))
    socket.on('disconnect', () => setStatus('disconnected'))
    socket.on('reconnect_attempt', () => setStatus('connecting'))

    setStatus('connecting')

    return () => {
      socket.disconnect()
      socketRef.current = null
    }
  }, [])

  return (
    <SocketContext.Provider value={{ socket: socketRef.current, status }}>
      {children}
    </SocketContext.Provider>
  )
}
