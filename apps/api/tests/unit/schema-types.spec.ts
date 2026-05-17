import { describe, it, expect } from 'vitest';
import { events } from '../../../../infrastructure/database/schema/events.schema';
import { observations } from '../../../../infrastructure/database/schema/observations.schema';
import { outbox } from '../../../../infrastructure/database/schema/outbox.schema';

describe('Drizzle schema exports', () => {
  it('events table is defined', () => expect(events).toBeDefined());
  it('observations table has dp_epsilon column', () =>
    expect(observations.dp_epsilon).toBeDefined());
  it('outbox table has published_at column', () =>
    expect(outbox.published_at).toBeDefined());
});
