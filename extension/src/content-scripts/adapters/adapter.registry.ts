import type { PlatformAdapter } from './platform-adapter.interface';
import { TwitterAdapter } from './twitter.adapter';

const HOSTNAME_MAP: Record<string, () => PlatformAdapter> = {
  'x.com':       () => new TwitterAdapter(),
  'twitter.com': () => new TwitterAdapter(),
};

export class AdapterRegistry {
  static forHostname(hostname: string): PlatformAdapter | null {
    return HOSTNAME_MAP[hostname]?.() ?? null;
  }
}
