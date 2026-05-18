---
name: Never switch LLM provider without asking
description: Never change the LLM provider configuration (API keys, base URLs, models) without explicit user approval — it breaks the entire enrichment pipeline
type: feedback
---

Never change LLM provider settings (.env OPENAI_API_KEY, OPENAI_BASE_URL, OPENAI_MODEL) without asking. The user uses OpenRouter as their primary LLM provider and pays for it. Switching to Groq or other providers breaks the pipeline.

**Why:** The user was furious when I switched from OpenRouter to Groq to "fix" rate limits — it broke the entire cognitive enrichment pipeline. The .env file controls critical infrastructure.

**How to apply:** If the LLM is returning errors (404, 429, invalid JSON), fix the model name or rate limits — don't change the provider. Always ask before modifying .env API keys or base URLs. OpenRouter is the standard. Remove all Groq fallback references from docker-compose defaults.
