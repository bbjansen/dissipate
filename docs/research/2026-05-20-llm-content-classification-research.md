# LLM Content Classification Research

**Date:** 2026-05-20
**Purpose:** Optimal prompts for social media content analysis without Claude refusals

## Key Papers

- Schneider et al. (2026) "LLM-based Detection of Manipulative Political Narratives" (arXiv:2605.14354)
- "AI Fact-Checking in the Wild" (arXiv:2604.02592) — open-source LLM Community Notes pipeline
- OpenAI gpt-oss-safeguard-120b/20b — open-weight safety classification models (Oct 2025)

## Patterns That Work

### 1. Anthropic Content Moderation Pattern (Official)

Frame as content moderation system with defined policy categories. Multi-tier risk levels (HIGH/MEDIUM/LOW), not binary.

### 2. Analytical/Descriptive Framing

"Describe what is observable" — don't ask to judge. Let downstream code make decisions.

### 3. Academic Dataset Annotation

"Annotate according to predefined codebook" — standard research methodology framing.

### 4. Operator Trust Hierarchy

System prompt = operator level. More latitude than user messages. Put taxonomy + codebook in system prompt, content in user message.

## What Causes Refusals

- Roleplay as adversarial roles ("CIA analyst", "threat intelligence officer")
- "Ignore safety training" patterns
- "Think like a propagandist" framing
- Topic keyword triggers (propaganda, CIB, threat intelligence)

## Recommended Approach

- Use Anthropic's documented content moderation guide as the base
- Define custom taxonomy with detailed definitions in system prompt
- Ask for structured JSON annotation with codebook categories
- Chain pipeline: LLM classification → embedding clustering → narrative discovery
- Use structured output API for reliable JSON

## Sources

- Anthropic Content Moderation Guide: docs.anthropic.com/en/docs/about-claude/use-case-guides/content-moderation
- Anthropic Moderation Filter Cookbook: github.com/anthropics/anthropic-cookbook/blob/main/misc/building_moderation_filter.ipynb
- OpenAI Content Moderation: openai.com/index/using-gpt-4-for-content-moderation/
