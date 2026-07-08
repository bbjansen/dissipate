import { Chrome } from 'lucide-react';
import { WEBSTORE_URL } from './constants';

/**
 * The single primary call to action for the extension-first product: install
 * the extension. Rendered in the hero and again in the closing CTA so both
 * point at the same swappable {@link WEBSTORE_URL}.
 */
export function InstallButton({ showIcon = true }: { showIcon?: boolean }) {
  return (
    <a
      href={WEBSTORE_URL}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center gap-2.5 rounded-lg bg-cyan-500 px-6 py-3 text-sm font-bold text-white transition-all hover:bg-cyan-400 active:scale-[0.98] shadow-lg shadow-cyan-500/20"
    >
      {showIcon && <Chrome className="h-5 w-5" strokeWidth={2} />}
      Add to Chrome — Free
    </a>
  );
}
