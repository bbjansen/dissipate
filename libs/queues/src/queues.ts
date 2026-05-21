// SPDX-License-Identifier: AGPL-3.0-only

export const Queues = {
  // Primary consumers
  VALIDATE:          'q.validate',
  DEDUP:             'q.dedup',
  TRUST_SCORE:       'q.trust_score',
  FEATURE_GRAPH:     'q.feature.graph',
  FEATURE_URL:       'q.feature.url',
  FEATURE_TEMPORAL:  'q.feature.temporal',
  FEATURE_COGNITIVE: 'q.feature.cognitive',
  FEATURE_CLIP:      'q.feature.clip',
  FEATURE_STEGO:     'q.feature.stego',
  FEATURE_ML_SCORE:  'q.feature.ml_score',
  FEATURE_LLM:       'q.feature.llm',
  ALERT_PUSH:        'q.alert.push',
  PUSH_DELIVER:      'q.push.deliver',
  CAMPAIGN:          'q.campaign',
  QUARANTINE:        'q.quarantine',
  RADAR_EVALUATE:      'q.radar.evaluate',
  GRAPH_SYNC:          'q.graph.sync',
  // Dead-letter queues — .dlq suffix
  DLQ_VALIDATE:          'q.validate.dlq',
  DLQ_DEDUP:             'q.dedup.dlq',
  DLQ_TRUST_SCORE:       'q.trust_score.dlq',
  DLQ_FEATURE_GRAPH:     'q.feature.graph.dlq',
  DLQ_FEATURE_URL:       'q.feature.url.dlq',
  DLQ_FEATURE_TEMPORAL:  'q.feature.temporal.dlq',
  DLQ_FEATURE_COGNITIVE: 'q.feature.cognitive.dlq',
  DLQ_FEATURE_CLIP:      'q.feature.clip.dlq',
  DLQ_FEATURE_STEGO:     'q.feature.stego.dlq',
  DLQ_FEATURE_ML_SCORE:  'q.feature.ml_score.dlq',
  DLQ_FEATURE_LLM:       'q.feature.llm.dlq',
  DLQ_ALERT_PUSH:        'q.alert.push.dlq',
  DLQ_PUSH_DELIVER:      'q.push.deliver.dlq',
  DLQ_CAMPAIGN:          'q.campaign.dlq',
  DLQ_QUARANTINE:        'q.quarantine.dlq',
  DLQ_RADAR_EVALUATE:    'q.radar.evaluate.dlq',
  DLQ_GRAPH_SYNC:        'q.graph.sync.dlq',
} as const;

export type QueueName = typeof Queues[keyof typeof Queues];
