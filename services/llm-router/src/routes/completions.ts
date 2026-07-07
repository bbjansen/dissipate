import type { FastifyInstance } from 'fastify';
import { ProviderPool, ProvidersExhaustedError } from '../pool/pool.js';
import type { Message } from '../providers/types.js';
import type { AppConfig } from '../config.js';
import { enforceSchema, SchemaEnforcementError } from '../schema/enforcer.js';
import type { JsonSchema } from '../schema/validator.js';
import { logCall } from '../logging/call-logger.js';
import { logger } from '../index.js';

interface CompletionRequestBody {
  model?: string;
  messages: Message[];
  max_tokens?: number;
  temperature?: number;
  response_format?: {
    type: 'json_object' | 'json_schema' | 'text';
    json_schema?: JsonSchema;
  };
  metadata?: {
    tier?: 'triage' | 'full' | 'detection';
    observation_id?: string;
  };
}

export function registerCompletionsRoute(
  app: FastifyInstance,
  pool: ProviderPool,
  config: AppConfig
): void {
  app.post<{ Body: CompletionRequestBody }>('/v1/chat/completions', async (request, reply) => {
    const body = request.body;

    if (!body.messages || !Array.isArray(body.messages) || body.messages.length === 0) {
      return reply.status(400).send({
        error: {
          message: 'messages is required and must be a non-empty array',
          type: 'invalid_request_error',
        },
      });
    }

    const tier = body.metadata?.tier ?? 'full';
    const tierConfig = config.tiers[tier];
    const maxTokens = body.max_tokens ?? tierConfig.maxTokens;
    const temperature = body.temperature ?? 0.1;
    const observationId = body.metadata?.observation_id;

    try {
      // Schema enforcement path
      if (body.response_format?.type === 'json_schema' && body.response_format.json_schema) {
        const result = await enforceSchema(pool, body.messages, body.response_format.json_schema, {
          tier,
          maxTokens,
          temperature,
          maxRetries: config.maxRetries,
        });

        logCall({
          tier,
          model: result.raw.model,
          inputTokens: result.raw.inputTokens,
          outputTokens: result.raw.outputTokens,
          latencyMs: result.raw.latencyMs,
          success: true,
          observationId,
        });

        return reply.send(buildResponse(JSON.stringify(result.data), result.raw.model, result.raw));
      }

      // Standard completion path
      const jsonMode = body.response_format?.type === 'json_object';
      const result = await pool.complete(tier, body.messages, {
        maxTokens,
        temperature,
        jsonMode,
      });

      logCall({
        tier,
        model: result.model,
        inputTokens: result.inputTokens,
        outputTokens: result.outputTokens,
        latencyMs: result.latencyMs,
        success: true,
        observationId,
      });

      return reply.send(buildResponse(result.text, result.model, result));
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      logger.error({ err: message, tier }, 'Completion request failed');

      logCall({
        tier,
        model: 'unknown',
        inputTokens: 0,
        outputTokens: 0,
        latencyMs: 0,
        success: false,
        errorMessage: message,
        observationId,
      });

      // 503 (retryable) when upstreams are exhausted/rate-limited so the
      // caller requeues; 422 for schema failures; 502 for everything else.
      const statusCode =
        err instanceof ProvidersExhaustedError
          ? 503
          : err instanceof SchemaEnforcementError
            ? 422
            : 502;
      return reply.status(statusCode).send({
        error: {
          message,
          type: err instanceof ProvidersExhaustedError ? 'providers_exhausted' : 'server_error',
        },
      });
    }
  });
}

function buildResponse(
  content: string,
  model: string,
  result: { inputTokens: number; outputTokens: number }
) {
  return {
    id: `chatcmpl-${randomId()}`,
    object: 'chat.completion',
    created: Math.floor(Date.now() / 1000),
    model,
    choices: [
      {
        index: 0,
        message: { role: 'assistant', content },
        finish_reason: 'stop',
      },
    ],
    usage: {
      prompt_tokens: result.inputTokens,
      completion_tokens: result.outputTokens,
      total_tokens: result.inputTokens + result.outputTokens,
    },
  };
}

function randomId(): string {
  return Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15);
}
