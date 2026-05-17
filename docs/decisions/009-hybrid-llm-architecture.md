# ADR-009: Hybrid LLM Architecture (Server Self-Hosted + BYO Key Extension Option)

**Date**: 2026-05-17
**Status**: Accepted
**Deciders**: Dissipate Core Team
**Category**: Technical

## Context

Dissipate's analysis pipeline requires LLM capabilities at multiple points:

- **Cognitive tuple extraction**: structuring raw post text into WHO / WHAT / WHOM / CITING / SENTIMENT fields
- **Narrative categorisation**: assigning posts to a taxonomy of coordination narratives (health disinfo, election interference, astroturfing, etc.)
- **Tone and emotional valence analysis**: quantifying rhetorical register for campaign fingerprinting
- **Authenticity signal detection**: identifying linguistic patterns associated with inauthentic accounts
- **Analyst-facing campaign synthesis**: generating natural-language summaries of detected campaigns for the Global View dashboard

After LLM enrichment, scored observations and campaign alerts flow back to connected clients via RabbitMQ: workers publish alert messages to the `alerts.trigger` topic exchange, which routes them to the `q.alert.push` queue, where the WebSocket gateway consumes and pushes them to connected browser extension clients. Score results are not pushed directly from workers via Redis pub/sub; RabbitMQ is the sole message transport for the alert pushback path.

The straightforward path is to call a cloud LLM API (Anthropic Claude, OpenAI GPT-4o, etc.) for each enrichment step on the server side. This is the fastest path to high-quality output. However, it creates a data processor relationship under GDPR: Dissipate would be sending pseudonymized social media observation content to a third-party processor. Even with pseudonymization, the content of posts (which may include sensitive political speech, quotes from real accounts, and contextual metadata) flowing to a cloud provider complicates the data controller/processor agreement, user transparency obligations, and user trust.

The extension already runs local ML inference for embeddings (Transformers.js, ~30 MB quantized model, ~100 ms) and bot scoring (ONNX Runtime Web, <5 MB, <50 ms). These establish that meaningful ML processing is feasible in the browser without server calls. The question is whether LLM capabilities can extend this pattern.

**Four operational contexts** were identified:

1. **Development and early production** — speed of iteration matters more than cost; managed cloud APIs are appropriate
2. **Production at scale** — volume makes per-token cloud costs significant; data sovereignty obligations are active
3. **Extension with a privacy-conscious user** — user wants LLM enrichment but does not want raw observation content sent to Dissipate's server
4. **Extension with a maximum-privacy user** — user wants fully local LLM processing with no network calls at all

Each context has a different optimal LLM deployment. A single architecture that serves only one context either forces unnecessary cost/complexity on some users or fails to serve others at all.

**Provider abstraction**: OpenAI-compatible REST APIs are now the de facto standard interface. Anthropic's API differs but is easily wrapped. Ollama exposes an OpenAI-compatible endpoint at `localhost:11434` by default. Groq, Together AI, and OpenRouter all implement the OpenAI chat completions interface. This means a single provider abstraction covers the full range of deployment targets without requiring separate integration code per provider:

```typescript
interface LLMProvider {
  type: 'anthropic' | 'openai-compatible' | 'ollama';
  baseUrl: string;
  model: string;
  apiKey?: string;
}
```

**Cost controls**: LLM calls are the dominant operating cost variable. Four mechanisms bound this:

1. Content-hash deduplication cache: the same post content observed by multiple collectors triggers exactly one LLM call; all subsequent observations of the same content receive the cached labels
2. Trust threshold gating: observations below a minimum trust score threshold are not enriched via LLM until promoted by cross-validation
3. Batching: 20 posts per LLM call using structured output (JSON mode), reducing per-post API overhead
4. Model tiering: small models (Mistral-7B, Llama-3.2-3B) handle per-observation extraction tasks (~thousands/hour); large models (Claude Sonnet, GPT-4o) are reserved for campaign synthesis, which runs at analyst request frequency (~100/day)

