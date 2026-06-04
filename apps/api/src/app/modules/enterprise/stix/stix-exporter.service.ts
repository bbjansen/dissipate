// apps/api/src/app/modules/enterprise/stix/stix-exporter.service.ts
import { ForbiddenException, Injectable } from '@nestjs/common';
import { v4 as uuidv4, v5 as uuidv5 } from 'uuid';
import { StixBundle, StixObject } from './stix-types';

// Fixed namespace UUID for deterministic STIX IDs (OASIS STIX §2.9)
const DISSIPATE_STIX_NAMESPACE = '6ba7b810-9dad-11d1-80b4-00c04fd430c8';

const TLP_WHITE_ID = 'marking-definition--613f2e26-407d-48c7-9eca-b8e91df99dc9';
const TLP_GREEN_ID = 'marking-definition--34098fce-860f-479c-ad6c-6b7f2e78f0db';
const TLP_AMBER_ID = 'marking-definition--f88d31f6-1f96-40a9-a98c-3d0e4b7f3d6c';

@Injectable()
export class StixExporterService {
  buildBundle(campaign: Record<string, any>): StixBundle {
    if (campaign.coordination_score < 0.7) {
      throw new ForbiddenException('Campaign coordination_score below export threshold (0.7)');
    }

    const tlpMarkingId = this.selectTlp(campaign.coordination_score);
    const markingDefs = this.buildMarkingDefinitions();

    const stixCampaign = this.buildCampaign(campaign, tlpMarkingId);
    const threatActor = this.buildThreatActor(campaign, tlpMarkingId);
    const indicators = this.buildIndicators(campaign, tlpMarkingId);
    const sightings = this.buildSightings(campaign, indicators, tlpMarkingId);
    const report = this.buildReport(
      campaign,
      [stixCampaign, threatActor, ...indicators, ...sightings],
      tlpMarkingId
    );

    return {
      type: 'bundle',
      id: `bundle--${uuidv4()}`,
      objects: [...markingDefs, stixCampaign, threatActor, ...indicators, ...sightings, report],
    };
  }

  private stixId(type: string, dissipateId: string): string {
    return `${type}--${uuidv5(`dissipate:${type}:${dissipateId}`, DISSIPATE_STIX_NAMESPACE)}`;
  }

  private selectTlp(score: number): string {
    if (score >= 0.85) return TLP_WHITE_ID;
    if (score >= 0.7) return TLP_GREEN_ID;
    return TLP_AMBER_ID;
  }

  private buildMarkingDefinitions(): StixObject[] {
    return [
      {
        type: 'marking-definition',
        spec_version: '2.1',
        id: TLP_WHITE_ID,
        created: '2017-01-20T00:00:00Z',
        definition_type: 'tlp',
        definition: { tlp: 'white' },
      },
      {
        type: 'marking-definition',
        spec_version: '2.1',
        id: TLP_GREEN_ID,
        created: '2017-01-20T00:00:00Z',
        definition_type: 'tlp',
        definition: { tlp: 'green' },
      },
      {
        type: 'marking-definition',
        spec_version: '2.1',
        id: TLP_AMBER_ID,
        created: '2017-01-20T00:00:00Z',
        definition_type: 'tlp',
        definition: { tlp: 'amber' },
      },
    ];
  }

