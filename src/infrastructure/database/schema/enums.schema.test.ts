// src/infrastructure/database/schema/enums.schema.test.ts
import { describe, it, expect } from 'vitest';
import {
  platformTypeEnum,
  observationTypeEnum,
  sentimentLabelEnum,
  campaignStatusEnum,
  trustTierEnum,
  edgeTypeEnum,
  stegoTriageEnum,
} from './enums.schema';

describe('enum schemas', () => {
  it('platformTypeEnum contains all 10 platform values', () => {
    expect(platformTypeEnum.enumValues).toEqual([
      'x_twitter', 'reddit', 'facebook', 'instagram', 'tiktok',
      'bluesky', 'telegram', 'youtube', 'mastodon', 'other',
    ]);
  });

  it('observationTypeEnum contains all 11 observation type values', () => {
    expect(observationTypeEnum.enumValues).toEqual([
      'post', 'reply', 'repost', 'quote', 'comment',
      'media', 'thread', 'poll', 'live', 'story', 'other',
    ]);
  });

  it('campaignStatusEnum contains all 8 campaign status values', () => {
    expect(campaignStatusEnum.enumValues).toEqual([
      'candidate', 'detected', 'under_review', 'confirmed', 'disputed',
      'superseded', 'retracted', 'archived',
    ]);
  });

  it('edgeTypeEnum contains all 15 edge type values', () => {
    expect(edgeTypeEnum.enumValues).toHaveLength(15);
    expect(edgeTypeEnum.enumValues).toContain('co_timing');
    expect(edgeTypeEnum.enumValues).toContain('semantic_similarity');
  });

  it('stegoTriageEnum contains all 5 triage values', () => {
    expect(stegoTriageEnum.enumValues).toEqual([
      'not_checked', 'clean', 'suspicious', 'confirmed_payload', 'false_positive',
    ]);
  });

  it('sentimentLabelEnum contains all 5 sentiment values', () => {
    expect(sentimentLabelEnum.enumValues).toEqual([
      'positive', 'negative', 'neutral', 'mixed', 'unknown',
    ]);
  });

  it('trustTierEnum contains all 5 trust tier values', () => {
    expect(trustTierEnum.enumValues).toEqual([
      'unverified', 'provisional', 'trusted', 'verified', 'institutional',
    ]);
  });
});
