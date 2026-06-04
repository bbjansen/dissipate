/**
 * Auto-dismissing toast notification used by every popup view.
 */

import { $ } from './popup.utils';

let toastTimer: ReturnType<typeof setTimeout> | null = null;

export function showToast(message: string): void {
  const toast = $('toast');
  toast.textContent = message;
  toast.classList.add('visible');
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('visible'), 2000);
}
