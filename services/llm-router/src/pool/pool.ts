import type { LLMProvider, Message, CompletionOptions, LLMResult } from "../providers/types.js";
import { Slot } from "./slot.js";
import { logger } from "../index.js";
import type { AppConfig } from "../config.js";
import { OpenAICompatibleProvider } from "../providers/openai-compatible.js";
import { OllamaProvider } from "../providers/ollama.js";

export class ProviderPool {
  private triageSlots: Slot[] = [];
  private fullSlots: Slot[] = [];
  private detectionSlots: Slot[] = [];
  private triageIndex = 0;
  private fullIndex = 0;
  private detectionIndex = 0;

  constructor(private readonly config: AppConfig) {
    this.initializeSlots();
  }

  private initializeSlots(): void {
    const providers = this.buildProviders();
    const { failureThreshold, probeIntervalMs } = this.config.circuitBreaker;

    // Build triage slots
    const triageModel = this.config.tiers.triage.model;
    for (const provider of providers) {
      this.triageSlots.push(new Slot(provider, triageModel, failureThreshold, probeIntervalMs));
    }

    // Build full slots (primary model)
    const fullModel = this.config.tiers.full.model;
    for (const provider of providers) {
      this.fullSlots.push(new Slot(provider, fullModel, failureThreshold, probeIntervalMs));
    }

    // Add fallback model slots for full tier
    const fallbackModel = this.config.tiers.full.fallbackModel;
    if (fallbackModel) {
      for (const provider of providers) {
        this.fullSlots.push(new Slot(provider, fallbackModel, failureThreshold, probeIntervalMs));
      }
    }

    // Build detection slots (prefer Ollama for local inference)
    const detectionModel = this.config.tiers.detection.model;
    const ollamaProviders = providers.filter(p => p.name.includes("ollama"));
    const detectionProviderList = ollamaProviders.length > 0 ? ollamaProviders : providers;
    for (const provider of detectionProviderList) {
      this.detectionSlots.push(new Slot(provider, detectionModel, failureThreshold, probeIntervalMs));
    }

    logger.info(
      { triageSlots: this.triageSlots.length, fullSlots: this.fullSlots.length, detectionSlots: this.detectionSlots.length },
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
    tier: "triage" | "full" | "detection",
    messages: Message[],
    options: Omit<CompletionOptions, "model">
  ): Promise<LLMResult> {
    const slots = tier === "triage" ? this.triageSlots : tier === "detection" ? this.detectionSlots : this.fullSlots;
    const indexRef = tier === "triage" ? "triageIndex" : tier === "detection" ? "detectionIndex" : "fullIndex";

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
