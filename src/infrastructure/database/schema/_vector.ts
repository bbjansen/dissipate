// src/infrastructure/database/schema/_vector.ts
// Usage: vector('column_name', 384) — not { dimensions: N }.
// The second argument is a plain number, not an options object.
// All schema files must use the number form: vector('col', 384), NOT vector('col', { dimensions: 384 }).
import { customType } from 'drizzle-orm/pg-core';

export const vector = (name: string, dimensions: number) =>
  customType<{ data: number[]; driverData: string }>({
    dataType() {
      return `vector(${dimensions})`;
    },
    toDriver(value: number[]): string {
      return `[${value.join(',')}]`;
    },
    fromDriver(value: string): number[] {
      return value.slice(1, -1).split(',').map(Number);
    },
  })(name);
