import { describe, it, expect, vi, beforeEach } from 'vitest';
import { AlertsRepository } from '../../../src/app/modules/alerts/alerts.repository';
import type { Repository } from 'typeorm';
import type { Alert } from '@dissipate/persistence/database/entities/alert.entity';

/**
 * Re-authored for the TypeORM-era AlertsRepository (sub-project B).
 *
 * The pre-refactor spec mocked a Drizzle update().set().where().returning()
 * chain. The current implementation calls `repo.update(criteria, patch)`
 * followed by `repo.findOne({ where: { alert_id } })`, returning the row
 * or null. The mocks below model that exact surface.
 */
function buildRepo() {
  return {
    update: vi.fn().mockResolvedValue({ affected: 1 }),
    findOne: vi.fn(),
  };
}

describe('AlertsRepository', () => {
  let repo: ReturnType<typeof buildRepo>;
  let alertsRepo: AlertsRepository;

  beforeEach(() => {
    repo = buildRepo();
    alertsRepo = new AlertsRepository(repo as unknown as Repository<Alert>);
  });

  describe('acknowledge', () => {
    it('updates the alert row and returns the freshly-loaded entity', async () => {
      const ack = {
        alert_id: 'a1',
        acknowledged_at: new Date(),
        acknowledged_by: 'u1',
      } as unknown as Alert;
      repo.findOne.mockResolvedValue(ack);

      const result = await alertsRepo.acknowledge('a1', 'u1');

      expect(repo.update).toHaveBeenCalledWith(
        { alert_id: 'a1' },
        expect.objectContaining({ acknowledged_by: 'u1' })
      );
      expect(result).toBe(ack);
    });

    it('returns null when the alert no longer exists', async () => {
      repo.findOne.mockResolvedValue(null);

      const result = await alertsRepo.acknowledge('missing', 'u1');

      expect(result).toBeNull();
    });
  });

  describe('dismiss', () => {
    it('updates the alert row and returns the freshly-loaded entity', async () => {
      const dismissed = {
        alert_id: 'a1',
        dismissed_at: new Date(),
        dismissed_by: 'u1',
      } as unknown as Alert;
      repo.findOne.mockResolvedValue(dismissed);

      const result = await alertsRepo.dismiss('a1', 'u1');

      expect(repo.update).toHaveBeenCalledWith(
        { alert_id: 'a1' },
        expect.objectContaining({ dismissed_by: 'u1' })
      );
      expect(result).toBe(dismissed);
    });

    it('returns null when the alert no longer exists', async () => {
      repo.findOne.mockResolvedValue(null);

      const result = await alertsRepo.dismiss('missing', 'u1');

      expect(result).toBeNull();
    });
  });
});
