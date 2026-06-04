import type { ObservationItemDto } from './mapper.js';

const EXTENSION_VERSION = 'data-collector/0.1.0';

export interface UploaderOptions {
  baseUrl: string;
  collectorHash: string;
  tier: number;
  batchSize: number;
  fetchFn?: typeof fetch;
  maxRetries?: number;
  baseRetryDelayMs?: number;
}

export class Uploader {
  private readonly baseUrl: string;
  private readonly collectorHash: string;
  private readonly tier: number;
  private readonly batchSize: number;
  private readonly fetchFn: typeof fetch;
  private readonly maxRetries: number;
  private readonly baseRetryDelayMs: number;

  constructor(opts: UploaderOptions) {
    this.baseUrl = opts.baseUrl;
    this.collectorHash = opts.collectorHash;
    this.tier = opts.tier;
    this.batchSize = opts.batchSize;
    this.fetchFn = opts.fetchFn ?? fetch;
    this.maxRetries = opts.maxRetries ?? 3;
    this.baseRetryDelayMs = opts.baseRetryDelayMs ?? 1000;
  }

  async upload(observations: ObservationItemDto[], collectorHashOverride?: string): Promise<void> {
    for (let i = 0; i < observations.length; i += this.batchSize) {
      const batch = observations.slice(i, i + this.batchSize);
      await this.sendBatch(batch, collectorHashOverride);
    }
  }

  private async sendBatch(
    batch: ObservationItemDto[],
    collectorHashOverride?: string
  ): Promise<void> {
    const url = `${this.baseUrl}/v1/observations/batch`;
    const body = JSON.stringify({
      observations: batch,
      extension_version: EXTENSION_VERSION,
      tier: this.tier,
    });

    let lastError: Error | null = null;

    for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
      if (attempt > 0) {
        const delay = this.baseRetryDelayMs * 2 ** (attempt - 1);
        await new Promise((r) => setTimeout(r, delay));
      }

      const response = await this.fetchFn(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-API-Key': collectorHashOverride ?? this.collectorHash,
        },
        body,
      });

      if (response.ok) return;

      const text = await response.text().catch(() => '');
      lastError = new Error(`API ${response.status}: ${text}`);

      if (response.status >= 400 && response.status < 500 && response.status !== 429) {
        throw lastError;
      }
    }

    throw lastError!;
  }
}
