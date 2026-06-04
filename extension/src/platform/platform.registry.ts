import type { PlatformAdapter } from './platform.contract';

const ADAPTERS = new Map<string, PlatformAdapter>();

export const platformRegistry = {
  /**
   * Register an adapter. The adapter's hostname keys are derived from the
   * platform field; callers may also register the same adapter under multiple
   * hostname strings by calling register() again.
   */
  register(adapter: PlatformAdapter, hostnames: string[]): void {
    for (const hostname of hostnames) {
      ADAPTERS.set(hostname, adapter);
    }
  },

  /**
   * Resolve the adapter for a given hostname.
   * Returns null if no adapter is registered for that hostname.
   */
  resolve(hostname: string): PlatformAdapter | null {
    return ADAPTERS.get(hostname) ?? null;
  },

  /**
   * Returns the adapter that matches the current page's hostname, or null.
   */
  current(): PlatformAdapter | null {
    if (typeof window === 'undefined') return null;
    return platformRegistry.resolve(window.location.hostname);
  },
};
