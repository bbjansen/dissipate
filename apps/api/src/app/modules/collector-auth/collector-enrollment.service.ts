import { Injectable, OnModuleInit } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Collector } from '@dissipate/persistence/database/entities/collector.entity';
import { computeApiKeyLookupHash } from '@dissipate/crypto/api-key-hash';

export interface EnrollmentResult {
  collector_key: string;
  collector_id: string;
  tier: number;
}

/**
 * Mints a standalone collector identity for the browser extension — the
 * extension-first entry point (ADR-010 Tier-2 "free key at account
 * creation"). No X login required: the extension enrolls with a device
 * fingerprint and receives a `dsp_col_` key that IS its identity.
 *
 * The key is returned once and never stored server-side; only its peppered
 * lookup hash is persisted (`collectors.api_key_lookup_hash`), matching how
 * ApiKeyResolver looks it up. New collectors start `unverified` (tier 1,
 * local-only) and earn trust over time, so an abusively-minted key can do
 * little — the endpoint is also rate-limited.
 */
@Injectable()
export class CollectorEnrollmentService implements OnModuleInit {
  private pepper!: string;

  constructor(
    @InjectRepository(Collector) private readonly collectors: Repository<Collector>,
    private readonly config: ConfigService
  ) {}

  onModuleInit(): void {
    const pepper = this.config.get<string>('API_KEY_LOOKUP_PEPPER');
    if (!pepper || !/^[0-9a-fA-F]{64}$/.test(pepper)) {
      throw new Error(
        'API_KEY_LOOKUP_PEPPER must be a 64-hex-char (32-byte) secret. ' +
          'Generate one with: openssl rand -hex 32'
      );
    }
    this.pepper = pepper;
  }

  async enroll(params: {
    extensionVersion?: string | undefined;
    fingerprint?: string | undefined;
  }): Promise<EnrollmentResult> {
    const key = `dsp_col_${randomBytes(24).toString('hex')}`;
    const lookupHash = computeApiKeyLookupHash(key, this.pepper);

    const collector = await this.collectors.save(
      this.collectors.create({
        api_key_lookup_hash: lookupHash,
        display_name: params.fingerprint ? `ext:${params.fingerprint.slice(0, 12)}` : 'Extension',
        extension_version: params.extensionVersion ?? null,
        trust_tier: 'unverified',
        active: true,
        last_active_at: new Date(),
      })
    );

    // Tier 1 (local-first) by default — see ADR-010.
    return { collector_key: key, collector_id: collector.collector_id, tier: 1 };
  }
}
