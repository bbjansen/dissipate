/* eslint-disable react-hooks/set-state-in-effect -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */
'use client';

import { createContext, useEffect, useState, type ReactNode } from 'react';
import { io, type Socket } from 'socket.io-client';
import type { ConnectionStatus } from '@/shared/types/socket.types';

export interface SocketContextValue {
  socket: Socket | null;
  status: ConnectionStatus;
}

export const SocketContext = createContext<SocketContextValue>({
  socket: null,
  status: 'disconnected',
});

const WS_URL = process.env.NEXT_PUBLIC_WS_URL ?? 'http://localhost:3002';
const WS_KEY = process.env.NEXT_PUBLIC_WS_KEY ?? '';

interface Props {
  children: ReactNode;
}

export function SocketProvider({ children }: Props) {
  const [socket, setSocket] = useState<Socket | null>(null);
  const [status, setStatus] = useState<ConnectionStatus>('disconnected');

  useEffect(() => {
    if (!WS_KEY) {
      setStatus('disconnected');
      return;
    }

    const newSocket = io(WS_URL, {
      withCredentials: true,
      transports: ['websocket'],
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
      auth: { token: WS_KEY },
    });

    newSocket.on('connect', () => setStatus('connected'));
    newSocket.on('disconnect', () => setStatus('disconnected'));
    newSocket.on('reconnect_attempt', () => setStatus('connecting'));

    setSocket(newSocket);
    setStatus('connecting');

    return () => {
      newSocket.disconnect();
      setSocket(null);
    };
  }, []);

  return <SocketContext.Provider value={{ socket, status }}>{children}</SocketContext.Provider>;
}
