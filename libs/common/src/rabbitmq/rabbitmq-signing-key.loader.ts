import { Injectable, Logger } from '@nestjs/common';
import { createHash } from 'crypto';

/**
 * Loads the HMAC signing key used to attest published messages so that
 * downstream Python workers can verify their integrity. The key is
 * resolved at construction time so a missing/invalid key is reported
 * before any publish has a chance to run.
 *
 * Key encoding: hex when the value matches `^[0-9a-fA-F]+$` with an even
 * length; otherwise UTF-8 bytes (small dev keys).
 */
@Injectable()
export class RabbitmqSigningKeyLoader {
  private readonly logger = new Logger(RabbitmqSigningKeyLoader.name);

  /** HMAC key bytes (loaded once at construction; null when disabled). */
  readonly key: Buffer | null;
  /** Short identifier for the signing key (used in audit logs). */
  readonly keyId: string;
  /** When true, publishes WITHOUT a signing key must throw rather than silently. */
  readonly required: boolean;

  constructor() {
    const raw = process.env['MQ_SIGNING_KEY']?.trim();
    this.key = raw ? RabbitmqSigningKeyLoader.decode(raw) : null;
    const requiredEnv = (process.env['MQ_SIGNING_REQUIRED'] ?? 'true').toLowerCase();
    this.required = !['0', 'false', 'no', 'off'].includes(requiredEnv);
    this.keyId = this.key ? createHash('sha256').update(this.key).digest('hex').slice(0, 8) : '';

    if (this.required && !this.key) {
      this.logger.warn(
        'MQ_SIGNING_REQUIRED=true but MQ_SIGNING_KEY is empty — publishes will fail.'
      );
    }
  }

  /**
   * Decode an HMAC key from hex; fall back to UTF-8 bytes for short dev
   * keys. Production keys are 32 bytes (64 hex chars).
   */
  private static decode(value: string): Buffer {
    if (/^[0-9a-fA-F]{2,}$/.test(value) && value.length % 2 === 0) {
      return Buffer.from(value, 'hex');
    }
    return Buffer.from(value, 'utf-8');
  }
}
