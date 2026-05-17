# Product Flows & Monetization

This document diagrams the LLM enrichment paths available to users and the server, the monetization conversion funnel, the community gamification system, and the GDPR deletion cascade that enforces data subject rights.

---

## LLM Enrichment Paths

Three LLM paths serve different privacy and cost profiles. The server-side path uses Anthropic in development and self-hosted Ollama in production; both BYO extension paths keep raw content off Dissipate infrastructure. All paths produce the same structured JSON output schema. A Redis content-hash dedup cache prevents duplicate API calls when multiple collectors observe the same post.

```mermaid
flowchart TD
    OBS([Observation to enrich])

    subgraph P1["Path 1 — Server-Side"]
        S1A[Python LLM Worker]
        S1B{Environment}
        S1C[Anthropic API\nClaude Haiku / Sonnet]
        S1D[Self-hosted Ollama\nMistral-7B / Llama-3.2]
        S1CACHE[("Redis\ncontent-hash\ndedup cache")]
    end

    subgraph P2["Path 2 — Extension BYO Cloud Key"]
        E2A[Browser Extension]
        E2B[User's API Key]
        E2C[Provider\nOpenAI / Anthropic / Groq]
    end

    subgraph P3["Path 3 — Extension BYO Ollama"]
        E3A[Browser Extension]
        E3B[localhost:11434\nUser's Ollama instance]
    end

    subgraph OUT["Structured JSON Output"]
        O1["narrative_category\nemotional_valence\ntone_labels\nauthenticity_signals\nkey_claims · language\ncc_who · cc_what\ncc_about_whom · cc_citing\ncc_sentiment"]
    end

    STORE_SERVER["Stored as:\ncognitive tuple +\nLLM enrichment fields"]
    STORE_EXT_CLOUD["Derived labels only\nsynced to server\n(no raw content)"]
    STORE_LOCAL["Stays on device\nTier 1 only"]

    OBS --> S1A
    S1A --> S1CACHE
    S1CACHE -->|cache miss| S1B
    S1B -->|dev| S1C
    S1B -->|production| S1D
    S1C & S1D --> OUT
    OUT --> STORE_SERVER

    OBS --> E2A --> E2B --> E2C --> OUT
    OUT --> STORE_EXT_CLOUD

    OBS --> E3A --> E3B --> OUT
    OUT --> STORE_LOCAL
```

---

## Monetization Conversion Funnel

Users enter at zero friction (Tier 1, no account) and encounter natural upgrade prompts when they hit feature walls. Enterprise revenue dominates; the free and Pro tiers primarily serve user acquisition and data flywheel growth. Free-to-paid conversion targets 2–5% of the registered user base, with revenue concentrating at Enterprise contracts.

```mermaid
flowchart TD
    T1["Install extension\nTier 1 — No account required\nLocal bot scores · Feed health"]
    WALL1{{"Hit limit:\nNo global intelligence"}}
    T2["Create account\nFree API key issued\nTier 2 — Basic global features\n1,000 API calls/day · 1 req/sec"]
    WALL2{{"Hit rate limit or\nwant advanced features"}}
    PRO["Upgrade to Pro\n$49/month\nAdvanced analytics\n50,000 calls/day · 10 req/sec\nWebSocket real-time channel"]
    WALL3{{"Researcher or analyst\nneeds scale"}}
    ANALYST["Upgrade to Analyst\n$199/month\nGlobal dashboard\nCampaign explorer\nGraph / timeline APIs · Export\n500,000 calls/day · 50 req/sec"]
    WALL4{{"Organization needs\nSLA + integrations"}}
    ENT["Enterprise contract\nCustom pricing\nUnlimited API · Dedicated infra\nSLA · STIX/TAXII feeds\nOn-premise option · Analyst support"]

    CONV["Conversion targets:\n2–5% free-to-paid\nRevenue concentrates\nat Enterprise"]

    T1 --> WALL1 --> T2 --> WALL2 --> PRO --> WALL3 --> ANALYST --> WALL4 --> ENT
    ENT --> CONV
```

---

## Community Gamification System

Contributors earn trust scores through validated submissions. Trust scores are continuous, drive data weighting in the analysis pipeline, and decay over time to reward active participation. Ranks are discrete bands derived from the trust score and unlock progressively higher-impact capabilities. Seasonal CTF-style challenges provide trust score bonuses to encourage participation during slow periods.

```mermaid
flowchart TD
    SUB([Contribution submitted])
    VAL{Validated?}
    UPDATE[Trust score updated\n(acceptance_rate improves)]
    REJECT[Acceptance rate decreases\nno other score change]

    subgraph RANKS["Rank Bands (from trust score)"]
        R1["Watcher\n0.0 – 0.2\nBasic flagging"]
        R2["Scout\n0.2 – 0.4\nEnhanced flagging"]
        R3["Hunter\n0.4 – 0.6\nVerification access"]
        R4["Sentinel\n0.6 – 0.8\nMentoring capabilities"]
        R5["Guardian\n0.8 – 1.0\nCampaign review"]
    end

    DECAY["Continuous time-based decay\nRuns on scheduled job\ntrust_score − (decay_factor\n× days_since_last_contribution)"]

    SEASONAL["Seasonal CoSINT-style CTF\nchallenges → bonus\ntrust score"]

    WEIGHT["Trust score feeds\ndata weighting in\nanalysis pipeline\n(independent of rank)"]

    SUB --> VAL
    VAL -->|accepted| UPDATE
    VAL -->|rejected| REJECT
    UPDATE --> R1 & R2 & R3 & R4 & R5
    DECAY -->|"scheduled nightly"| UPDATE
    SEASONAL --> UPDATE
    UPDATE --> WEIGHT
```

---

## GDPR Deletion Flow

A deletion request — whether from a Data Subject Access Request or an automated retention policy trigger — initiates a two-phase cascade. The regulatory hold check may pause the process for legally mandated retention periods. Campaign objects that referenced deleted data are superseded with a documented record; aggregate statistics are preserved while individual references are removed. The audit trail event is never deleted.

```mermaid
flowchart TD
    REQ([Deletion request received\nDSAR or retention policy trigger])

    SOFT["Soft delete\nSET deleted_at on:\nobservations · accounts · edges\nembeddings · media_fingerprints\ncollectors"]

    HOLD{Regulatory hold?}
    PAUSE["Pause at soft-delete\nretain for legal\nobligation period"]

    subgraph HARD["Hard Delete Cascade"]
        H1["DELETE embeddings\npgvector index auto-updated"]
        H2["DELETE media_fingerprints"]
        H3["DELETE edges"]
        H4["DELETE observations\nTimescaleDB chunk row deletion"]
        H5["NULL raw_payload in events\nretain event metadata"]
        H6["DELETE accounts\nif no remaining observations"]
        H7["DEL Redis cache keys"]
        H8["Purge RabbitMQ DLQ messages\nreferencing deleted entities"]
    end

    SUPER["Campaign supersession\nAggregate stats retained\nIndividual references removed\nSupersession record created"]

    AUDIT[("Audit trail\nDeletion event logged\nwith timestamp · scope · reason\nNever deleted")]

    REQ --> SOFT --> HOLD
    HOLD -->|yes — investigation or legal hold| PAUSE
    PAUSE -->|hold period expires| H1
    HOLD -->|no hold| H1

    H1 --> H2 --> H3 --> H4 --> H5 --> H6 --> H7 --> H8

    H8 --> SUPER --> AUDIT
```
