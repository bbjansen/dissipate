export interface Message {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface CompletionOptions {
  model: string;
  maxTokens: number;
  temperature: number;
  jsonMode: boolean;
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
