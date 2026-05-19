import { createHmac, createHash, randomBytes } from 'node:crypto';

export function hmacHex(data: string, key: Buffer): string {
  return createHmac('sha256', key)
    .update(data.toLowerCase())
    .digest('hex');
}

export function sha256Hex(data: string): string {
  return createHash('sha256').update(data).digest('hex');
}

export function generateHmacKey(): Buffer {
  return randomBytes(32);
}

export function importHmacKey(bytes: Buffer): Buffer {
  if (bytes.length !== 32) {
    throw new Error(`HMAC key must be 32 bytes, got ${bytes.length}`);
  }
  return Buffer.from(bytes);
}

export function exportKeyBytes(key: Buffer): Buffer {
  return Buffer.from(key);
}
