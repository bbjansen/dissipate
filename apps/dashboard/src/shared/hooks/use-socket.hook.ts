'use client';

import { useContext, useEffect } from 'react';
import { SocketContext, type SocketContextValue } from '@/shared/providers/socket-provider';

export function useSocket(): SocketContextValue {
  return useContext(SocketContext);
}

export function useSocketEvent<T = unknown>(event: string, handler: (payload: T) => void): void {
  const { socket } = useSocket();

  useEffect(() => {
    if (!socket) return;
    socket.on(event, handler);
    return () => {
      socket.off(event, handler);
    };
  }, [socket, event, handler]);
}

export function useSocketRoom(room: string): void {
  const { socket } = useSocket();

  useEffect(() => {
    if (!socket || !socket.connected) return;

    socket.emit('join', room);

    return () => {
      socket.emit('leave', room);
    };
  }, [socket, room]);
}
