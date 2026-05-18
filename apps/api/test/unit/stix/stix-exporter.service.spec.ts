// tests/unit/stix/stix-exporter.service.spec.ts
import { describe, it, expect, beforeEach } from 'vitest';
import { ForbiddenException } from '@nestjs/common';
import { StixExporterService } from '../../../apps/api/src/app/modules/enterprise/stix/stix-exporter.service';

const confirmedCampaign = {
  campaign_id: 'dsp-camp-001',
  name: 'CIB-2026-A',
  status: 'confirmed',
  coordination_score: 0.87,
  confidence: 0.87,
  confidence_breakdown: { structural: 0.9, temporal: 0.8, content: 0.85, behavioral: 0.9 },
  platforms: ['twitter', 'facebook'],
  account_count: 342,
  observation_count: 12400,
  first_seen: '2026-01-01T00:00:00Z',
  last_seen: '2026-05-01T00:00:00Z',
  narrative_summary: 'Coordinated narrative amplification targeting election discourse.',
  primary_narratives: ['election fraud claims', 'voter suppression'],
  primary_hashtags: ['#StopTheSteal', '#RiggedElection'],
  coordination_types: ['temporal_co_action', 'url_co_share'],
  mean_time_delta_s: 4.2,
  confirmed_at: '2026-05-10T00:00:00Z',
  human_review_status: 'confirmed',
  permalink: 'https://dissipate.io/c/dsp-camp-001',
};

describe('StixExporterService', () => {
  let service: StixExporterService;

  beforeEach(() => {
    service = new StixExporterService();
  });

  it('throws when coordination_score < 0.7', () => {
    expect(() => service.buildBundle({ ...confirmedCampaign, coordination_score: 0.69 }))
      .toThrow(ForbiddenException);
  });

  it('STIX IDs are deterministic (same input → same UUID)', () => {
    const bundle1 = service.buildBundle(confirmedCampaign);
    const bundle2 = service.buildBundle(confirmedCampaign);
    const campaign1 = bundle1.objects.find((o: any) => o.type === 'campaign');
    const campaign2 = bundle2.objects.find((o: any) => o.type === 'campaign');
    expect(campaign1.id).toBe(campaign2.id);
  });

  it('bundle contains campaign, threat-actor, indicator, sighting, report objects', () => {
    const bundle = service.buildBundle(confirmedCampaign);
    const types = bundle.objects.map((o: any) => o.type);
    expect(types).toContain('campaign');
    expect(types).toContain('threat-actor');
    expect(types).toContain('indicator');
    expect(types).toContain('sighting');
    expect(types).toContain('report');
  });

  it('x_dissipate_account_pseudonyms is NEVER present in any object', () => {
    const bundle = service.buildBundle(confirmedCampaign);
    for (const obj of bundle.objects) {
      expect(obj).not.toHaveProperty('x_dissipate_account_pseudonyms');
    }
  });

  it('assigns TLP:WHITE for coordination_score >= 0.85', () => {
    const bundle = service.buildBundle(confirmedCampaign); // score=0.87
    const campaign = bundle.objects.find((o: any) => o.type === 'campaign');
    expect(campaign.object_marking_refs).toEqual(
      expect.arrayContaining([expect.stringContaining('marking-definition')]),
    );
    const markingDef = bundle.objects.find(
      (o: any) => o.type === 'marking-definition' && o.definition?.tlp === 'white',
    );
    expect(markingDef).toBeDefined();
  });

  it('assigns TLP:GREEN for coordination_score 0.70–0.84', () => {
    const bundle = service.buildBundle({ ...confirmedCampaign, coordination_score: 0.75 });
    const markingDef = bundle.objects.find(
      (o: any) => o.type === 'marking-definition' && o.definition?.tlp === 'green',
    );
    expect(markingDef).toBeDefined();
  });

  it('all STIX objects have spec_version: "2.1"', () => {
    const bundle = service.buildBundle(confirmedCampaign);
    const sdos = bundle.objects.filter((o: any) => o.type !== 'marking-definition');
    for (const obj of sdos) {
      expect(obj.spec_version).toBe('2.1');
    }
  });
});
