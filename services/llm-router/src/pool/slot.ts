import type { LLMProvider } from "../providers/types.js";

export enum CircuitState {
  Closed = "closed",
  Open = "open",
  HalfOpen = "half-open",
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
        return true;
      }
      return false;
    }

    // HalfOpen — allow one probe
    return true;
  }

  recordSuccess(): void {
    this.failureCount = 0;
    this.state = CircuitState.Closed;
  }

  recordFailure(): void {
    this.failureCount++;
    this.lastFailureTime = Date.now();

    if (this.failureCount >= this.failureThreshold) {
      this.state = CircuitState.Open;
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
