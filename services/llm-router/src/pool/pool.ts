import type { LLMProvider, Message, CompletionOptions, LLMResult } from "../providers/types.js";
import { Slot } from "./slot.js";
import { logger } from "../index.js";
import type { AppConfig } from "../config.js";
import { OpenAICompatibleProvider } from "../providers/openai-compatible.js";
import { OllamaProvider } from "../providers/ollama.js";

export class ProviderPool {
  private triageSlots: Slot[] = [];
  private fullSlots: Slot[] = [];
  private triageIndex = 0;
  private fullIndex = 0;

  constructor(private readonly config: AppConfig) {
    this.initializeSlots();
  }

  private initializeSlots(): void {
    const providers = this.buildProviders();
    const { failureThreshold, probeIntervalMs } = this.config.circuitBreaker;

    // Separate providers by type for model assignment
    const claudeProviders = providers.filter(p => p.name.includes("claude"));
    const openaiProviders = providers.filter(p => p.name.includes("openai"));
    const ollamaProviders = providers.filter(p => p.name.includes("ollama"));

    // Triage slots: Claude first (primary), OpenAI fallback
    const triageModel = this.config.tiers.triage.model;
    for (const provider of claudeProviders) {
      this.triageSlots.push(new Slot(provider, triageModel, failureThreshold, probeIntervalMs));
    }
    for (const provider of openaiProviders) {
      this.triageSlots.push(new Slot(provider, "gpt-4o-mini", failureThreshold, probeIntervalMs));
    }

    // Full slots: Claude primary + fallback, then OpenAI fallback
    const fullModel = this.config.tiers.full.model;
    const fallbackModel = this.config.tiers.full.fallbackModel;
    for (const provider of claudeProviders) {
      this.fullSlots.push(new Slot(provider, fullModel, failureThreshold, probeIntervalMs));
    }
    if (fallbackModel) {
      for (const provider of claudeProviders) {
        this.fullSlots.push(new Slot(provider, fallbackModel, failureThreshold, probeIntervalMs));
      }
    }
    for (const provider of openaiProviders) {
      this.fullSlots.push(new Slot(provider, "gpt-4o", failureThreshold, probeIntervalMs));
    }

    // Detection slots: Ollama (local), fallback to OpenAI
    const detectionModel = this.config.tiers.detection?.model ?? "llama3.1:8b";
    for (const provider of ollamaProviders) {
      this.detectionSlots.push(new Slot(provider, detectionModel, failureThreshold, probeIntervalMs));
    }
    if (ollamaProviders.length === 0) {
      for (const provider of openaiProviders) {
        this.detectionSlots.push(new Slot(provider, "gpt-4o-mini", failureThreshold, probeIntervalMs));
      }
    }

    logger.info(
      {
        triageSlots: this.triageSlots.length,
        fullSlots: this.fullSlots.length,
        detectionSlots: this.detectionSlots.length,
        providers: providers.map(p => p.name),
      },
      "Provider pool initialized"
    );
  }

  private buildProviders(): LLMProvider[] {
    const providers: LLMProvider[] = [];

    for (const cfg of this.config.providers) {
      switch (cfg.type) {
        case "openai-compatible":
          providers.push(
            new OpenAICompatibleProvider(cfg.name, cfg.baseUrl, cfg.apiKey, cfg.models)
          );
          break;
        case "ollama":
          providers.push(new OllamaProvider(cfg.name, cfg.baseUrl));
          break;
      }
    }

    return providers;
  }

  async complete(
    tier: "triage" | "full",
    messages: Message[],
    options: Omit<CompletionOptions, "model">
  ): Promise<LLMResult> {
    const slots = tier === "triage" ? this.triageSlots : this.fullSlots;
    const indexRef = tier === "triage" ? "triageIndex" : "fullIndex";

    if (slots.length === 0) {
      throw new Error(`No providers configured for tier: ${tier}`);
    }

    let lastError: Error | undefined;

    for (let attempt = 0; attempt < slots.length; attempt++) {
      const idx = this[indexRef] % slots.length;
      this[indexRef] = (this[indexRef] + 1) % slots.length;

      const slot = slots[idx];
      if (!slot.isAvailable()) {
        continue;
      }

      try {
        const result = await slot.provider.complete(messages, {
          ...options,
          model: slot.model,
        });
        slot.recordSuccess();
        return result;
      } catch (err) {
        slot.recordFailure();
        lastError = err instanceof Error ? err : new Error(String(err));
        logger.warn(
          { provider: slot.provider.name, model: slot.model, err: lastError.message },
          "Provider call failed, trying next slot"
        );
      }
    }

    throw lastError ?? new Error(`All providers exhausted for tier: ${tier}`);
  }

  getStatus(): Array<{ provider: string; model: string; state: string; failures: number }> {
    const allSlots = [...this.triageSlots, ...this.fullSlots];
    return allSlots.map((s) => s.toStatus());
  }

  async listModels(): Promise<string[]> {
    const providers = this.buildProviders();
    const modelSets = await Promise.all(providers.map((p) => p.listModels()));
    const unique = new Set(modelSets.flat());
    return [...unique].sort();
  }
}
