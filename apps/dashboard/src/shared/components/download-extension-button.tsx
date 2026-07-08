'use client';

/**
 * Primary call-to-action for the extension-first funnel. The extension is
 * the product's entry point and identity — installing it (on any supported
 * platform) is what unlocks the dashboard, not an X login.
 */
export const EXTENSION_STORE_URL = 'https://chrome.google.com/webstore';

interface DownloadExtensionButtonProps {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
  label?: string;
}

export function DownloadExtensionButton({
  size = 'md',
  className = '',
  label = "Install the extension — it's free",
}: DownloadExtensionButtonProps) {
  const sizeClasses = {
    sm: 'px-3 py-1.5 text-xs',
    md: 'px-4 py-2 text-sm',
    lg: 'px-6 py-3 text-base',
  };

  return (
    <a
      href={EXTENSION_STORE_URL}
      target="_blank"
      rel="noopener noreferrer"
      className={`inline-flex items-center justify-center gap-2 rounded-lg bg-[var(--accent-primary)] font-semibold text-black transition-all hover:opacity-90 active:scale-[0.98] ${sizeClasses[size]} ${className}`}
    >
      <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M12 3v12m0 0l-4-4m4 4l4-4M4 17v2a2 2 0 002 2h12a2 2 0 002-2v-2"
        />
      </svg>
      {label}
    </a>
  );
}