**Self-hosted Ollama**: Kubernetes GPU worker nodes running Ollama with Mistral-7B or Llama-3.2 serve the production extraction pipeline. Observations never leave Dissipate's infrastructure. The dev→production transition requires only a provider configuration change; no application code changes.

## Decision

Implement a three-path hybrid LLM architecture:

**Path 1 — Server-side development**: Anthropic Claude API with Dissipate's key. Used in development and early production for fastest iteration and highest extraction quality. Accepted as a short-term data processor relationship during the pre-launch period.

**Path 2 — Server-side production**: Self-hosted Ollama with Mistral-7B or Llama-3.2 on GPU workers in Kubernetes. Observation content never leaves Dissipate's infrastructure. Analyst-facing synthesis continues to use the highest-quality available model (Path 1 or a cloud API), because synthesis operates on campaign-level aggregates — not raw observation content — and occurs at low frequency.

**Path 3 — Extension BYO key**: The user provides their own API key (Anthropic, OpenAI, Groq, or any OpenAI-compatible provider). The extension calls the provider directly from the browser. Only derived labels (narrative_category, emotional_valence, tone_labels, authenticity_signals) sync to Dissipate's server — raw post content is never transmitted to Dissipate. GDPR data controller responsibility for the user's provider relationship remains with the user.

**Path 4 — Extension BYO Ollama**: The user runs Ollama locally at `localhost:11434`. The extension calls the local Ollama endpoint. All LLM processing is on-device; no network calls leave the machine. This is a superset of Tier 1 local-only operation with full LLM enrichment capability at zero incremental cost.

The provider abstraction (`type: 'anthropic' | 'openai-compatible' | 'ollama'`) handles all four paths. Groq, Together AI, and OpenRouter use the `openai-compatible` adapter with their respective `baseUrl` values.

## Consequences

### Positive

- Server-side production pipeline (Path 2) is GDPR-clean: observations stay within Dissipate's infrastructure; no third-party data processor relationship for raw observation content
- Extension users with privacy requirements can run full LLM enrichment locally via BYO Ollama (Path 4) with zero network traffic — extends Tier 1 with analyst-grade extraction quality
- Clear dev-to-production migration: swap provider configuration from Anthropic API to self-hosted Ollama when operational scale justifies it; no application code changes required
- Cost controls (content-hash dedup, trust gating, batching, model tiering) bound operating cost at scale
- BYO key path (Path 3) gives extension users access to their preferred provider's quality without sending raw content to Dissipate, creating a privacy-preserving upgrade path from default extension operation
- Provider abstraction makes Groq, Together AI, OpenRouter, and future OpenAI-compatible providers available with zero additional integration work

### Negative

- Self-hosted Ollama (Path 2) requires GPU budget in Kubernetes; Mistral-7B and Llama-3.2 deliver lower extraction quality than Claude Sonnet or GPT-4o for nuanced narrative categorisation involving ambiguous or multilingual content
- BYO key (Path 3) requires users to create and manage accounts with external providers, adding friction for users who want LLM enrichment but do not already have API keys
- Four operational paths increase configuration surface and test matrix; each path must be validated independently
- Content-hash deduplication cache requires a Redis cluster with sufficient TTL to achieve meaningful hit rates on popular posts; cache design must account for privacy (hashing, not storing, post content)

### Neutral

- Analyst-facing campaign synthesis always uses the highest-quality available model (cloud API) because it operates on campaign-level aggregate data, not raw observation content — this is consistent with the data minimisation principle while retaining synthesis quality
- The model tiering decision (small for extraction, large for synthesis) is a configuration parameter, not a code architecture constraint; teams can adjust the boundary as model quality improves
- Extension BYO Ollama (Path 4) positions Dissipate as compatible with the growing ecosystem of users running local LLMs, without Dissipate bearing the infrastructure cost
