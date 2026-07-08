export interface Message {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface CompletionOptions {
  model: string;
  maxTokens: number;
  temperature: number;
  jsonMode: boolean;
  /**
   * A JSON Schema to constrain generation. Providers that support native
   * grammar-constrained output (Ollama's `format`) use it to guarantee valid
   * structure/enum values; others ignore it (the schema is also prompt-injected
   * and validated post-hoc by the enforcer).
   */
  jsonSchema?: Record<string, unknown>;
}

export interface LLMResult {
  text: string;
  inputTokens: number;
  outputTokens: number;
  model: string;
  latencyMs: number;
}

export interface LLMProvider {
  readonly name: string;
  complete(messages: Message[], options: CompletionOptions): Promise<LLMResult>;
  healthCheck(): Promise<boolean>;
  listModels(): Promise<string[]>;
}
