import { readFileSync } from 'node:fs';
import type { BrowserContext, Browser, Cookie } from 'playwright';

export interface SessionProfile {
  name: string;
  cookies: string;
  stale: boolean;
}

export interface Viewport {
  width: number;
  height: number;
}

export class SessionManager {
  loadCookies(path: string): Cookie[] {
    let raw: string;
    try {
      raw = readFileSync(path, 'utf-8');
    } catch {
      throw new Error(`Cookie file not found: ${path}`);
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      throw new Error(`Invalid JSON in cookie file: ${path}`);
    }

    if (!Array.isArray(parsed)) {
      throw new Error(`Cookie file must contain a JSON array: ${path}`);
    }

    for (const cookie of parsed) {
      if (!cookie.name || !cookie.value) {
        throw new Error(
          `Cookie missing required fields (name, value): ${JSON.stringify(cookie)}`,
        );
      }
      if (!cookie.domain) {
        throw new Error(
          `Cookie missing required field (domain): ${JSON.stringify(cookie)}`,
        );
      }
    }

    return parsed as Cookie[];
  }

  randomViewport(minWidth: number, maxWidth: number): Viewport {
    const width = minWidth + Math.floor(Math.random() * (maxWidth - minWidth + 1));
    const aspectRatio = 0.5625 + Math.random() * 0.0625;
    const height = Math.round(width * aspectRatio);
    return { width, height };
  }

  nextProfile(profiles: SessionProfile[], currentIndex: number): number {
    const len = profiles.length;
    for (let i = 1; i <= len; i++) {
      const idx = (currentIndex + i) % len;
      if (!profiles[idx].stale) return idx;
    }
    return -1;
  }

  async createContext(
    browser: Browser,
    cookies: Cookie[],
    viewport: Viewport,
  ): Promise<BrowserContext> {
    const context = await browser.newContext({
      viewport,
      locale: 'en-US',
      timezoneId: 'America/New_York',
    });

    await context.addCookies(cookies);
    return context;
  }
}
