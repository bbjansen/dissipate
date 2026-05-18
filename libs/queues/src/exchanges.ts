// SPDX-License-Identifier: AGPL-3.0-only
// Matches design spec §6.4 exactly.

export const Exchanges = {
  INGEST_RAW:        'ingest.raw',
  INGEST_VALID:      'ingest.valid',
  ANALYSIS_FANOUT:   'analysis.fanout',
  ANALYSIS_READY:    'analysis.ready',
  ANALYSIS_COMPLETE: 'analysis.complete',
  ALERTS_TRIGGER:    'alerts.trigger',
  QUARANTINE:        'quarantine',
  DLQ_QUARANTINE:    'dlq.quarantine',
  MODEL_EVENTS:      'model.events',
  DELETION:          'dissipate.deletion',
} as const;

export type ExchangeName = typeof Exchanges[keyof typeof Exchanges];
