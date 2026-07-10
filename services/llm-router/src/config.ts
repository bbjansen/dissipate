export interface ProviderConfig {
  name: string;
  type: 'openai-compatible' | 'ollama';
  baseUrl: string;
  apiKey?: string;
  models: string[];
}

export interface TierConfig {
  model: string;
  fallbackModel?: string;
  maxTokens: number;
}

export interface AppConfig {
  port: number;
  maxRetries: number;
  databaseUrl?: string;
  providers: ProviderConfig[];
  /**
   * Local Ollama model used for the full (enrichment) and detection tiers when
   * the remote proxy is exhausted/rate-limited. Must be a model actually
   * pulled on the Ollama host — defaults to qwen3:4b (small, JSON-capable).
   */
  ollamaModel: string;
  tiers: {
    triage: TierConfig;
    full: TierConfig;
    detection: TierConfig;
  };
  circuitBreaker: {
    failureThreshold: number;
    probeIntervalMs: number;
  };
}

function requireEnv(key: string): string {
  const value = process.env[key];
  if (!value) {
    throw new Error(`Missing required environment variable: ${key}`);
  }
  return value;
}

function optionalEnv(key: string, fallback: string): string {
  return process.env[key] ?? fallback;
}

export function loadConfig(): AppConfig {
  const providers: ProviderConfig[] = [];

  const claudeProxyUrl = process.env['CLAUDE_PROXY_URL'];
  if (claudeProxyUrl) {
    providers.push({
      name: 'claude-proxy',
      type: 'openai-compatible',
      baseUrl: claudeProxyUrl,
      // Required when the proxy is the remote Cloudflare Worker (bearer
      // auth); the legacy localhost proxy ignores it.
      apiKey: process.env['CLAUDE_PROXY_API_KEY'],
      models: [
        optionalEnv('FULL_MODEL', 'claude-sonnet-4-6'),
        optionalEnv('FULL_FALLBACK_MODEL', 'claude-opus-4-8'),
        optionalEnv('TRIAGE_MODEL', 'claude-haiku-4-5'),
      ],
    });
  }

  const openaiApiKey = process.env['OPENAI_API_KEY'];
  if (openaiApiKey) {
    providers.push({
      name: 'openai',
      type: 'openai-compatible',
      baseUrl: 'https://api.openai.com/v1',
      apiKey: openaiApiKey,
      models: ['gpt-4o', 'gpt-4o-mini'],
    });
  }

  const ollamaUrl = process.env['OLLAMA_URL'];
  if (ollamaUrl) {
    providers.push({
      name: 'ollama',
      type: 'ollama',
      baseUrl: ollamaUrl,
      models: [],
    });
  }

  if (providers.length === 0) {
    throw new Error(
      'No providers configured. Set at least one of: CLAUDE_PROXY_URL, OPENAI_API_KEY, OLLAMA_URL'
    );
  }

  return {
    port: parseInt(optionalEnv('PORT', '3457'), 10),
    maxRetries: parseInt(optionalEnv('MAX_RETRIES', '2'), 10),
    databaseUrl: process.env['DATABASE_URL'],
    providers,
    ollamaModel: optionalEnv('OLLAMA_MODEL', 'qwen3:1.7b'),
    // Local-Ollama-first defaults: the cloud proxy (Claude/Opus) is unreliable
    // for enrichment (opus rejects prefill; chronic 429s), so every tier
    // defaults to a local qwen3 model. Override the *_MODEL env vars to route a
    // tier back to a cloud provider.
    tiers: {
      triage: {
        model: optionalEnv('TRIAGE_MODEL', 'qwen3:1.7b'),
        maxTokens: parseInt(optionalEnv('TRIAGE_MAX_TOKENS', '512'), 10),
      },
      full: {
        model: optionalEnv('FULL_MODEL', 'qwen3:1.7b'),
        fallbackModel: optionalEnv('FULL_FALLBACK_MODEL', 'qwen3:1.7b'),
        maxTokens: parseInt(optionalEnv('FULL_MAX_TOKENS', '2048'), 10),
      },
      detection: {
        model: optionalEnv('DETECTION_MODEL', 'qwen3:1.7b'),
        maxTokens: parseInt(optionalEnv('DETECTION_MAX_TOKENS', '1024'), 10),
      },
    },
    circuitBreaker: {
      failureThreshold: 5,
      probeIntervalMs: 60_000,
    },
  };
}
