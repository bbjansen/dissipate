"""Tier 2 deep analysis prompt — campaign-level intelligence."""
from __future__ import annotations


DEEP_ANALYSIS_SCHEMA: dict = {
    "type": "object",
    "required": [
        "narrative_summary", "threat_actor_profile", "tactics_techniques",
        "target_analysis", "recommended_actions", "confidence_level",
    ],
    "properties": {
        "narrative_summary": {
            "type": "string",
            "description": "2-3 paragraph summary of the coordinated narrative, its evolution, and spread pattern",
        },
        "threat_actor_profile": {
            "type": "object",
            "properties": {
                "actor_type": {
                    "type": "string",
                    "enum": [
                        "state_sponsored", "organized_crime", "darknet_criminal",
                        "hacktivist", "troll_farm", "commercial_spam",
                        "activist_network", "influencer_ring", "unknown",
                    ],
                },
                "sophistication": {
                    "type": "string",
                    "enum": ["low", "medium", "high", "advanced"],
                },
                "likely_origin": {"type": "string"},
                "estimated_size": {"type": "string"},
                "operational_pattern": {"type": "string"},
            },
        },
        "tactics_techniques": {
            "type": "array",
            "items": {"type": "string"},
            "description": "DISARM framework TTPs: e.g. 'T0023 Distort Facts', 'T0046 Use Search Engine Optimization'",
        },
        "target_analysis": {
            "type": "object",
            "properties": {
                "primary_targets": {"type": "array", "items": {"type": "string"}},
                "target_demographics": {"type": "array", "items": {"type": "string"}},
                "target_geography": {"type": "string"},
                "target_sentiment": {"type": "string"},
                "likely_objective": {"type": "string"},
            },
        },
        "recommended_actions": {
            "type": "array",
            "items": {"type": "string"},
            "description": "Prioritized investigation/mitigation actions",
        },
        "confidence_level": {
            "type": "string",
            "enum": ["low", "medium", "high", "very_high"],
        },
    },
}


def build_deep_analysis_prompt(context: dict) -> str:
    """Build the Tier 2 deep analysis prompt from aggregated campaign data."""
    obs_summary = context.get("observations_summary", "No observations available")
    edge_summary = context.get("edge_summary", "No edges available")
    enrichment_summary = context.get("enrichment_summary", "No enrichments available")
    account_summary = context.get("account_summary", "No account data available")
    trigger_info = context.get("trigger_info", "Unknown trigger")

    return f"""\
You are a threat intelligence analyst specializing in coordinated inauthentic behavior (CIB) detection on social media. Analyze the following aggregated data from a suspected coordination campaign.

TRIGGER: {trigger_info}

OBSERVATIONS ({context.get('observation_count', 0)} total):
{obs_summary}

NETWORK EDGES ({context.get('edge_count', 0)} connections):
{edge_summary}

TIER 1 ENRICHMENT SIGNALS:
{enrichment_summary}

MEMBER ACCOUNTS ({context.get('account_count', 0)} accounts):
{account_summary}

Based on this aggregated evidence, provide a comprehensive threat intelligence assessment as a JSON object with these fields:

- "narrative_summary": 2-3 paragraph analysis of the coordinated narrative, its evolution, messaging strategy, and spread pattern
- "threat_actor_profile": object with actor_type (state_sponsored|organized_crime|darknet_criminal|hacktivist|troll_farm|commercial_spam|activist_network|influencer_ring|unknown), sophistication (low|medium|high|advanced), likely_origin, estimated_size, operational_pattern
- "tactics_techniques": array of DISARM framework TTPs identified (e.g. "T0023 Distort Facts", "T0046 SEO Manipulation", "T0049 Flooding")
- "target_analysis": object with primary_targets, target_demographics, target_geography, target_sentiment, likely_objective
- "recommended_actions": prioritized array of investigation and mitigation steps
- "confidence_level": one of "low", "medium", "high", "very_high"

Respond ONLY with the JSON object."""
