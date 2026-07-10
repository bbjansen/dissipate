import type { LLMProvider, Message, CompletionOptions, LLMResult } from '../providers/types.js';
import { Slot } from './slot.js';
import { logger } from '../index.js';
import type { AppConfig } from '../config.js';
import { OpenAICompatibleProvider } from '../providers/openai-compatible.js';
import { OllamaProvider } from '../providers/ollama.js';

/**
 * Thrown when every provider slot for a tier is unavailable or failing.
 * The completions route maps this to HTTP 503 so callers (cognitive
 * worker) can requeue and retry, rather than receiving a 200 with an
 * error string in the body and persisting it as real enrichment.
 */
export class ProvidersExhaustedError extends Error {
  constructor(
    readonly tier: string,
    readonly lastError: string
  ) {
    super(`All providers exhausted for tier "${tier}": ${lastError}`);
    this.name = 'ProvidersExhaustedError';
  }
}

/**
 * Number of local (Ollama) slots to add to the full/enrichment tier per local
 * provider. >1 gives the tier redundant local capacity so a transient local
 * error can't momentarily exhaust it while the remote proxy is rate-limited.
 */
const FULL_TIER_LOCAL_SLOTS = 3;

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

    // Separate cloud vs local providers by type
    const cloudProviders = providers.filter((p) => !p.name.includes('ollama'));
    const localProviders = providers.filter((p) => p.name.includes('ollama'));
    const claudeProviders = cloudProviders.filter((p) => p.name.includes('claude'));
    const openaiProviders = cloudProviders.filter((p) => p.name.includes('openai'));
    const ollamaModel = this.config.ollamaModel;

    // LOCAL-FIRST for every enrichment tier. The cloud proxy (Claude/Opus) is
    // unreliable for enrichment — Opus rejects assistant-prefill (used for
    // constrained JSON) and the proxy is chronically rate-limited — so local
    // Ollama is the PRIMARY path and cloud providers are appended only as a
    // last-resort fallback (tried after every local slot fails). Ollama slots
    // always use `ollamaModel` (the model actually pulled on the host); the
    // per-tier *_MODEL config applies only to the cloud fallback slots.

    // Triage → local first, then cloud fallback.
    const triageModel = this.config.tiers.triage.model;
    for (const provider of localProviders) {
      this.triageSlots.push(new Slot(provider, ollamaModel, failureThreshold, probeIntervalMs));
    }
    for (const provider of cloudProviders) {
      this.triageSlots.push(new Slot(provider, triageModel, failureThreshold, probeIntervalMs));
    }

    // Full → redundant local slots first (throughput + resilience), then cloud
    // fallback. Redundancy: a single local slot can be momentarily exhausted on
    // a transient error, so several keep the enrichment tier reliably served.
    const fullModel = this.config.tiers.full.model;
    for (const provider of localProviders) {
      for (let i = 0; i < FULL_TIER_LOCAL_SLOTS; i++) {
        this.fullSlots.push(new Slot(provider, ollamaModel, failureThreshold, probeIntervalMs));
      }
    }
    for (const provider of claudeProviders) {
      this.fullSlots.push(new Slot(provider, fullModel, failureThreshold, probeIntervalMs));
    }
    const fallbackModel = this.config.tiers.full.fallbackModel;
    if (fallbackModel) {
      for (const provider of cloudProviders) {
        this.fullSlots.push(new Slot(provider, fallbackModel, failureThreshold, probeIntervalMs));
      }
    }
    for (const provider of openaiProviders) {
      this.fullSlots.push(new Slot(provider, 'gpt-4o', failureThreshold, probeIntervalMs));
    }

    // Detection → local providers (Ollama), fall back to cloud if no local
    // available. Local slots use the pulled Ollama model.
    const detectionModel = this.config.tiers.detection.model;
    const detectionProviders = localProviders.length > 0 ? localProviders : cloudProviders;
    for (const provider of detectionProviders) {
      const model = provider.name.includes('ollama') ? ollamaModel : detectionModel;
      this.detectionSlots.push(new Slot(provider, model, failureThreshold, probeIntervalMs));
    }

    logger.info(
      {
        triageSlots: this.triageSlots.length,
        fullSlots: this.fullSlots.length,
        detectionSlots: this.detectionSlots.length,
        localProviders: localProviders.length,
      },
      'Provider pool initialized'
    );
  }

  private buildProviders(): LLMProvider[] {
    const providers: LLMProvider[] = [];

    for (const cfg of this.config.providers) {
      switch (cfg.type) {
        case 'openai-compatible':
          providers.push(
            new OpenAICompatibleProvider(cfg.name, cfg.baseUrl, cfg.apiKey, cfg.models)
          );
          break;
        case 'ollama':
          providers.push(new OllamaProvider(cfg.name, cfg.baseUrl));
          break;
      }
    }

    return providers;
  }

  async complete(
    tier: 'triage' | 'full' | 'detection',
    messages: Message[],
    options: Omit<CompletionOptions, 'model'>
  ): Promise<LLMResult> {
    const slots =
      tier === 'triage'
        ? this.triageSlots
        : tier === 'detection'
          ? this.detectionSlots
          : this.fullSlots;
    const indexRef =
      tier === 'triage' ? 'triageIndex' : tier === 'detection' ? 'detectionIndex' : 'fullIndex';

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
          'Provider call failed, trying next slot'
        );
      }
    }

    const errorMessage = lastError?.message ?? 'unknown error';
    logger.error(
      { tier, slotsAttempted: slots.length, lastError: errorMessage },
      'All provider slots exhausted'
    );

    // Fail loud. Returning a synthetic 200 with an error string in the
    // body made callers persist it as a real (defaulted) enrichment.
    throw new ProvidersExhaustedError(tier, errorMessage);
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
