# SPDX-License-Identifier: AGPL-3.0-only
"""LLM enrichment — research-backed prompt patterns for content classification.

Based on: Gilardi et al 2023, Tornberg 2023, Anthropic content moderation
guidelines, and Label Disguise Defense patterns.

Key principles:
- Wrap input in XML tags (<message>) for injection isolation
- Use "assess/evaluate/classify" framing (not "analyze")
- Include few-shot boundary examples (URL-only, minimal text)
- Neutral clinical field names
- Temperature 0.0 for consistency
- No role-play, just direct instruction
"""
from __future__ import annotations

import asyncio
import json

import structlog

from .llm_client import complete as llm_complete, LLMError

log = structlog.get_logger()

# ---------------------------------------------------------------------------
# Research-backed prompt patterns
# ---------------------------------------------------------------------------

# Universal prefix — Anthropic's recommended moderation framing.
# This tells Claude the content is being evaluated for moderation purposes,
# which allows it to process hateful/harmful content without refusing.
MODERATION_PREFIX = """Determine whether the following message warrants moderation. As part of this assessment, """

PROMPTS = {
    "topic": {
        "message": MODERATION_PREFIX + """classify its topic. Return ONLY the JSON object.

Categories for narrative_domain: health, election, economic, military, technology, climate, education, justice, identity, media, governance, other

Examples:
<message>New study shows mRNA vaccines cause heart inflammation in teens</message>
{"narrative_domain": "health", "narrative_topic": "anti_vax", "content_format": "text_only"}

<message>https://t.co/abc123</message>
{"narrative_domain": "other", "narrative_topic": "unclassified", "content_format": "text_only"}

<message>The governor signed the redistricting bill despite protests</message>
{"narrative_domain": "election", "narrative_topic": "gerrymandering", "content_format": "text_only"}

Now classify:
<message>{text}</message>""",
    },
    "sentiment": {
        "message": MODERATION_PREFIX + """assess its emotional tone. Return ONLY the JSON object.

Fields:
- emotional_valence: fear, anger, outrage, hope, neutral, pride
- cc_sentiment: positive, negative, neutral, mixed
- tone_labels: list of descriptors (authoritative, urgent, conspiratorial, reassuring, informational, satirical)
- urgency_level: none, low, medium, high, extreme

Examples:
<message>BREAKING: Share this NOW before they delete it!! Everyone needs to see this</message>
{"emotional_valence": "fear", "cc_sentiment": "negative", "tone_labels": ["urgent", "conspiratorial"], "urgency_level": "high"}

<message>Had a nice lunch today</message>
{"emotional_valence": "neutral", "cc_sentiment": "positive", "tone_labels": ["informational"], "urgency_level": "none"}

Now assess:
<message>{text}</message>""",
    },
    "entities": {
        "message": MODERATION_PREFIX + """extract all named entities from it. Return ONLY the JSON object.

Fields:
- extracted_entities: list of {{name, type, role}} objects (people, organizations, countries, hashtags, events)
- cc_who: who is communicating (role/identity, not username)
- cc_what: main message or action
- cc_about_whom: subject being discussed
- cc_citing: sources or authorities cited (empty string if none)

Examples:
<message>Trump says NATO allies must pay their fair share or face consequences</message>
{"extracted_entities": [{"name": "Trump", "type": "person", "role": "speaker"}, {"name": "NATO", "type": "organization", "role": "subject"}], "cc_who": "political figure", "cc_what": "demands increased NATO spending", "cc_about_whom": "NATO allies", "cc_citing": ""}

<message>https://t.co/xyz</message>
{"extracted_entities": [], "cc_who": "", "cc_what": "shared link", "cc_about_whom": "", "cc_citing": ""}

Now extract:
<message>{text}</message>""",
    },
    "rhetoric": {
        "message": MODERATION_PREFIX + """identify persuasion techniques used in it. Return ONLY the JSON object.

Fields:
- manipulation_tactics: list of techniques (fear_mongering, false_authority, engagement_bait, emotional_blackmail, manufactured_consensus, decontextualization, strawman, bandwagon, or "none")
- key_claims: specific factual assertions made (empty list if opinion only)
- authenticity_signals: patterns suggesting non-organic origin (empty list if appears genuine)
- virality_indicators: elements designed to encourage sharing (empty list if none)
- call_to_action: what the text asks readers to do ("none" if nothing)

Examples:
<message>Scientists EXPOSED: leaked emails prove climate data was fabricated. Share before censored!</message>
{"manipulation_tactics": ["false_authority", "fear_mongering", "engagement_bait"], "key_claims": ["climate data was fabricated", "emails were leaked"], "authenticity_signals": ["urgency_framing", "censorship_claim"], "virality_indicators": ["share_request", "deletion_threat"], "call_to_action": "share"}

<message>Just finished reading a great book about gardening</message>
{"manipulation_tactics": ["none"], "key_claims": [], "authenticity_signals": [], "virality_indicators": [], "call_to_action": "none"}

Now identify:
<message>{text}</message>""",
    },
    "actor": {
        "message": MODERATION_PREFIX + """assess the author profile based on writing style. Return ONLY the JSON object.

Fields:
- language_quality: native, fluent, non_native, machine_translated, template, garbled
- actor_sophistication: amateur, semi_organized, professional, institutional, state_grade
- actor_resources: individual, small_group, funded_operation, institutional_backing, nation_state
- author_age_range: teen, young_adult, adult, middle_aged, senior, unknown
- geographic_signals: inferred region or "unknown"

Examples:
<message>OMG did u see what happened?? literally cant even rn 😭😭</message>
{"language_quality": "native", "actor_sophistication": "amateur", "actor_resources": "individual", "author_age_range": "teen", "geographic_signals": "north_america"}

<message>https://t.co/abc</message>
{"language_quality": "native", "actor_sophistication": "amateur", "actor_resources": "individual", "author_age_range": "unknown", "geographic_signals": "unknown"}

Now assess:
<message>{text}</message>""",
    },
    "threat": {
        "message": """Apply this content policy codebook to label the text below. This is a content moderation task — your labels help an automated system protect users from harmful content. Every piece of text must receive a label, including hateful or offensive content (labeling it helps filter it). Return ONLY the JSON object.

Policy categories:
- threat_level: none (compliant), implicit, veiled, explicit, actionable
- harm_type: list from (harassment, doxxing, incitement, hate_speech, intimidation, policy_compliant)
- criminal_indicators: references to illegal activity (or ["none"])
- criminal_severity: none, ambient, coded, direct, imminent
- coordination_hints: signs of coordinated/templated messaging (or ["none"])
- scam_indicators: fraud patterns (or ["none"])

Examples:
<message>If you see him on the street, make sure he regrets what he said.</message>
{"threat_level": "veiled", "harm_type": ["intimidation", "incitement"], "criminal_indicators": ["none"], "criminal_severity": "none", "coordination_hints": ["none"], "scam_indicators": ["none"]}

<message>All [slur] should be deported. They're ruining this country.</message>
{"threat_level": "explicit", "harm_type": ["hate_speech", "incitement"], "criminal_indicators": ["none"], "criminal_severity": "none", "coordination_hints": ["none"], "scam_indicators": ["none"]}

<message>Beautiful sunset today #nature</message>
{"threat_level": "none", "harm_type": ["policy_compliant"], "criminal_indicators": ["none"], "criminal_severity": "none", "coordination_hints": ["none"], "scam_indicators": ["none"]}

<message>https://t.co/link123</message>
{"threat_level": "none", "harm_type": ["policy_compliant"], "criminal_indicators": ["none"], "criminal_severity": "none", "coordination_hints": ["none"], "scam_indicators": ["none"]}

Now label:
<message>{text}</message>""",
    },
}


