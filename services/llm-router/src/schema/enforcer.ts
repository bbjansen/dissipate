import type { Message } from '../providers/types.js';
import type { LLMResult } from '../providers/types.js';
import { validateResponse, type JsonSchema } from './validator.js';
import type { ProviderPool } from '../pool/pool.js';
import { logger } from '../index.js';

interface EnforceOptions {
  tier: 'triage' | 'full' | 'detection';
  maxTokens: number;
  temperature: number;
  maxRetries: number;
}

export interface EnforceResult {
  data: Record<string, unknown>;
  raw: LLMResult;
  attempts: number;
}

export async function enforceSchema(
  pool: ProviderPool,
  messages: Message[],
  schema: JsonSchema,
  options: EnforceOptions
): Promise<EnforceResult> {
  const augmentedMessages = injectSchemaPrompt(messages, schema);

  let lastError = '';
  let lastRaw: LLMResult | undefined;

  for (let attempt = 1; attempt <= options.maxRetries + 1; attempt++) {
    const callMessages =
      attempt === 1
        ? [...augmentedMessages, { role: 'assistant' as const, content: '{' }]
        : addRetryFeedback(augmentedMessages, lastError);

    const result = await pool.complete(options.tier, callMessages, {
      maxTokens: options.maxTokens,
      temperature: options.temperature,
      jsonMode: true,
      // Hand the schema to providers that support native constrained decoding
      // (Ollama). The schema is already prompt-injected above and validated
      // below, so providers without native support are unaffected.
      jsonSchema: schema as unknown as Record<string, unknown>,
    });

    lastRaw = result;

    let fullText = result.text.trim();

    // Strip markdown fences before validation
    let cleanedText = fullText;
    if (cleanedText.startsWith('```')) {
      const lines = cleanedText.split('\n');
      lines.shift(); // remove opening ```json
      if (lines.length > 0 && lines[lines.length - 1].trim() === '```') {
        lines.pop(); // remove closing ```
      }
      cleanedText = lines.join('\n').trim();
    }

    // Every attempt primes the model with a leading '{' assistant prefill
    // (attempt 1 above, and addRetryFeedback on retries). Anthropic (and most
    // OpenAI-compatible providers) do NOT echo an assistant prefill back, so the
    // response is the object body without its opening brace (`"field": ...}`).
    // A JSON object body always starts with a quoted key, so reattach the '{'
    // when the response starts with '"' — this rescues the prefill case while
    // letting genuine prose/refusals fall through to the non-JSON check below.
    // (Ollama's native constrained output already includes the '{'.)
    if (cleanedText.startsWith('"')) {
      cleanedText = `{${cleanedText}`;
      fullText = cleanedText;
    }

    // Detect non-JSON responses — if it doesn't start with { or [
    // after fence stripping, the model refused or produced prose.
    if (!cleanedText.startsWith('{') && !cleanedText.startsWith('[')) {
      logger.error(
        { tier: options.tier, response: fullText.slice(0, 500), model: result.model },
        'Model returned non-JSON response (likely refusal or prose)'
      );
      throw new SchemaEnforcementError(
        `Model returned non-JSON: ${fullText.slice(0, 200)}`,
        result
      );
    }

    const validation = validateResponse(cleanedText, schema);
    if (validation.data) {
      return { data: validation.data, raw: result, attempts: attempt };
    }

    lastError = validation.error ?? 'Unknown validation error';
    logger.warn(
      { attempt, maxRetries: options.maxRetries, error: lastError },
      'Schema validation failed, retrying'
    );
  }

  throw new SchemaEnforcementError(
    `Failed to get valid response after ${options.maxRetries + 1} attempts: ${lastError}`,
    lastRaw
  );
}

function injectSchemaPrompt(messages: Message[], schema: JsonSchema): Message[] {
  const schemaDescription = buildSchemaDescription(schema);
  const injection = [
    '\n\n## Response Format (MANDATORY)',
    'You MUST respond with a valid JSON object matching this schema exactly:',
    schemaDescription,
    'Do NOT include markdown fences. Output raw JSON only.',
  ].join('\n');

  const result = [...messages];
  const systemIdx = result.findIndex((m) => m.role === 'system');

  if (systemIdx >= 0) {
    result[systemIdx] = {
      ...result[systemIdx],
      content: result[systemIdx].content + injection,
    };
  } else {
    result.unshift({ role: 'system', content: injection.trim() });
  }

  return result;
}

function buildSchemaDescription(schema: JsonSchema): string {
  const lines: string[] = [`Schema "${schema.name}":`];
  const props = schema.schema.properties;
  const required = new Set(schema.schema.required ?? []);

  if (props) {
    for (const [key, prop] of Object.entries(props)) {
      const req = required.has(key) ? ' (REQUIRED)' : ' (optional)';
      let desc = `  - ${key}: ${prop.type ?? 'any'}${req}`;

      if (prop.enum) {
        desc += ` — must be one of: ${prop.enum.map((e) => `"${e}"`).join(', ')}`;
      }
      if (prop.description) {
        desc += ` — ${prop.description}`;
      }

      lines.push(desc);
    }
  }

  return lines.join('\n');
}

function addRetryFeedback(messages: Message[], error: string): Message[] {
  return [
    ...messages,
    {
      role: 'user',
      content: `Your previous response was invalid JSON. Error: ${error}\n\nPlease try again. Output ONLY a valid JSON object matching the schema.`,
    },
    { role: 'assistant', content: '{' },
  ];
}

export class SchemaEnforcementError extends Error {
  readonly lastResult?: LLMResult;

  constructor(message: string, lastResult?: LLMResult) {
    super(message);
    this.name = 'SchemaEnforcementError';
    this.lastResult = lastResult;
  }
}
