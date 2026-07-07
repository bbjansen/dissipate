import type { LLMProvider, Message, CompletionOptions, LLMResult } from './types.js';
import { logger } from '../index.js';

interface OpenAIResponse {
  id: string;
  object: string;
  created: number;
  model: string;
  choices: Array<{
    index: number;
    message: { role: string; content: string | null };
    finish_reason: string;
  }>;
  usage?: {
    prompt_tokens: number;
    completion_tokens: number;
    total_tokens: number;
  };
}

interface OpenAIModelsResponse {
  data: Array<{ id: string; object: string }>;
}

export class OpenAICompatibleProvider implements LLMProvider {
  readonly name: string;
  private readonly baseUrl: string;
  private readonly apiKey?: string;
  private readonly knownModels: string[];

  constructor(name: string, baseUrl: string, apiKey?: string, knownModels: string[] = []) {
    this.name = name;
    this.baseUrl = baseUrl.replace(/\/$/, '');
    this.apiKey = apiKey;
    this.knownModels = knownModels;
  }

  async complete(messages: Message[], options: CompletionOptions): Promise<LLMResult> {
    const startMs = performance.now();

    const body: Record<string, unknown> = {
      model: options.model,
      messages,
      max_tokens: options.maxTokens,
      temperature: options.temperature,
    };

    if (options.jsonMode) {
      body['response_format'] = { type: 'json_object' };
    }

    let response = await fetch(`${this.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: this.buildHeaders(),
      body: JSON.stringify(body),
    });

    // Newer Claude models (Opus 4.8+) reject `temperature` as deprecated.
    // Retry once without it rather than pinning a per-model capability list.
    if (response.status === 400 && 'temperature' in body) {
      const errorText = await response
        .clone()
        .text()
        .catch(() => '');
      if (errorText.includes('temperature')) {
        logger.warn(
          { provider: this.name, model: options.model },
          'Upstream rejected temperature as deprecated — retrying without it'
        );
        delete body['temperature'];
        response = await fetch(`${this.baseUrl}/chat/completions`, {
          method: 'POST',
          headers: this.buildHeaders(),
          body: JSON.stringify(body),
        });
      }
    }

    if (!response.ok) {
      const errorText = await response.text().catch(() => 'unknown');
      throw new Error(`Provider ${this.name} returned ${response.status}: ${errorText}`);
    }

    const data = (await response.json()) as OpenAIResponse;
    const latencyMs = Math.round(performance.now() - startMs);

    const content = data.choices?.[0]?.message?.content;
    if (content === null || content === undefined) {
      throw new Error(`Provider ${this.name} returned empty content`);
    }

    return {
      text: content,
      inputTokens: data.usage?.prompt_tokens ?? 0,
      outputTokens: data.usage?.completion_tokens ?? 0,
      model: data.model,
      latencyMs,
    };
  }

  async healthCheck(): Promise<boolean> {
    try {
      const response = await fetch(`${this.baseUrl}/models`, {
        method: 'GET',
        headers: this.buildHeaders(),
        signal: AbortSignal.timeout(5000),
      });
      return response.ok;
    } catch {
      return false;
    }
  }

  async listModels(): Promise<string[]> {
    try {
      const response = await fetch(`${this.baseUrl}/models`, {
        method: 'GET',
        headers: this.buildHeaders(),
        signal: AbortSignal.timeout(5000),
      });

      if (!response.ok) {
        logger.warn({ provider: this.name, status: response.status }, 'Failed to list models');
        return this.knownModels;
      }

      const data = (await response.json()) as OpenAIModelsResponse;
      return data.data.map((m) => m.id);
    } catch (err) {
      logger.warn({ provider: this.name, err }, 'Error listing models, returning known models');
      return this.knownModels;
    }
  }

  private buildHeaders(): Record<string, string> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (this.apiKey) {
      headers['Authorization'] = `Bearer ${this.apiKey}`;
    }
    return headers;
  }
}
