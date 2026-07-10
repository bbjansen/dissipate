import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createCipheriv, createDecipheriv, randomBytes } from 'crypto';

export interface XTokens {
  access_token: string;
  refresh_token: string;
  expires_at: number;
}

/**
 * AES-256-GCM envelope used to persist X OAuth tokens at rest. The
 * encoded layout is `<iv-hex>:<auth-tag-hex>:<ciphertext-hex>` so the
 * column on `community_users` stays a single TEXT field.
 *
 * Consumers outside the x-auth module (tweet-sync, radar/graph-scanner)
 * inject this class directly so the encryption key never leaves this
 * narrow surface.
 */
@Injectable()
export class XTokenCrypto {
  private readonly key: Buffer;

  constructor(configService: ConfigService) {
    this.key = Buffer.from(configService.getOrThrow<string>('X_TOKEN_ENCRYPTION_KEY'), 'hex');
  }

  encryptTokens(tokens: XTokens): string {
    const iv = randomBytes(16);
    const cipher = createCipheriv('aes-256-gcm', this.key, iv);
    const encrypted = Buffer.concat([
      cipher.update(JSON.stringify(tokens), 'utf8'),
      cipher.final(),
    ]);
    const tag = cipher.getAuthTag();
    return `${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
  }

  /**
   * True when the stored value has the `<iv>:<tag>:<ciphertext>` envelope shape.
   * Seed/placeholder rows (e.g. the literal `noop`) and any non-encrypted value
   * are not well-formed, so callers can skip them instead of feeding `undefined`
   * to Buffer.from and crashing with a cryptic ERR_INVALID_ARG_TYPE.
   */
  isWellFormed(encrypted: string | null | undefined): boolean {
    if (typeof encrypted !== 'string') return false;
    const parts = encrypted.split(':');
    return parts.length === 3 && parts.every((p) => p.length > 0 && /^[0-9a-fA-F]+$/.test(p));
  }

  decryptTokens(encrypted: string): XTokens {
    if (!this.isWellFormed(encrypted)) {
      throw new Error('malformed x_tokens_encrypted: expected <iv>:<tag>:<ciphertext> hex');
    }
    const parts = encrypted.split(':');
    const iv = Buffer.from(parts[0]!, 'hex');
    const tag = Buffer.from(parts[1]!, 'hex');
    const data = Buffer.from(parts[2]!, 'hex');
    const decipher = createDecipheriv('aes-256-gcm', this.key, iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([decipher.update(data), decipher.final()]);
    return JSON.parse(decrypted.toString('utf8'));
  }
}
