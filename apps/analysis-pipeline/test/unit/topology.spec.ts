import { describe, it, expect } from 'vitest';
import { QUEUE_NAMES, EXCHANGE_NAMES } from '../../src/topology/topology.module';

describe('RabbitMQ topology constants', () => {
  it('declares the ingest.valid exchange', () => {
    expect(EXCHANGE_NAMES.INGEST_VALID).toBe('ingest.valid');
  });

  it('declares the analysis.ready exchange', () => {
    expect(EXCHANGE_NAMES.ANALYSIS_READY).toBe('analysis.ready');
  });

  it('declares the alerts.trigger exchange', () => {
    expect(EXCHANGE_NAMES.ALERTS_TRIGGER).toBe('alerts.trigger');
  });

  it('declares the model.events exchange', () => {
    expect(EXCHANGE_NAMES.MODEL_EVENTS).toBe('model.events');
  });

  it('declares q.dedup with correct name', () => {
    expect(QUEUE_NAMES.DEDUP).toBe('q.dedup');
  });

  it('declares q.trust_score with correct name', () => {
    expect(QUEUE_NAMES.TRUST_SCORE).toBe('q.trust_score');
  });

  it('declares q.alert.push with correct name', () => {
    expect(QUEUE_NAMES.ALERT_PUSH).toBe('q.alert.push');
  });
});
