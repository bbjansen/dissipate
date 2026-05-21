import { describe, it, expect, vi } from 'vitest';
import { Test } from '@nestjs/testing';
import { DrizzleModule } from '../../../../../libs/common/database/drizzle.module';
import { DRIZZLE_CONNECTION } from '../../../../../infrastructure/database/tokens';

describe('DrizzleModule', () => {
  it('should provide DRIZZLE_CONNECTION when forRoot is called with custom factory', async () => {
    const module = await Test.createTestingModule({
      imports: [
        DrizzleModule.forRoot({
          useFactory: () => {
            return { select: vi.fn(), insert: vi.fn() } as any;
          },
          inject: [],
        }),
      ],
    }).compile();

    const db = module.get(DRIZZLE_CONNECTION);
    expect(db).toBeDefined();
    expect(db.select).toBeDefined();
  });
});
