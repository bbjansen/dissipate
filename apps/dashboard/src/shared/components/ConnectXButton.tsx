'use client';

import { useAuthStore } from '@/shared/stores/auth.store';

interface ConnectXButtonProps {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export function ConnectXButton({ size = 'md', className = '' }: ConnectXButtonProps) {
  const connectWithX = useAuthStore((s) => s.connectWithX);

  const sizeClasses = {
    sm: 'px-3 py-1.5 text-xs',
    md: 'px-4 py-2 text-sm',
    lg: 'px-6 py-3 text-base',
  };

  return (
    <button
      type="button"
      onClick={connectWithX}
      className={`inline-flex items-center gap-2 rounded-lg bg-white text-black font-semibold transition-all hover:bg-gray-100 active:scale-[0.98] ${sizeClasses[size]} ${className}`}
    >
      <svg className="h-4 w-4" viewBox="0 0 24 24" fill="currentColor">
        <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
      </svg>
      Connect with X
    </button>
  );
}
