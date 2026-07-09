import { describe, it, expect } from 'vitest';
import { AccountThreatReadModel } from '../../../src/app/modules/accounts/account-threat.read-model';

const base = {
  automation_score: 0,
  coordination_score: 0,
  clique_score: 0,
  freshness_score: null,
  days_since_seen: 0,
  high_threat_obs: 0,
  mid_threat_obs: 0,
  campaign_count: 0,
};

describe('AccountThreatReadModel.derive', () => {
  it('scores a clean account low with no reasons', () => {
    const t = AccountThreatReadModel.derive('a', {
      ...base,
      automation_score: null,
      coordination_score: null,
    });
    expect(t.band).toBe('low');
    expect(t.threat_score).toBe(0);
    expect(t.reasons).toHaveLength(0);
    expect(t.scored).toBe(false);
  });

  it('combines automation + coordination + campaign into a higher band', () => {
    const t = AccountThreatReadModel.derive('a', {
      ...base,
      automation_score: 0.95,
      coordination_score: 0.8,
      high_threat_obs: 3,
      campaign_count: 2,
    });
    expect(t.threat_score).toBeGreaterThan(0.75);
    expect(t.band).toBe('critical');
    expect(t.reasons.map((r) => r.code)).toEqual(
      expect.arrayContaining(['automation', 'coordination', 'llm_threat', 'campaign'])
    );
    // reasons sorted by contribution desc
    expect(t.reasons[0]!.weight).toBeGreaterThanOrEqual(t.reasons[1]!.weight);
  });

  it('decays a stale account and flags it', () => {
    const fresh = AccountThreatReadModel.derive('a', {
      ...base,
      automation_score: 1,
      days_since_seen: 0,
    });
    const stale = AccountThreatReadModel.derive('a', {
      ...base,
      automation_score: 1,
      days_since_seen: 60,
    });
    expect(stale.threat_score).toBeLessThan(fresh.threat_score);
    expect(stale.reasons.some((r) => r.code === 'stale')).toBe(true);
  });

  it('prefers an explicit freshness_score when present', () => {
    const t = AccountThreatReadModel.derive('a', {
      ...base,
      automation_score: 1,
      freshness_score: 0.5,
      days_since_seen: 999,
    });
    expect(t.freshness).toBe(0.5);
  });
});
