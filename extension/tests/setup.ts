// Minimal chrome API stub for unit tests
const storage = new Map<string, unknown>();

(globalThis as Record<string, unknown>).chrome = {
  storage: {
    local: {
      get: (keys: string[], cb: (result: Record<string, unknown>) => void) => {
        const result: Record<string, unknown> = {};
        for (const k of keys) result[k] = storage.get(k);
        cb(result);
      },
      set: (items: Record<string, unknown>, cb?: () => void) => {
        for (const [k, v] of Object.entries(items)) storage.set(k, v);
        cb?.();
      },
    },
  },
  runtime: {
    sendMessage: () => {},
  },
  alarms: {
    create: () => {},
    onAlarm: { addListener: () => {} },
  },
};
