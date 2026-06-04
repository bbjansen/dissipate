/**
 * WebCrypto helpers for HMAC key generation, import, and sign-probe verification.
 */

import { HMAC_ALGORITHM } from './key-manager.constants';

export async function generateNonExtractableHmacKey(): Promise<CryptoKey> {
  const key = await crypto.subtle.generateKey(HMAC_ALGORITHM, false, ['sign']);
  return key as CryptoKey;
}

export async function importNonExtractableHmacKey(bytes: ArrayBuffer): Promise<CryptoKey> {
  return crypto.subtle.importKey('raw', bytes, HMAC_ALGORITHM, false, ['sign']);
}

export async function verifySigns(key: CryptoKey): Promise<void> {
  const probe = new TextEncoder().encode('dissipate.keymanager.probe');
  await crypto.subtle.sign('HMAC', key, probe);
}
