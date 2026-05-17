/// <reference types="chrome"/>
import { ObservationCollector } from './observation.collector';
import { AdapterRegistry } from './adapters/adapter.registry';

const sessionId = crypto.randomUUID();
const adapter = AdapterRegistry.forHostname(location.hostname);

if (adapter) {
  const collector = new ObservationCollector({
    adapter,
    sessionId,
    dedupeWindowMs: 5_000,
    batchMaxSize: 10,
    batchFlushIntervalMs: 2_000,
  });
  collector.start();
}
