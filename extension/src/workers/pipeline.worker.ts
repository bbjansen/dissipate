/// <reference lib="webworker" />
import { LocalSQLiteStore } from './storage/local-sqlite.store';

const store = new LocalSQLiteStore();
let ready = false;

async function init(): Promise<void> {
  await store.initialize();
  ready = true;
  self.postMessage({ type: 'WORKER_READY' });
}

self.addEventListener('message', async (event: MessageEvent) => {
  if (!ready) {
    self.postMessage({ type: 'WORKER_NOT_READY' });
    return;
  }
  // Message routing added in Task 3 (repository layer)
  void event;
});

init().catch(err => {
  self.postMessage({ type: 'WORKER_INIT_ERROR', error: String(err) });
});