  private buildCampaign(campaign: Record<string, any>, tlpId: string): StixObject {
    return {
      type: 'campaign',
      spec_version: '2.1',
      id: this.stixId('campaign', campaign.campaign_id),
      created: campaign.first_seen,
      modified: campaign.confirmed_at ?? campaign.last_seen,
      name: campaign.name,
      description: campaign.narrative_summary,
      first_seen: campaign.first_seen,
      last_seen: campaign.last_seen,
      objective: campaign.primary_narratives?.join('; ') ?? '',
      aliases: [],
      object_marking_refs: [tlpId],
      x_dissipate_coordination_score: campaign.coordination_score,
      x_dissipate_account_count: campaign.account_count,
      x_dissipate_observation_count: campaign.observation_count,
      x_dissipate_platforms: campaign.platforms,
      x_dissipate_coordination_types: campaign.coordination_types,
      x_dissipate_mean_time_delta_s: campaign.mean_time_delta_s,
      x_dissipate_primary_narratives: campaign.primary_narratives,
      x_dissipate_primary_hashtags: campaign.primary_hashtags,
      x_dissipate_confidence_breakdown: campaign.confidence_breakdown,
      x_dissipate_human_review_status: 'confirmed',
      x_dissipate_permalink: campaign.permalink,
      // x_dissipate_account_pseudonyms intentionally OMITTED (ADR-013)
    };
  }

  private buildThreatActor(campaign: Record<string, any>, tlpId: string): StixObject {
    return {
      type: 'threat-actor',
      spec_version: '2.1',
      id: this.stixId('threat-actor', campaign.campaign_id),
      created: campaign.first_seen,
      modified: campaign.confirmed_at ?? campaign.last_seen,
      name: `Cluster-${campaign.campaign_id}`,
      description: `${campaign.account_count} coordinated accounts — aggregate cluster`,
      sophistication: 'minimal',
      resource_level: 'organization',
      object_marking_refs: [tlpId],
      x_dissipate_account_count: campaign.account_count,
      x_dissipate_platforms: campaign.platforms,
      // x_dissipate_account_pseudonyms intentionally OMITTED
    };
  }

  private buildIndicators(campaign: Record<string, any>, tlpId: string): StixObject[] {
    return (campaign.coordination_types ?? []).map((coordType: string) => ({
      type: 'indicator',
      spec_version: '2.1',
      id: this.stixId('indicator', `${campaign.campaign_id}:${coordType}`),
      created: campaign.first_seen,
      modified: campaign.confirmed_at ?? campaign.last_seen,
      name: `${coordType} pattern — ${campaign.name}`,
      description: `Behavioral coordination indicator for ${coordType}`,
      pattern_type: 'stix',
      pattern: `[x-dissipate-behavioral-pattern:type = '${coordType}']`,
      valid_from: campaign.first_seen,
      object_marking_refs: [tlpId],
      x_dissipate_pattern_type: coordType,
      x_dissipate_detection_method: 'statistical_correlation',
      x_dissipate_window_size_s: campaign.mean_time_delta_s * 10,
      x_dissipate_min_account_count: Math.min(10, campaign.account_count),
      x_dissipate_platform: campaign.platforms?.[0] ?? 'unknown',
    }));
  }

  private buildSightings(
    campaign: Record<string, any>,
    indicators: StixObject[],
    tlpId: string
  ): StixObject[] {
    return indicators.map((indicator: any) => ({
      type: 'sighting',
      spec_version: '2.1',
      id: this.stixId('sighting', `${campaign.campaign_id}:${indicator.id}`),
      created: campaign.first_seen,
      modified: campaign.confirmed_at ?? campaign.last_seen,
      sighting_of_ref: indicator.id,
      first_seen: campaign.first_seen,
      last_seen: campaign.last_seen,
      count: campaign.observation_count,
      object_marking_refs: [tlpId],
      x_dissipate_platform: indicator.x_dissipate_platform,
      // Observer collector IDs intentionally OMITTED
    }));
  }

  private buildReport(
    campaign: Record<string, any>,
    objects: StixObject[],
    tlpId: string
  ): StixObject {
    return {
      type: 'report',
      spec_version: '2.1',
      id: this.stixId('report', campaign.campaign_id),
      created: campaign.confirmed_at ?? campaign.first_seen,
      modified: campaign.confirmed_at ?? campaign.last_seen,
      name: `CIB Campaign Report: ${campaign.name}`,
      published: campaign.confirmed_at ?? campaign.last_seen,
      object_refs: objects.map((o: any) => o.id),
      object_marking_refs: [tlpId],
    };
  }
}
