import type { LLMProvider } from '../providers/types.js';
import { logger } from '../index.js';

export enum CircuitState {
  Closed = 'closed',
  Open = 'open',
  HalfOpen = 'half-open',
}

export class Slot {
  readonly provider: LLMProvider;
  readonly model: string;

  private state: CircuitState = CircuitState.Closed;
  private failureCount = 0;
  private lastFailureTime = 0;
  private readonly failureThreshold: number;
  private readonly probeIntervalMs: number;

  constructor(
    provider: LLMProvider,
    model: string,
    failureThreshold: number,
    probeIntervalMs: number
  ) {
    this.provider = provider;
    this.model = model;
    this.failureThreshold = failureThreshold;
    this.probeIntervalMs = probeIntervalMs;
  }

  get circuitState(): CircuitState {
    return this.state;
  }

  isAvailable(): boolean {
    if (this.state === CircuitState.Closed) {
      return true;
    }

    if (this.state === CircuitState.Open) {
      const elapsed = Date.now() - this.lastFailureTime;
      if (elapsed >= this.probeIntervalMs) {
        this.state = CircuitState.HalfOpen;
        logger.info(
          {
            provider: this.provider.name,
            model: this.model,
            from: CircuitState.Open,
            to: CircuitState.HalfOpen,
          },
          'Circuit breaker state transition'
        );
        return true;
      }
      return false;
    }

    // HalfOpen — allow one probe
    return true;
  }

  recordSuccess(): void {
    const previousState = this.state;
    this.failureCount = 0;
    this.state = CircuitState.Closed;

    if (previousState !== CircuitState.Closed) {
      logger.info(
        { provider: this.provider.name, model: this.model, from: previousState, to: this.state },
        'Circuit breaker state transition'
      );
    }
  }

  recordFailure(): void {
    this.failureCount++;
    this.lastFailureTime = Date.now();

    if (this.failureCount >= this.failureThreshold) {
      const previousState = this.state;
      this.state = CircuitState.Open;

      if (previousState !== CircuitState.Open) {
        logger.warn(
          {
            provider: this.provider.name,
            model: this.model,
            from: previousState,
            to: this.state,
            failures: this.failureCount,
          },
          'Circuit breaker state transition'
        );
      }
    }
  }

  toStatus(): { provider: string; model: string; state: string; failures: number } {
    return {
      provider: this.provider.name,
      model: this.model,
      state: this.state,
      failures: this.failureCount,
    };
  }
}
