/// <reference types="chrome"/>
/**
 * entry/rpc-handshake.ts — Extension-as-login handshake, backing the dashboard
 * RPC surface.
 *
 * The dashboard authenticates *through* the extension: it pushes the API base
 * it is itself talking to (so the extension always targets the same backend —
 * no manual URL typing, no dead default), reads the pseudonymous collector
 * identity, and can mint a short-lived collector JWT. Only allowlisted API
 * hosts are accepted (validateApiBaseUrl); the secret collector key is never
 * exposed — only its presence and the public collector_id.
 */

import {
  getTier,
  getCollectorHash,
  getCollectorId,
  clearCollectorIdentity,
  ensureCollectorEnrolled,
  setJwtToken,
  validateApiBaseUrl,
  configManager,
} from '../modules/config';
import { apiBaseUrlStore } from '../storage/kv/namespaces/auth-keys.kv';
import type { Params } from './rpc-reads';

export async function handleSetApiBaseUrl(
  params: Params,
  extensionVersion: string
): Promise<unknown> {
  const candidate =
    (params as { url?: unknown }).url ?? (params as { apiBaseUrl?: unknown }).apiBaseUrl;
  const validation = validateApiBaseUrl(candidate);
  if (!validation.ok) {
    throw new Error(`Invalid API base URL: ${validation.reason}`);
  }
  const next = validation.normalised;
  const current = await configManager.getApiBaseUrl();
  await apiBaseUrlStore.set(next);

  // A collector key minted against a different API is invalid on the new one —
  // drop it so we re-enroll against the backend the dashboard is using.
  if (current !== next) {
    await clearCollectorIdentity();
  }

  const result = await ensureCollectorEnrolled({ apiBaseUrl: next, extensionVersion });
  return {
    apiBaseUrl: next,
    changed: current !== next,
    enrolled: result.enrolled,
    collectorId: await getCollectorId(),
    tier: await getTier(),
  };
}

export async function handleGetCollectorIdentity(): Promise<unknown> {
  const [collectorId, key, tier, apiBaseUrl] = await Promise.all([
    getCollectorId(),
    getCollectorHash(),
    getTier(),
    configManager.getApiBaseUrl(),
  ]);
  return { collectorId, enrolled: key !== null, tier, apiBaseUrl };
}

export async function handleGetCollectorToken(): Promise<unknown> {
  const [key, apiBaseUrl] = await Promise.all([getCollectorHash(), configManager.getApiBaseUrl()]);
  if (!key) throw new Error('Collector not enrolled');

  const base = apiBaseUrl.replace(/\/+$/u, '');
  const resp = await fetch(`${base}/v1/collectors/token`, {
    method: 'POST',
    headers: { 'X-API-Key': key, 'Content-Type': 'application/json' },
  });
  if (!resp.ok) throw new Error(`Token exchange failed: ${resp.status}`);

  const data = (await resp.json()) as {
    access_token?: unknown;
    expires_in?: unknown;
    collector_id?: unknown;
    tier?: unknown;
  };
  if (typeof data.access_token !== 'string') {
    throw new Error('Token response missing access_token');
  }
  await setJwtToken(data.access_token);
  return {
    token: data.access_token,
    expiresIn: typeof data.expires_in === 'number' ? data.expires_in : null,
    collectorId: typeof data.collector_id === 'string' ? data.collector_id : null,
    tier: typeof data.tier === 'string' ? data.tier : null,
  };
}
