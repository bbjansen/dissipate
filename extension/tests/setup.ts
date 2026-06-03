import { readFileSync } from 'fs';
import { resolve } from 'path';
import 'fake-indexeddb/auto';

// Minimal Worker stub for unit tests (service worker imports Worker at module level)
if (typeof globalThis.Worker === 'undefined') {
  (globalThis as Record<string, unknown>).Worker = class MockWorker {
    postMessage() {}
    terminate() {}
    addEventListener() {}
    removeEventListener() {}
    dispatchEvent() { return true; }
    onmessage = null;
    onerror = null;
    onmessageerror = null;
  };
}

// Minimal chrome API stub for unit tests
const storage = new Map<string, unknown>();
const sessionStorage = new Map<string, unknown>();

function makeStorageArea(backing: Map<string, unknown>) {
  function resolveGet(keys: string[] | string | Record<string, unknown>): Record<string, unknown> {
    const result: Record<string, unknown> = {};
    if (Array.isArray(keys)) {
      for (const k of keys) result[k] = backing.get(k);
    } else if (typeof keys === 'string') {
      result[keys] = backing.get(keys);
    } else if (keys && typeof keys === 'object') {
      for (const [k, defaultValue] of Object.entries(keys)) {
        result[k] = backing.has(k) ? backing.get(k) : defaultValue;
      }
    }
    return result;
  }

  return {
    get: (keys: string[] | string | Record<string, unknown>, cb?: (result: Record<string, unknown>) => void): Promise<Record<string, unknown>> | void => {
      const result = resolveGet(keys);
      if (typeof cb === 'function') {
        cb(result);
        return;
      }
      return Promise.resolve(result);
    },
    set: (items: Record<string, unknown>, cb?: () => void): Promise<void> | void => {
      for (const [k, v] of Object.entries(items)) {
        if (v === undefined) backing.delete(k);
        else backing.set(k, v);
      }
      if (typeof cb === 'function') {
        cb();
        return;
      }
      return Promise.resolve();
    },
    remove: (keys: string | string[], cb?: () => void): Promise<void> | void => {
      const list = Array.isArray(keys) ? keys : [keys];
      for (const k of list) backing.delete(k);
      if (typeof cb === 'function') {
        cb();
        return;
      }
      return Promise.resolve();
    },
    getBytesInUse: (_keys: unknown, cb: (n: number) => void) => cb(0),
  };
}

(globalThis as Record<string, unknown>).chrome = {
  storage: {
    local: makeStorageArea(storage),
    session: makeStorageArea(sessionStorage),
    onChanged: {
      addListener: () => {},
      removeListener: () => {},
    },
  },
  runtime: {
    id: 'dissipate-test-extension-id',
    sendMessage: () => {},
    onMessage: {
      addListener: () => {},
    },
    onInstalled: {
      addListener: () => {},
    },
  },
  alarms: {
    create: () => {},
    onAlarm: { addListener: () => {} },
  },
};

// wa-sqlite loads its WASM via fetch(). In JSDOM/Node, we intercept
// requests for .wasm files and serve them from disk.
// wa-sqlite is hoisted to the workspace root node_modules via pnpm's
// node-linker=hoisted setting, so we probe multiple candidate directories.
const originalFetch = globalThis.fetch;
globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
  const url = input instanceof URL ? input.href : String(input);
  if (url.endsWith('.wasm') || url.endsWith('.mjs') || url.includes('wa-sqlite')) {
    // Map the URL to a local file path
    const filename = url.split('/').pop()!;
    const setupDir = new URL(import.meta.url).pathname;
    // Probe: extension/node_modules, then walk up to workspace root node_modules
    const candidates = [
      resolve(setupDir, '../../node_modules/wa-sqlite/dist'),       // extension/node_modules
      resolve(setupDir, '../../../node_modules/wa-sqlite/dist'),     // workspace root (worktree)
      resolve(setupDir, '../../../../node_modules/wa-sqlite/dist'),  // monorepo root
    ];
    for (const wasmDir of candidates) {
      const filePath = resolve(wasmDir, filename);
      try {
        const buffer = readFileSync(filePath);
        const contentType = filename.endsWith('.wasm')
          ? 'application/wasm'
          : 'text/javascript';
        return new Response(buffer, {
          status: 200,
          headers: { 'Content-Type': contentType },
        });
      } catch {
        // Try next candidate
      }
    }
  }
  return originalFetch(input, init);
};
