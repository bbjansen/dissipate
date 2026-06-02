import type { z } from 'zod';

export interface KVStore<T> {
  readonly key: string;
  get(): Promise<T | null>;
  set(value: T): Promise<void>;
  remove(): Promise<void>;
  onChange(cb: (next: T | null, prev: T | null) => void): () => void;
}

export type KVArea = 'local' | 'session';

export interface KVFactory {
  <T>(key: string, schema: z.ZodType<T>): KVStore<T>;
}
