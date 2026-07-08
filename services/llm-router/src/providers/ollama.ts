import type { LLMProvider, Message, CompletionOptions, LLMResult } from './types.js';
import { logger } from '../index.js';

interface OllamaChatResponse {
  model: string;
  message: { role: string; content: string };
  done: boolean;
  total_duration?: number;
  prompt_eval_count?: number;
  eval_count?: number;
}

interface OllamaTagsResponse {
  models: Array<{ name: string; model: string }>;
}

export class OllamaProvider implements LLMProvider {
  readonly name: string;
  private readonly baseUrl: string;

  constructor(name: string, baseUrl: string) {
    this.name = name;
    this.baseUrl = baseUrl.replace(/\/$/, '');
  }

  async complete(messages: Message[], options: CompletionOptions): Promise<LLMResult> {
    const startMs = performance.now();

    const body = {
      model: options.model,
      messages,
      stream: false,
      // Qwen3 and other reasoning models default to a slow <think> pass that
      // wastes tokens and seconds; enrichment wants fast structured JSON, so
      // disable it. Harmless for non-thinking models.
      think: false,
      options: {
        num_predict: options.maxTokens,
        temperature: options.temperature,
      },
      // Native grammar-constrained decoding: passing the JSON Schema as `format`
      // forces Ollama to emit only schema-valid output (correct enum values,
      // required fields), which eliminates the "model returned an out-of-enum
      // value → coerced to a default" losses. Falls back to plain JSON mode.
      format: options.jsonSchema ?? (options.jsonMode ? 'json' : undefined),
    };

    // Bound the call so a cold model-load or hung host can't block the whole
    // request path; the pool will fail this slot over to the next.
    const response = await fetch(`${this.baseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(60_000),
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => 'unknown');
      throw new Error(`Provider ${this.name} returned ${response.status}: ${errorText}`);
    }

    const data = (await response.json()) as OllamaChatResponse;
    const latencyMs = Math.round(performance.now() - startMs);

    return {
      text: data.message.content,
      inputTokens: data.prompt_eval_count ?? 0,
      outputTokens: data.eval_count ?? 0,
      model: data.model,
      latencyMs,
    };
  }

  async healthCheck(): Promise<boolean> {
    try {
      const response = await fetch(`${this.baseUrl}/api/tags`, {
        method: 'GET',
        signal: AbortSignal.timeout(5000),
      });
      return response.ok;
    } catch {
      return false;
    }
  }

  async listModels(): Promise<string[]> {
    try {
      const response = await fetch(`${this.baseUrl}/api/tags`, {
        method: 'GET',
        signal: AbortSignal.timeout(5000),
      });

      if (!response.ok) {
        return [];
      }

      const data = (await response.json()) as OllamaTagsResponse;
      return data.models.map((m) => m.name);
    } catch (err) {
      logger.warn({ provider: this.name, err }, 'Error listing Ollama models');
      return [];
    }
  }
}
