import { Injectable } from '@nestjs/common';
import { createHmac, randomBytes } from 'crypto';
import { RabbitmqSigningKeyLoader } from './rabbitmq-signing-key.loader.js';

/**
 * Builds the `x-signature` / `x-timestamp` / `x-nonce` header bag that
 * downstream Python workers verify in `services/worker-shared/signing.py`.
 *
 * Signed payload format must match the Python helper exactly:
 *   `HMAC_SHA256(key, timestamp || "\n" || nonce || "\n" || body)`
 *
 * Returns `null` when signing is disabled so callers can omit the header
 * bag entirely. Throws when signing is required but unavailable.
 */
@Injectable()
export class MessageSigner {
  constructor(private readonly keyLoader: RabbitmqSigningKeyLoader) {}

  buildHeaders(body: Buffer): Record<string, string> | null {
    const { key, required, keyId } = this.keyLoader;
    if (key === null) {
      if (required) {
        throw new Error(
          'MQ_SIGNING_REQUIRED=true but MQ_SIGNING_KEY is missing — refusing to publish unsigned message'
        );
      }
      return null;
    }
    // RFC3339 UTC, second resolution. Matches Python `_now_iso()`.
    const timestamp = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
    const nonce = randomBytes(16).toString('hex');
    const mac = createHmac('sha256', key);
    mac.update(timestamp, 'ascii');
    mac.update('\n');
    mac.update(nonce, 'ascii');
    mac.update('\n');
    mac.update(body);
    const signature = mac.digest('hex');
    const headers: Record<string, string> = {
      'x-signature': signature,
      'x-timestamp': timestamp,
      'x-nonce': nonce,
    };
    if (keyId) {
      headers['x-key-id'] = keyId;
    }
    return headers;
  }
}
