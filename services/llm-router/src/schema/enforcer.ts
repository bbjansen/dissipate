import type { Message } from "../providers/types.js";
import type { LLMResult } from "../providers/types.js";
import { validateResponse, type JsonSchema } from "./validator.js";
import type { ProviderPool } from "../pool/pool.js";
import { logger } from "../index.js";

interface EnforceOptions {
  tier: "triage" | "full";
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

  let lastError = "";
  let lastRaw: LLMResult | undefined;

  for (let attempt = 1; attempt <= options.maxRetries + 1; attempt++) {
    const callMessages =
      attempt === 1
        ? [...augmentedMessages, { role: "assistant" as const, content: "{" }]
        : addRetryFeedback(augmentedMessages, lastError);

    const result = await pool.complete(options.tier, callMessages, {
      maxTokens: options.maxTokens,
      temperature: options.temperature,
      jsonMode: true,
    });

    lastRaw = result;

    const fullText = result.text.trim();

    // Detect model safety refusals — log the full refusal text for analysis,
    // then fail fast instead of wasting retries
    const lowerText = fullText.toLowerCase();
    if (
      !fullText.startsWith("{") &&
      !fullText.startsWith("[") &&
      (lowerText.startsWith("i'm") ||
       lowerText.startsWith("i can't") ||
       lowerText.startsWith("i cannot") ||
       lowerText.startsWith("i won't") ||
       lowerText.startsWith("i don't") ||
       lowerText.startsWith("i need to") ||
       lowerText.startsWith("sorry") ||
       lowerText.startsWith("this content") ||
       lowerText.includes("i can't assist") ||
       lowerText.includes("i cannot help"))
    ) {
      logger.error(
        { tier: options.tier, refusal: fullText.slice(0, 500), model: result.model },
        "Model refused to analyze content — logged for review"
      );
      throw new SchemaEnforcementError(
        `Model refused: ${fullText.slice(0, 200)}`,
        result
      );
    }

    const validation = validateResponse(fullText, schema);
    if (validation.data) {
      return { data: validation.data, raw: result, attempts: attempt };
    }

    lastError = validation.error ?? "Unknown validation error";
    logger.warn(
      { attempt, maxRetries: options.maxRetries, error: lastError },
      "Schema validation failed, retrying"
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
    "\n\n## Response Format (MANDATORY)",
    "You MUST respond with a valid JSON object matching this schema exactly:",
    schemaDescription,
    "Do NOT include markdown fences. Output raw JSON only.",
  ].join("\n");

  const result = [...messages];
  const systemIdx = result.findIndex((m) => m.role === "system");

  if (systemIdx >= 0) {
    result[systemIdx] = {
      ...result[systemIdx],
      content: result[systemIdx].content + injection,
    };
  } else {
    result.unshift({ role: "system", content: injection.trim() });
  }

  return result;
}

function buildSchemaDescription(schema: JsonSchema): string {
  const lines: string[] = [`Schema "${schema.name}":`];
  const props = schema.schema.properties;
  const required = new Set(schema.schema.required ?? []);

  if (props) {
    for (const [key, prop] of Object.entries(props)) {
      const req = required.has(key) ? " (REQUIRED)" : " (optional)";
      let desc = `  - ${key}: ${prop.type ?? "any"}${req}`;

      if (prop.enum) {
        desc += ` — must be one of: ${prop.enum.map((e) => `"${e}"`).join(", ")}`;
      }
      if (prop.description) {
        desc += ` — ${prop.description}`;
      }

      lines.push(desc);
    }
  }

  return lines.join("\n");
}

function addRetryFeedback(messages: Message[], error: string): Message[] {
  return [
    ...messages,
    {
      role: "user",
      content: `Your previous response was invalid JSON. Error: ${error}\n\nPlease try again. Output ONLY a valid JSON object matching the schema.`,
    },
    { role: "assistant", content: "{" },
  ];
}

export class SchemaEnforcementError extends Error {
  readonly lastResult?: LLMResult;

  constructor(message: string, lastResult?: LLMResult) {
    super(message);
    this.name = "SchemaEnforcementError";
    this.lastResult = lastResult;
  }
}
