export interface GraphAccountDto {
  rest_id: string;
  screen_name: string;
  followers_count: number;
  friends_count: number;
  created_at: string;
  relationship: 'follows' | 'followed_by';
}

export interface GraphSyncResultDto {
  user_id: string;
  platform: 'x_twitter';
  handle: string;
  accounts: GraphAccountDto[];
}

export interface GraphUploaderOptions {
  baseUrl: string;
  collectorHash: string;
  fetchFn?: typeof fetch;
  maxRetries?: number;
  baseRetryDelayMs?: number;
}

export class GraphUploader {
  private readonly baseUrl: string;
  private readonly collectorHash: string;
  private readonly fetchFn: typeof fetch;
  private readonly maxRetries: number;
  private readonly baseRetryDelayMs: number;

  constructor(opts: GraphUploaderOptions) {
    this.baseUrl = opts.baseUrl;
    this.collectorHash = opts.collectorHash;
    this.fetchFn = opts.fetchFn ?? fetch;
    this.maxRetries = opts.maxRetries ?? 3;
    this.baseRetryDelayMs = opts.baseRetryDelayMs ?? 1000;
  }

  async upload(result: GraphSyncResultDto): Promise<void> {
    const url = `${this.baseUrl}/v1/shield/graph-sync/results`;
    const body = JSON.stringify(result);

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
          'X-API-Key': this.collectorHash,
        },
        body,
      });

      if (response.ok) return;

      const text = await response.text().catch(() => '');
      lastError = new Error(`API ${response.status}: ${text}`);

      // Don't retry on client errors (except 429)
      if (response.status >= 400 && response.status < 500 && response.status !== 429) {
        throw lastError;
      }
    }

    throw lastError!;
  }
}
