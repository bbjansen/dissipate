// SPDX-License-Identifier: MIT
export { pseudonymize, pseudonymizeBatch } from './hmac.js';
export { HmacKeyring } from './hmac-keyring.js';
export type { HmacKeyringConfig, HmacKeyMeta } from './hmac-keyring.js';
export {
  hashPassword,
  verifyPassword,
  needsRehash,
  OWASP_SCRYPT_PARAMS,
} from './password.js';
export type { ScryptParams, VerifyResult } from './password.js';
export { hashApiKeyLookup, computeApiKeyLookupHash } from './api-key-hash.js';
export {
  laplaceSample,
  laplaceNoise,
  laplaceNoiseVector,
  laplaceScale,
} from './dp-noise.js';
export type { LaplaceRng } from './dp-noise.js';
