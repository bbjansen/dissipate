import { describe, it, expect } from 'vitest';
import type { ScorePushbackPayload, CampaignDto, ObservationSyncItem } from '../src/index.js';

describe('domain types compile and export', () => {
  it('ScorePushbackPayload has scores array', () => {
    const payload: ScorePushbackPayload = {
      pushed_at: '2026-05-17T00:00:00Z',
      scores: [{
        account_pseudonym:   'aabbcc',
        automation_score:    0.75,
        coordination_score:  0.42,
        model_version:       '1.0.0',
        updated_at:          '2026-05-17T00:00:00Z',
      }],
    };
    expect(payload.scores).toHaveLength(1);
  });

  it('CampaignDto has required fields', () => {
    const dto: CampaignDto = {
      id:               'uuid',
      slug:             'test-slug',
      status:           'detected',
      confidence_score: 0.9,
      first_activity:   '2026-05-17T00:00:00Z',
      last_activity:    '2026-05-17T00:00:00Z',
      member_count:     5,
      narrative_summary: null,
      confirmed_at:     null,
    };
    expect(dto.status).toBe('detected');
  });

  it('ObservationSyncItem has dp_epsilon field (§9.4 privacy invariant)', () => {
    const item: ObservationSyncItem = {
      platform:           'x_twitter',
      platform_post_id:   'a'.repeat(64),
      platform_author_id: 'b'.repeat(64),
      observed_at:        '2026-05-17T00:00:00Z',
      obs_type:           'post',
      text_hash:          'c'.repeat(64),
      text_length:        140,
      text_excerpt:       null,
      language:           'en',
      cc_who:             null,
      cc_what:            null,
      cc_whom:            null,
      cc_citing:          null,
      cc_sentiment:       null,
      hashtags:           [],
      urls:               [],
      phash:              null,
      dhash:              null,
      stego_flag:         false,
      stego_score:        null,
      automation_score:   null,
      coordination_score: null,
      collector_tier:     'tier2',
      dp_epsilon:         1.0,
    };
    expect(typeof item.dp_epsilon).toBe('number');
    expect(item.dp_epsilon).toBeGreaterThan(0);
  });
});
