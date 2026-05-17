import { describe, it, expect } from 'vitest';
import { AlertMessageParser } from '../../src/rabbitmq-consumer/alert-message.parser';
import type { ScorePushbackDto } from '../../src/dto/score-pushback.dto';
import type { CampaignAlertDto } from '../../src/dto/campaign-alert.dto';

describe('AlertMessageParser', () => {
  const parser = new AlertMessageParser();

  const baseScoreEnvelope = {
    alert_type: 'score_update',
    collector_id: 'a1b2c3d4-0000-0000-0000-000000000001',
    severity: 'low',
    published_at: '2026-05-17T10:00:00.000Z',
    trace_id: 'trace-abc-123',
    payload: {
      entity_type: 'account',
      entity_id: 'a1b2c3d4-0000-0000-0000-000000000002',
      scores: { automation: 0.9, coordination: 0.7 },
      confidence: 0.85,
      model_version: '1.2.3',
      timestamp: '2026-05-17T10:00:00.000Z',
    } satisfies Omit<ScorePushbackDto, 'event'>,
  };

  const baseCampaignEnvelope = {
    alert_type: 'campaign_alert',
    collector_id: 'a1b2c3d4-0000-0000-0000-000000000001',
    severity: 'high',
    published_at: '2026-05-17T10:00:00.000Z',
    trace_id: 'trace-abc-456',
    payload: {
      campaign_id: 'a1b2c3d4-0000-0000-0000-000000000003',
      name: '2026-05 Pro-X bot wave',
      status: 'detected',
      confidence: 0.75,
      account_count: 50,
      observation_count: 200,
      platforms: ['x_twitter'],
      timestamp: '2026-05-17T10:00:00.000Z',
    } satisfies Omit<CampaignAlertDto, 'event'>,
  };

  describe('parse() success cases', () => {
    it('parses a valid score_update envelope', () => {
      const result = parser.parse(JSON.stringify(baseScoreEnvelope));
      expect(result.collectorId).toBe('a1b2c3d4-0000-0000-0000-000000000001');
      expect(result.alertType).toBe('score_update');
      expect(result.traceId).toBe('trace-abc-123');
      expect(result.dto).toMatchObject({ event: 'score_update', entity_type: 'account' });
    });

    it('parses a valid campaign_alert envelope', () => {
      const result = parser.parse(JSON.stringify(baseCampaignEnvelope));
      expect(result.collectorId).toBe('a1b2c3d4-0000-0000-0000-000000000001');
      expect(result.alertType).toBe('campaign_alert');
      expect(result.dto).toMatchObject({ event: 'campaign_alert', name: '2026-05 Pro-X bot wave' });
    });
  });

  describe('parse() failure cases', () => {
    it('throws on non-JSON input', () => {
      expect(() => parser.parse('not json')).toThrow(/parse/i);
    });

    it('throws when alert_type is missing', () => {
      const { alert_type: _, ...rest } = baseScoreEnvelope;
      expect(() => parser.parse(JSON.stringify(rest))).toThrow();
    });

    it('throws on invalid alert_type value', () => {
      expect(() =>
        parser.parse(JSON.stringify({ ...baseScoreEnvelope, alert_type: 'unknown_type' })),
      ).toThrow();
    });

    it('throws when collector_id is not a valid UUID', () => {
      expect(() =>
        parser.parse(JSON.stringify({ ...baseScoreEnvelope, collector_id: 'not-a-uuid' })),
      ).toThrow();
    });

    it('throws when published_at is not ISO-8601', () => {
      expect(() =>
        parser.parse(JSON.stringify({ ...baseScoreEnvelope, published_at: '17/05/2026' })),
      ).toThrow();
    });

    it('throws when payload fields are missing for score_update', () => {
      const env = { ...baseScoreEnvelope, payload: { entity_type: 'account' } };
      expect(() => parser.parse(JSON.stringify(env))).toThrow();
    });
  });
});
