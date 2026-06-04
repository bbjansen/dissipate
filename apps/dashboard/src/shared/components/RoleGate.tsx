'use client';

import type { ReactNode } from 'react';
import { useAuth, type UserRole } from '@/shared/hooks/useAuth.hook';

interface Props {
  allowed: UserRole[];
  children: ReactNode;
  fallback?: ReactNode;
}

export function RoleGate({ allowed, children, fallback = null }: Props) {
  const { data: user, isLoading } = useAuth();

  if (isLoading) return null;

  if (!user || !allowed.includes(user.role)) {
    return <>{fallback}</>;
  }

  return <>{children}</>;
}