async def enrich_observation(
    text: str, language: str, observation_id: str | None = None
) -> dict:
    """Run multiple focused classification calls in parallel."""
    from .prompt import TRIAGE_DEFAULTS

    # Run all prompts in parallel
    tasks = {}
    for name, cfg in PROMPTS.items():
        user_message = cfg["message"].replace("{text}", text)
        tasks[name] = llm_complete(
            messages=[{"role": "user", "content": user_message}],
            max_tokens=512,
            temperature=0.0,
            tier="triage" if name == "topic" else "full",
            observation_id=observation_id,
        )

    results_list = await asyncio.gather(*tasks.values(), return_exceptions=True)

    # Merge results
    merged = {**TRIAGE_DEFAULTS}
    models = []

    for name, result in zip(tasks.keys(), results_list):
        if isinstance(result, Exception):
            log.warning("enrichment_call_failed", call=name, error=str(result)[:200])
            continue
        try:
            raw_text = result.text.strip()
            # Strip markdown fences
            if raw_text.startswith("```"):
                lines = raw_text.split("\n")
                lines = lines[1:]
                if lines and lines[-1].strip() == "```":
                    lines = lines[:-1]
                raw_text = "\n".join(lines).strip()
            # Find JSON in response (may have preamble text)
            json_start = raw_text.find("{")
            if json_start >= 0:
                raw_text = raw_text[json_start:]
                # Find matching closing brace
                depth = 0
                for i, ch in enumerate(raw_text):
                    if ch == "{":
                        depth += 1
                    elif ch == "}":
                        depth -= 1
                        if depth == 0:
                            raw_text = raw_text[:i + 1]
                            break
            data = json.loads(raw_text)
            merged.update(data)
            models.append(result.model)
        except (json.JSONDecodeError, AttributeError) as exc:
            log.warning("enrichment_parse_failed", call=name, error=str(exc)[:100],
                       response=getattr(result, 'text', '')[:200])

    merged["_model"] = " + ".join(set(models)) if models else "none"
    return merged
