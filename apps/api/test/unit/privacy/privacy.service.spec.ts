// tests/unit/privacy/privacy.service.spec.ts
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { PrivacyService } from '../../../src/app/modules/privacy/privacy.service';

const mockDb = {
  findByPseudonym: vi.fn(),
  createDsarCase: vi.fn(),
};
const mockRedis = { set: vi.fn(), get: vi.fn() };
const mockNotifier = { sendAcknowledgement: vi.fn() };

describe('PrivacyService', () => {
  let service: PrivacyService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new PrivacyService(mockDb as any, mockRedis as any, mockNotifier as any);
  });

  describe('bandObservationCount', () => {
    it('returns "1-10" for counts 1 through 10', () => {
      expect(service.bandObservationCount(1)).toBe('1-10');
      expect(service.bandObservationCount(10)).toBe('1-10');
    });
    it('returns "11-100" for counts 11 through 100', () => {
      expect(service.bandObservationCount(11)).toBe('11-100');
      expect(service.bandObservationCount(100)).toBe('11-100');
    });
    it('returns "101-1000" for counts 101 through 1000', () => {
      expect(service.bandObservationCount(101)).toBe('101-1000');
      expect(service.bandObservationCount(1000)).toBe('101-1000');
    });
    it('returns ">1000" for counts above 1000', () => {
      expect(service.bandObservationCount(1001)).toBe('>1000');
      expect(service.bandObservationCount(99999)).toBe('>1000');
    });
  });

  describe('getScoreInfo', () => {
    it('returns record_exists: false when pseudonym not found', async () => {
      mockDb.findByPseudonym.mockResolvedValue(null);
      mockRedis.get.mockResolvedValue(null);
      const result = await service.getScoreInfo('a'.repeat(64));
      expect(result.record_exists).toBe(false);
      expect(result.observation_count_band).toBeNull();
    });

    it('returns banded count, never exact count', async () => {
      mockDb.findByPseudonym.mockResolvedValue({
        pseudonym: 'a'.repeat(64),
        observation_count: 450,
        earliest_observation: '2026-01-01',
        latest_observation: '2026-05-01',
        campaign_membership: 'none',
        score_suppressed: false,
        data_categories: ['behavioral_metadata'],
      });
      mockRedis.get.mockResolvedValue(null);
      const result = await service.getScoreInfo('a'.repeat(64));
      expect(result.record_exists).toBe(true);
      expect(result.observation_count_band).toBe('101-1000');
      // Verify exact count is never exposed
      expect(result).not.toHaveProperty('observation_count');
    });

    it('sets score_suppressed: true when DSAR pending Redis key exists', async () => {
      mockDb.findByPseudonym.mockResolvedValue({
        pseudonym: 'b'.repeat(64),
        observation_count: 5,
        earliest_observation: '2026-01-01',
        latest_observation: '2026-05-01',
        campaign_membership: 'none',
        score_suppressed: false,
        data_categories: [],
      });
      mockRedis.get.mockResolvedValue('DSAR-2026-001'); // pending DSAR
      const result = await service.getScoreInfo('b'.repeat(64));
      expect(result.score_suppressed).toBe(true);
    });
  });

  describe('submitObjection', () => {
    it('creates DSAR case and sets Redis pending key when pseudonym provided', async () => {
      mockDb.createDsarCase.mockResolvedValue({
        dsar_case_id: 'uuid-1',
        case_reference: 'DSAR-2026-00001',
        sla_deadline: '2026-06-16T00:00:00Z',
      });
      mockNotifier.sendAcknowledgement.mockResolvedValue(undefined);

      const result = await service.submitObjection({
        request_type: 'art21_objection',
        contact_email: 'user@example.com',
        description: 'I object to processing of my data for the stated purpose.',
        account_pseudonym: 'c'.repeat(64),
        privacy_notice_acknowledged: true,
      });

      expect(result.status).toBe('received');
      expect(mockRedis.set).toHaveBeenCalledWith(
        `dsar:pending:${'c'.repeat(64)}`,
        'uuid-1',
        expect.any(Number)
      );
      expect(mockNotifier.sendAcknowledgement).toHaveBeenCalledWith(
        'user@example.com',
        expect.any(Object)
      );
    });
  });
});
