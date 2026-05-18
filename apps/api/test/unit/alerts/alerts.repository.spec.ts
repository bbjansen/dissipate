import { describe, it, expect, vi, beforeEach } from 'vitest';
import { AlertsRepository } from '../../../src/app/modules/alerts/alerts.repository';

describe('AlertsRepository', () => {
  let repo: AlertsRepository;
  let mockDb: any;

  describe('acknowledge', () => {
    it('updates alert and returns the result', async () => {
      const alert = { alert_id: 'a1', acknowledged_at: new Date(), acknowledged_by: 'u1' };
      const chain: any = {};
      chain.update = vi.fn().mockReturnValue(chain);
      chain.set = vi.fn().mockReturnValue(chain);
      chain.where = vi.fn().mockReturnValue(chain);
      chain.returning = vi.fn().mockResolvedValue([alert]);

      mockDb = { update: chain.update };
      repo = new AlertsRepository(mockDb);

      const result = await repo.acknowledge('a1', 'u1');

      expect(result).toEqual(alert);
      expect(chain.update).toHaveBeenCalled();
      expect(chain.set).toHaveBeenCalled();
      expect(chain.returning).toHaveBeenCalled();
    });

    it('returns null when alert not found', async () => {
      const chain: any = {};
      chain.update = vi.fn().mockReturnValue(chain);
      chain.set = vi.fn().mockReturnValue(chain);
      chain.where = vi.fn().mockReturnValue(chain);
      chain.returning = vi.fn().mockResolvedValue([]);

      mockDb = { update: chain.update };
      repo = new AlertsRepository(mockDb);

      const result = await repo.acknowledge('nonexistent', 'u1');

      expect(result).toBeNull();
    });
  });

  describe('dismiss', () => {
    it('updates alert and returns the result', async () => {
      const alert = { alert_id: 'a1', dismissed_at: new Date(), dismissed_by: 'u1' };
      const chain: any = {};
      chain.update = vi.fn().mockReturnValue(chain);
      chain.set = vi.fn().mockReturnValue(chain);
      chain.where = vi.fn().mockReturnValue(chain);
      chain.returning = vi.fn().mockResolvedValue([alert]);

      mockDb = { update: chain.update };
      repo = new AlertsRepository(mockDb);

      const result = await repo.dismiss('a1', 'u1');

      expect(result).toEqual(alert);
    });

    it('returns null when alert not found', async () => {
      const chain: any = {};
      chain.update = vi.fn().mockReturnValue(chain);
      chain.set = vi.fn().mockReturnValue(chain);
      chain.where = vi.fn().mockReturnValue(chain);
      chain.returning = vi.fn().mockResolvedValue([]);

      mockDb = { update: chain.update };
      repo = new AlertsRepository(mockDb);

      const result = await repo.dismiss('nonexistent', 'u1');

      expect(result).toBeNull();
    });
  });
});
