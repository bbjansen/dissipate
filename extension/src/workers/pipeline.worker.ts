/// <reference lib="webworker" />
import { openSqlite } from '../storage/sqlite/driver';
import { runMigrations } from '../storage/sqlite/migration-runner';
import { LocalObservationRepo } from '../repositories/local-observation.repo';
import { LocalAccountRepo } from '../repositories/local-account.repo';
import type { StoredObservation } from '../shared/types/observation.types';

let obsRepo: LocalObservationRepo;
let accountRepo: LocalAccountRepo;
let ready = false;
let initPromise: Promise<void> | null = null;

async function init(): Promise<void> {
  if (initPromise) return initPromise;
  initPromise = (async () => {
    const db = await openSqlite();
    await runMigrations(db);
    obsRepo = new LocalObservationRepo(db);
    accountRepo = new LocalAccountRepo(db);
    ready = true;
    self.postMessage({ type: 'READY' });
  })();
  return initPromise;
}

self.onmessage = async (event: MessageEvent) => {
  const { type, payload } = event.data as { type: string; payload: Record<string, unknown> };

  if (type === 'INIT') {
    await init();
    return;
  }

  if (!ready) {
    self.postMessage({ type: 'WORKER_NOT_READY' });
    return;
  }

  if (type === 'OBSERVATION_BATCH') {
    const observations = payload['observations'] as StoredObservation[];
    for (const obs of observations) {
      await accountRepo.upsert({
        author_id_hash: obs.author_id_hash,
        platform: obs.platform,
        first_seen_at: obs.observed_at,
        last_seen_at: obs.observed_at,
        obs_count: 0,
        followers: null,
        following: null,
        location: obs.location ?? null,
      });
      await obsRepo.upsert(obs);
    }
    self.postMessage({ type: 'BATCH_STORED', count: observations.length });
    return;
  }

  self.postMessage({ type: 'UNKNOWN_MESSAGE', originalType: type });
};

// Auto-init on worker startup
init().catch(err => {
  self.postMessage({ type: 'WORKER_INIT_ERROR', error: String(err) });
});
