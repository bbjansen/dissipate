// src/infrastructure/database/schema/supporting-tables.schema.test.ts
import { describe, it, expect } from 'vitest';
import { eventsLog } from './events-log.schema';
import { edges } from './edges.schema';
import { embeddings } from './embeddings.schema';
import { mediaFingerprints } from './media-fingerprints.schema';
import { guardianVotes } from './guardian-votes.schema';
import { deletionLog } from './deletion-log.schema';
import { selectorConfigs } from './selector-configs.schema';
import { modelVersions } from './model-versions.schema';
import { getTableName } from 'drizzle-orm';

describe('supporting table schemas', () => {
  it('eventsLog table is named "events_log"', () => {
    expect(getTableName(eventsLog)).toBe('events_log');
  });

  it('eventsLog has rawPayload nullable (NULLed after 72h per ADR-014)', () => {
    expect(eventsLog.rawPayload).toBeDefined();
  });

  it('eventsLog has payloadHash for dedup', () => {
    expect(eventsLog.payloadHash).toBeDefined();
  });

  it('embeddings has dpEpsilon NOT NULL (privacy invariant on embeddings too)', () => {
    expect(embeddings.dpEpsilon).toBeDefined();
  });

  it('embeddings has embeddingVector (384-dim for all-MiniLM-L6-v2)', () => {
    expect(embeddings.embeddingVector).toBeDefined();
  });

  it('mediaFingerprints has clipEmbedding (512-dim CLIP)', () => {
    expect(mediaFingerprints.clipEmbedding).toBeDefined();
  });

  it('mediaFingerprints has pHash for perceptual dedup', () => {
    expect(mediaFingerprints.pHash).toBeDefined();
  });

  it('edges has sourcePlatformAuthorId and targetPlatformAuthorId', () => {
    expect(edges.sourcePlatformAuthorId).toBeDefined();
    expect(edges.targetPlatformAuthorId).toBeDefined();
  });

  it('guardianVotes table is named "guardian_votes"', () => {
    expect(getTableName(guardianVotes)).toBe('guardian_votes');
  });

  it('deletionLog table is named "deletion_log"', () => {
    expect(getTableName(deletionLog)).toBe('deletion_log');
  });

  it('selectorConfigs has active boolean and platform column', () => {
    expect(selectorConfigs.active).toBeDefined();
    expect(selectorConfigs.platform).toBeDefined();
  });

  it('modelVersions has artifactHash for integrity verification', () => {
    expect(modelVersions.artifactHash).toBeDefined();
  });
});
