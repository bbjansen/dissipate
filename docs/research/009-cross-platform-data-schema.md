# 009 — Cross-Platform Data Schema & Storage Design

**Date**: 2026-05-17
**Status**: Active
**Tags**: `schema`, `data-model`, `storage`, `cross-platform`, `PostgreSQL`

---

## Context

Design of a unified cross-platform data schema for social media observations, covering existing standards, per-platform field availability, and the full PostgreSQL storage schema used by the Dissipate server pipeline.

## 1. Existing Standards

### W3C Activity Streams 2.0 / ActivityPub

JSON-LD vocabulary for social activities. Models Actor-Verb-Object triples (e.g., "Alice posted a Note") with rich typing. ActivityPub builds on it for federated social networking. Strengths: standardized object types, audience targeting, extensibility via JSON-LD contexts. Weakness: heavyweight JSON-LD serialization; designed for federation transport, not analytical storage.

### Schema.org SocialMediaPosting

Inherits Thing > CreativeWork > Article > SocialMediaPosting. Provides `sharedContent`, `author`, `datePublished`, `articleBody`. Sub-types: BlogPosting, DiscussionForumPosting. Useful for semantic web markup but too coarse for CIB metadata --- lacks engagement metrics, account provenance, and coordination signals entirely.

### OASIS STIX/TAXII 2.1

Structured Threat Information eXpression for cyber threat intelligence. Models threat actors, campaigns, indicators, relationships as typed graph objects. TAXII provides REST transport. Relevant concept: STIX Campaigns and Relationships map well to CIB campaigns and coordination edges. Weakness: designed for IOCs/malware, not social media behavioral signals.

### Coordination Network Toolkit CSV Schema

Five positional columns: `message_id`, `user_id`, `repost_id`, `message_text`, `timestamp` (unix epoch). Minimal by design --- feeds six coordination detection methods (co-retweet, co-tweet, co-similarity, co-link, co-reply, co-post). No account metadata, no engagement metrics, no media fingerprints.

### Key Finding

**Activity Streams 2.0 as conceptual base** for the Actor-Activity-Object model, augmented with STIX-style typed relationships for the coordination graph, and structured relational storage (not JSON-LD) for analytical performance. The Coordination Network Toolkit's minimal schema informs the `observations` table core fields. Schema.org is too coarse; STIX too focused on traditional CTI.

### Recommendation

Activity Streams 2.0 as conceptual base, augmented with STIX-style typed relationships, and structured relational storage for analytical performance.

---

## 2. Platform Field Availability Matrix

Fields marked: **Y** = available via public API or page scrape, **P** = partial (requires authentication or elevated access), **N** = not available, **D** = deprecated/removed.

| Field                         | X/Twitter                             | Reddit                                | Facebook                      | Instagram                     | TikTok                      | Bluesky                     | Telegram                      | YouTube                 | Mastodon                    |
| ----------------------------- | ------------------------------------- | ------------------------------------- | ----------------------------- | ----------------------------- | --------------------------- | --------------------------- | ----------------------------- | ----------------------- | --------------------------- |
| **Post ID**                   | Y                                     | Y                                     | Y                             | Y                             | Y                           | Y (uri+cid)                 | Y                             | Y (videoId)             | Y                           |
| **Author ID**                 | Y                                     | Y                                     | P                             | P                             | P                           | Y (DID)                     | Y                             | Y (channelId)           | Y                           |
| **Timestamp**                 | Y                                     | Y                                     | Y                             | Y                             | Y                           | Y                           | Y                             | Y                       | Y                           |
| **Post type**                 | Y (tweet/reply/retweet/quote)         | Y (post/comment/crosspost)            | P                             | Y (IMAGE/VIDEO/CAROUSEL/REEL) | Y (video/photo)             | Y (post/reply/repost/quote) | Y (message/forward/reply)     | Y (video/short/live)    | Y (status/reblog/reply)     |
| **Text content**              | Y                                     | Y (title+selftext)                    | P                             | P (caption)                   | Y (description)             | Y                           | Y                             | Y (title+description)   | Y                           |
| **Hashtags**                  | Y (entities)                          | N (subreddit tags)                    | P                             | P                             | Y                           | Y (facets)                  | Y (entities)                  | Y (tags)                | Y (tags)                    |
| **URLs**                      | Y (entities)                          | Y                                     | P                             | P (limited)                   | Y (share_url)               | Y (facets)                  | Y (entities)                  | Y                       | Y (card)                    |
| **Media**                     | Y (media_keys)                        | Y                                     | P                             | Y (media_url)                 | Y (cover+video)             | Y (embed images)            | Y                             | Y (thumbnails)          | Y (attachments)             |
| **Engagement counts**         | Y (like/retweet/reply/quote/bookmark) | Y (ups/downs/score/comments)          | P (reactions/comments/shares) | P (like/comment)              | Y (view/like/share/comment) | Y (like/repost/reply/quote) | Y (views/forwards)            | Y (view/like/comment)   | Y (favourite/reblog/reply)  |
| **Reply/repost target**       | Y (in_reply_to, referenced_tweets)    | Y (parent_id, crosspost_parent)       | P                             | P                             | N                           | Y (reply ref, repost uri)   | Y (reply_to_msg_id, fwd_from) | N                       | Y (in_reply_to_id, reblog)  |
| **Account creation date**     | Y (created_at)                        | Y (created_utc)                       | N                             | N                             | N                           | P (via DID doc)             | N                             | Y (publishedAt)         | Y (created_at)              |
| **Follower/following counts** | Y                                     | N (karma only)                        | P                             | P                             | Y                           | Y                           | P (member count for channels) | Y (subscriberCount)     | Y                           |
| **Verified status**           | Y (verified_type)                     | N                                     | P (page verification)         | P                             | Y (verified badge)          | N (decentralized)           | P (premium/scam badge)        | Y (channel verified)    | N (no central verification) |
| **Bio/description**           | Y                                     | Y (public_description for subreddits) | P                             | P                             | Y (signature)               | Y                           | Y (channel/group about)       | Y (channel description) | Y (note)                    |

### Key Observations

- **Universally available**: post ID, timestamp, text content (in some form), engagement counts.
- **Most restricted**: Facebook and Instagram (Meta) provide almost nothing without app review and elevated permissions. Post-CrowdTangle, Meta data access is extremely limited for researchers.
- **Best coverage**: X/Twitter (via paid API tiers), Bluesky (fully open AT Protocol), Mastodon (ActivityPub, fully open), Reddit (via authenticated API).
- **Account age** is critical for CIB detection (new accounts in coordinated bursts) but unavailable on Facebook, Instagram, TikTok, and Telegram.
- **Schema implication**: the unified schema must treat all fields beyond post ID, author ID, timestamp, and text as nullable. Platform-specific extensions go in JSONB.

---

## 3. Unified Observation Schema

### 3.1 Design Principles

1. **Immutable event log** (`events`) captures every ingestion event; never updated, only appended.
2. **Deduplicated observations** (`observations`) store the canonical representation of each social media item.
3. **Pseudonymized identifiers** throughout --- raw platform IDs are HMAC-hashed before storage (see 003).
4. **Cognitive compression** fields (who/whom/citing/sentiment) on observations feed the graph directly.
5. **JSONB escape hatch** for platform-specific fields not in the universal schema.
6. **Soft deletes with hard-delete capability** for GDPR Article 17 compliance.
7. **pgvector columns** for DP-noised text embeddings; separate `embeddings` table for high-dimensional vectors.
8. **TimescaleDB hypertables** for time-partitioned event and observation data.

### 3.2 Extension Setup

```sql
-- Required PostgreSQL extensions
CREATE EXTENSION IF NOT EXISTS timescaledb;
CREATE EXTENSION IF NOT EXISTS vector;        -- pgvector
CREATE EXTENSION IF NOT EXISTS pg_trgm;       -- trigram similarity for lexical search
CREATE EXTENSION IF NOT EXISTS btree_gin;     -- GIN indexes on scalar types
CREATE EXTENSION IF NOT EXISTS pgcrypto;      -- gen_random_uuid()
```

### 3.3 Enum Types

```sql
-- Platform identifiers
CREATE TYPE platform_type AS ENUM (
    'x_twitter',
    'reddit',
    'facebook',
    'instagram',
    'tiktok',
    'bluesky',
    'telegram',
    'youtube',
    'mastodon',
    'other'
);

-- Observation types (normalized across platforms)
CREATE TYPE observation_type AS ENUM (
    'post',           -- original post / tweet / status
    'reply',          -- reply to another post
    'repost',         -- retweet / reblog / share (no added content)
    'quote',          -- quote tweet / quote post (with added content)
    'comment',        -- comment (Reddit, YouTube, Facebook)
    'media',          -- standalone media post (TikTok, Instagram Reel)
    'thread',         -- thread / tweetstorm
    'poll',           -- poll post
    'live',           -- live stream / broadcast
    'story',          -- ephemeral story
    'other'
);

-- Edge types for the coordination graph
CREATE TYPE edge_type AS ENUM (
    'replies_to',
    'reposts',
    'quotes',
    'mentions',
    'co_posts_text',       -- co-tweet: identical/near-identical text
    'co_posts_url',        -- co-link: same URL within time window
    'co_posts_hashtag',    -- same hashtag set within time window
    'co_posts_media',      -- same media fingerprint within time window
    'co_replies_target',   -- co-reply: replying to same target
    'co_timing',           -- temporal co-action within window
    'follows',
    'identity_match',      -- cross-platform identity resolution
    'amplifies',           -- generic amplification relationship
    'semantic_similarity', -- embedding cosine similarity above threshold
    'image_similarity'     -- perceptual hash or CLIP similarity
);

-- Sentiment labels
CREATE TYPE sentiment_label AS ENUM (
    'positive',
    'negative',
    'neutral',
    'mixed',
    'unknown'
);

-- Campaign status
CREATE TYPE campaign_status AS ENUM (
    'detected',       -- initial automated detection
    'under_review',   -- analyst is reviewing
    'confirmed',      -- analyst confirmed as CIB
    'disputed',       -- contested by another analyst
    'superseded',     -- merged into or replaced by another campaign
    'retracted',      -- false positive, withdrawn
    'archived'        -- no longer active, retained for reference
);

-- Collector trust tiers
CREATE TYPE trust_tier AS ENUM (
    'unverified',     -- new contributor, no track record
    'provisional',    -- some submissions, not yet validated
    'trusted',        -- consistent quality, validated submissions
    'verified',       -- identity-verified contributor (researcher, journalist)
    'institutional'   -- organizational contributor (NGO, academic lab)
);

-- Stego triage flag
CREATE TYPE stego_triage AS ENUM (
    'not_checked',
    'clean',
    'suspicious',
    'confirmed_payload',
    'false_positive'
);
```

### 3.4 Table: `events`

Immutable append-only event log. Every data ingestion, regardless of deduplication outcome, is recorded here. Partitioned by `received_at` as a TimescaleDB hypertable.

```sql
CREATE TABLE events (
    event_id          UUID DEFAULT gen_random_uuid() NOT NULL,
    received_at       TIMESTAMPTZ NOT NULL DEFAULT now(),

    -- Source identification
    collector_id      UUID NOT NULL,
    platform          platform_type NOT NULL,
    platform_post_id  TEXT NOT NULL,           -- HMAC-pseudonymized platform post ID

    -- Event metadata
    event_type        TEXT NOT NULL,           -- 'observation_submitted', 'account_snapshot', 'media_attached', etc.
    payload_hash      BYTEA NOT NULL,          -- SHA-256 of the raw payload (dedup key)
    payload_size      INTEGER NOT NULL,        -- bytes

    -- Processing outcome
    deduplicated      BOOLEAN NOT NULL DEFAULT false,  -- true if observation already existed
    observation_id    UUID,                    -- FK to observations (null if rejected/filtered)
    processing_ms     INTEGER,                 -- ingestion pipeline latency

    -- Collector overlap detection
    collector_overlap SMALLINT DEFAULT 0,      -- number of other collectors who submitted same item

    -- Raw platform-specific data (retained briefly, then purged per retention policy)
    raw_payload       JSONB,

    PRIMARY KEY (event_id, received_at)
);

-- Convert to TimescaleDB hypertable, partitioned by received_at
-- Chunk interval: 1 day (adjust based on volume; target 25-100 GB per chunk)
SELECT create_hypertable(
    'events',
    by_range('received_at', INTERVAL '1 day')
);

-- Indexes for event queries
CREATE INDEX idx_events_collector      ON events (collector_id, received_at DESC);
CREATE INDEX idx_events_platform_post  ON events (platform, platform_post_id, received_at DESC);
CREATE INDEX idx_events_payload_hash   ON events USING hash (payload_hash);
CREATE INDEX idx_events_type           ON events (event_type, received_at DESC);
```

### 3.5 Table: `observations`

Deduplicated, canonical representation of each social media item. Core of the analytical schema.

```sql
CREATE TABLE observations (
    observation_id    UUID DEFAULT gen_random_uuid() NOT NULL,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at        TIMESTAMPTZ NOT NULL DEFAULT now(),

    -- Platform identification
    platform          platform_type NOT NULL,
    platform_post_id  TEXT NOT NULL,           -- HMAC-pseudonymized
    platform_author_id TEXT NOT NULL,          -- HMAC-pseudonymized

    -- Temporal
    observed_at       TIMESTAMPTZ NOT NULL,    -- when the post was published (platform timestamp)
    first_seen_at     TIMESTAMPTZ NOT NULL,    -- when Dissipate first ingested it
    last_seen_at      TIMESTAMPTZ NOT NULL,    -- most recent collector submission

    -- Content classification
    obs_type          observation_type NOT NULL,
    language          TEXT,                    -- BCP-47 language code

    -- Text content (DP-noised or null if process-and-discard policy applies)
    text_excerpt      TEXT,                    -- first 280 chars, DP-noised if configured
    text_hash         BYTEA,                  -- SHA-256 of original text (for co-tweet detection)
    text_length       INTEGER,                -- character count of original text

    -- Cognitive compression tuple (see 008)
    cc_who            TEXT,                    -- pseudonymized author identifier
    cc_whom           TEXT,                    -- pseudonymized target/mentioned entity
    cc_citing         TEXT,                    -- URL, hashtag, or referenced content ID
    cc_sentiment      sentiment_label DEFAULT 'unknown',

    -- Cascade position (for temporal chain analysis)
    cascade_depth     SMALLINT DEFAULT 0,      -- 0 = original, 1 = direct reply/repost, 2+ = deeper
    cascade_root_id   UUID,                    -- observation_id of the root post in this cascade
    reply_to_id       UUID,                    -- observation_id of the parent (if reply/quote)
    repost_of_id      UUID,                    -- observation_id of the reposted item

    -- Engagement metrics (snapshot at collection time)
    likes             INTEGER,
    reposts           INTEGER,
    replies           INTEGER,
    quotes            INTEGER,
    views             INTEGER,
    bookmarks         INTEGER,

    -- Media references
    media_count       SMALLINT DEFAULT 0,
    has_url           BOOLEAN DEFAULT false,
    has_media         BOOLEAN DEFAULT false,

    -- Hashtags and URLs (arrays for indexed search)
    hashtags          TEXT[],
    urls              TEXT[],                  -- HMAC-pseudonymized URLs if configured

    -- Steganography triage (see 007)
    stego_flag        stego_triage DEFAULT 'not_checked',
    stego_score       REAL,                    -- 0.0-1.0 suspicion score
    stego_checked_at  TIMESTAMPTZ,

    -- Collection provenance
    collector_count   SMALLINT DEFAULT 1,      -- number of distinct collectors who submitted this
    first_collector_id UUID NOT NULL,          -- collector who first submitted

    -- GDPR compliance
    deleted_at        TIMESTAMPTZ,             -- soft delete timestamp
    deletion_reason   TEXT,                    -- GDPR request, retention policy, etc.

    -- Platform-specific extensions (escape hatch)
    platform_data     JSONB DEFAULT '{}',

    -- Constraints
    PRIMARY KEY (observation_id, observed_at),
    CONSTRAINT uq_observations_platform_post UNIQUE (platform, platform_post_id)
);

-- Convert to TimescaleDB hypertable, partitioned by observed_at
SELECT create_hypertable(
    'observations',
    by_range('observed_at', INTERVAL '7 days')
);

-- Indexes: 3-lane retrieval mapping
-- Lane 1 (symbolic): B-tree on structured fields
CREATE INDEX idx_obs_platform_author   ON observations (platform, platform_author_id, observed_at DESC);
CREATE INDEX idx_obs_type_time         ON observations (obs_type, observed_at DESC);
CREATE INDEX idx_obs_cascade_root      ON observations (cascade_root_id, cascade_depth);
CREATE INDEX idx_obs_reply_to          ON observations (reply_to_id) WHERE reply_to_id IS NOT NULL;
CREATE INDEX idx_obs_repost_of         ON observations (repost_of_id) WHERE repost_of_id IS NOT NULL;
CREATE INDEX idx_obs_stego             ON observations (stego_flag) WHERE stego_flag IN ('suspicious', 'confirmed_payload');
CREATE INDEX idx_obs_deleted           ON observations (deleted_at) WHERE deleted_at IS NOT NULL;

-- Lane 2 (lexical): GIN indexes for text search and array containment
CREATE INDEX idx_obs_hashtags          ON observations USING GIN (hashtags);
CREATE INDEX idx_obs_urls              ON observations USING GIN (urls);
CREATE INDEX idx_obs_text_trgm         ON observations USING GIN (text_excerpt gin_trgm_ops);
CREATE INDEX idx_obs_platform_data     ON observations USING GIN (platform_data jsonb_path_ops);

-- Lane 3 (dense/semantic): handled via embeddings table + pgvector (see 3.10)

-- Hash index for co-tweet detection (exact text match)
CREATE INDEX idx_obs_text_hash         ON observations USING hash (text_hash);

-- Composite for temporal co-action queries
CREATE INDEX idx_obs_author_time       ON observations (platform_author_id, observed_at);
```

### 3.6 Table: `accounts`

Account profiles with coordination scores. Updated on each new observation from the account.

```sql
CREATE TABLE accounts (
    account_id        UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at        TIMESTAMPTZ NOT NULL DEFAULT now(),

    -- Platform identification
    platform          platform_type NOT NULL,
    platform_user_id  TEXT NOT NULL,           -- HMAC-pseudonymized

    -- Profile metadata (as of last observation)
    display_name_hash BYTEA,                  -- hash of display name (privacy-preserving similarity)
    bio_hash          BYTEA,                  -- hash of bio text
    bio_language      TEXT,                    -- BCP-47
    bio_length        INTEGER,

    -- Account age and activity
    platform_created_at TIMESTAMPTZ,           -- account creation date (null if unavailable)
    first_observed_at   TIMESTAMPTZ NOT NULL,  -- when Dissipate first saw this account
    last_observed_at    TIMESTAMPTZ NOT NULL,  -- most recent observation from this account
    observation_count   INTEGER DEFAULT 0,     -- total observations from this account

    -- Public metrics (snapshot)
    followers         INTEGER,
    following         INTEGER,
    post_count        INTEGER,
    verified          BOOLEAN,
    verified_type     TEXT,                    -- platform-specific verification type

    -- Coordination scoring
    coordination_score   REAL DEFAULT 0.0,     -- 0.0-1.0 composite score
    coordination_updated TIMESTAMPTZ,
    campaign_count       SMALLINT DEFAULT 0,   -- number of campaigns this account appears in
    edge_count           INTEGER DEFAULT 0,    -- number of coordination edges involving this account

    -- Bot / automation indicators
    automation_score     REAL DEFAULT 0.0,     -- 0.0-1.0 bot likelihood
    posting_regularity   REAL,                 -- entropy of inter-post intervals (low = regular = suspicious)
    avg_post_interval_s  REAL,                 -- mean seconds between posts

    -- Cross-platform identity resolution
    identity_cluster_id  UUID,                 -- links accounts believed to be same entity across platforms

    -- Profile embedding for identity resolution (low-dimensional)
    profile_embedding    vector(128),           -- CLIP or text embedding of handle+bio+avatar

    -- GDPR compliance
    deleted_at        TIMESTAMPTZ,
    deletion_reason   TEXT,

    -- Platform-specific extensions
    platform_data     JSONB DEFAULT '{}',

    CONSTRAINT uq_accounts_platform_user UNIQUE (platform, platform_user_id)
);

-- Indexes
CREATE INDEX idx_accounts_platform         ON accounts (platform, last_observed_at DESC);
CREATE INDEX idx_accounts_coord_score      ON accounts (coordination_score DESC) WHERE coordination_score > 0.3;
CREATE INDEX idx_accounts_automation       ON accounts (automation_score DESC) WHERE automation_score > 0.5;
CREATE INDEX idx_accounts_identity_cluster ON accounts (identity_cluster_id) WHERE identity_cluster_id IS NOT NULL;
CREATE INDEX idx_accounts_campaign_count   ON accounts (campaign_count DESC) WHERE campaign_count > 0;
CREATE INDEX idx_accounts_created          ON accounts (platform_created_at) WHERE platform_created_at IS NOT NULL;
CREATE INDEX idx_accounts_deleted          ON accounts (deleted_at) WHERE deleted_at IS NOT NULL;

-- pgvector HNSW index for profile similarity search
CREATE INDEX idx_accounts_profile_emb ON accounts
    USING hnsw (profile_embedding vector_cosine_ops)
    WITH (m = 16, ef_construction = 128);
```

### 3.7 Table: `edges`

Typed coordination graph. Each row is a directed, weighted edge between two entities (accounts or observations). Supports the six Coordination Network Toolkit detection methods plus additional Dissipate-specific edge types.

```sql
CREATE TABLE edges (
    edge_id           UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),

    -- Edge typing
    edge_type         edge_type NOT NULL,

    -- Source and target (polymorphic: can reference accounts or observations)
    source_type       TEXT NOT NULL CHECK (source_type IN ('account', 'observation')),
    source_id         UUID NOT NULL,
    target_type       TEXT NOT NULL CHECK (target_type IN ('account', 'observation')),
    target_id         UUID NOT NULL,

    -- Edge properties
    weight            REAL NOT NULL DEFAULT 1.0,  -- strength of coordination signal
    confidence        REAL NOT NULL DEFAULT 0.5,  -- 0.0-1.0 confidence in this edge
    evidence_count    INTEGER DEFAULT 1,          -- number of supporting observations

    -- Temporal context
    first_observed_at TIMESTAMPTZ NOT NULL,        -- when this coordination was first detected
    last_observed_at  TIMESTAMPTZ NOT NULL,        -- most recent supporting evidence
    time_delta_s      REAL,                        -- seconds between coordinated actions (for co-* edges)
    window_size_s     REAL,                        -- detection window size used

    -- Campaign association
    campaign_id       UUID,                        -- FK to campaigns (null if not yet attributed)

    -- Detection metadata
    detection_method  TEXT NOT NULL,               -- algorithm or rule that created this edge
    detection_version TEXT,                        -- version of the detection algorithm

    -- Platform context
    platform          platform_type,               -- null for cross-platform edges
    cross_platform    BOOLEAN DEFAULT false,

    -- Edge properties (for graph algorithms)
    properties        JSONB DEFAULT '{}',

    -- Constraints
    CONSTRAINT uq_edges_no_self_loop CHECK (
        NOT (source_type = target_type AND source_id = target_id)
    ),
    CONSTRAINT uq_edges_typed UNIQUE (edge_type, source_type, source_id, target_type, target_id)
);

-- Indexes for graph traversal
CREATE INDEX idx_edges_source           ON edges (source_type, source_id, edge_type);
CREATE INDEX idx_edges_target           ON edges (target_type, target_id, edge_type);
CREATE INDEX idx_edges_type             ON edges (edge_type, created_at DESC);
CREATE INDEX idx_edges_campaign         ON edges (campaign_id) WHERE campaign_id IS NOT NULL;
CREATE INDEX idx_edges_weight           ON edges (weight DESC) WHERE weight > 0.5;
CREATE INDEX idx_edges_confidence       ON edges (confidence DESC);
CREATE INDEX idx_edges_cross_platform   ON edges (cross_platform) WHERE cross_platform = true;
CREATE INDEX idx_edges_time_delta       ON edges (edge_type, time_delta_s) WHERE time_delta_s IS NOT NULL;
CREATE INDEX idx_edges_platform         ON edges (platform, edge_type);

-- Composite index for subgraph extraction (accounts in a campaign)
CREATE INDEX idx_edges_campaign_source  ON edges (campaign_id, source_type, source_id)
    WHERE campaign_id IS NOT NULL;
```

### 3.8 Table: `campaigns`

Consolidated campaign objects --- the primary analyst-facing entity. Aggregated from observations and edges. Supports supersession chains for evolving assessments.

```sql
CREATE TABLE campaigns (
    campaign_id       UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at        TIMESTAMPTZ NOT NULL DEFAULT now(),

    -- Campaign identity
    name              TEXT,                    -- analyst-assigned name (e.g., "2026-05 Pro-X bot wave")
    slug              TEXT UNIQUE,             -- URL-safe identifier
    status            campaign_status NOT NULL DEFAULT 'detected',

    -- Temporal extent
    first_activity_at TIMESTAMPTZ NOT NULL,    -- earliest observation in the campaign
    last_activity_at  TIMESTAMPTZ NOT NULL,    -- most recent observation
    peak_activity_at  TIMESTAMPTZ,             -- highest activity rate timestamp
    duration_hours    REAL,                    -- total active duration

    -- Scale metrics (aggregated, not referencing individual observations)
    account_count     INTEGER DEFAULT 0,       -- number of accounts involved
    observation_count INTEGER DEFAULT 0,       -- number of observations attributed
    edge_count        INTEGER DEFAULT 0,       -- number of coordination edges
    platform_count    SMALLINT DEFAULT 1,      -- number of platforms spanned

    -- Platforms involved
    platforms         platform_type[] NOT NULL DEFAULT '{}',

    -- Narrative analysis
    primary_narratives TEXT[],                 -- detected narrative themes
    primary_hashtags   TEXT[],                 -- most common hashtags
    primary_urls       TEXT[],                 -- most shared URLs (HMAC-pseudonymized)
    target_entities    TEXT[],                 -- entities being targeted (pseudonymized)
    languages          TEXT[],                 -- BCP-47 codes

    -- Coordination characteristics
    coordination_types edge_type[] DEFAULT '{}', -- types of coordination detected
    mean_time_delta_s  REAL,                   -- mean inter-action time (lower = more coordinated)
    coordination_score REAL DEFAULT 0.0,       -- 0.0-1.0 overall campaign confidence

    -- Supersession chain (for evolving assessments per 008)
    supersedes_id     UUID REFERENCES campaigns(campaign_id),  -- this campaign replaces another
    superseded_by_id  UUID REFERENCES campaigns(campaign_id),  -- this campaign was replaced
    merge_source_ids  UUID[],                  -- campaigns merged into this one

    -- Analyst attribution
    detected_by       TEXT NOT NULL DEFAULT 'system', -- 'system' or analyst identifier
    confirmed_by      TEXT,                    -- analyst who confirmed
    confirmed_at      TIMESTAMPTZ,
    review_notes      TEXT,                    -- analyst notes (not published)

    -- Confidence breakdown
    confidence_structural REAL,                -- graph topology confidence
    confidence_temporal   REAL,                -- temporal pattern confidence
    confidence_content    REAL,                -- content similarity confidence
    confidence_behavioral REAL,                -- behavioral pattern confidence

    -- Publication / export
    public_summary    TEXT,                    -- publishable summary (no pseudonymized data)
    published_at      TIMESTAMPTZ,
    report_url        TEXT,

    -- Extended data
    metadata          JSONB DEFAULT '{}'
);

-- Indexes
CREATE INDEX idx_campaigns_status       ON campaigns (status, last_activity_at DESC);
CREATE INDEX idx_campaigns_score        ON campaigns (coordination_score DESC) WHERE status IN ('confirmed', 'under_review');
CREATE INDEX idx_campaigns_platforms    ON campaigns USING GIN (platforms);
CREATE INDEX idx_campaigns_supersedes   ON campaigns (supersedes_id) WHERE supersedes_id IS NOT NULL;
CREATE INDEX idx_campaigns_narratives   ON campaigns USING GIN (primary_narratives);
CREATE INDEX idx_campaigns_hashtags     ON campaigns USING GIN (primary_hashtags);
CREATE INDEX idx_campaigns_time_range   ON campaigns (first_activity_at, last_activity_at);
```

### 3.9 Table: `media_fingerprints`

Perceptual hashes and CLIP embeddings for media deduplication and co-media detection.

```sql
CREATE TABLE media_fingerprints (
    fingerprint_id    UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),

    -- Source observation
    observation_id    UUID NOT NULL,
    media_index       SMALLINT NOT NULL DEFAULT 0,   -- position within a multi-media post

    -- Media metadata
    media_type        TEXT NOT NULL CHECK (media_type IN ('image', 'video', 'gif', 'audio')),
    mime_type         TEXT,
    width             INTEGER,
    height            INTEGER,
    duration_s        REAL,                   -- for video/audio
    file_size         INTEGER,                -- bytes

    -- Perceptual hashes (multiple algorithms for robustness)
    phash             BIGINT,                 -- perceptual hash (64-bit)
    dhash             BIGINT,                 -- difference hash (64-bit)
    ahash             BIGINT,                 -- average hash (64-bit)
    whash             BIGINT,                 -- wavelet hash (64-bit)

    -- CLIP embedding for semantic media similarity
    clip_embedding    vector(512),            -- CLIP ViT-B/32 embedding

    -- Steganography analysis (see 007)
    stego_flag        stego_triage DEFAULT 'not_checked',
    stego_score       REAL,
    stego_method      TEXT,                   -- detection method used
    stego_checked_at  TIMESTAMPTZ,

    -- Match tracking
    duplicate_cluster_id UUID,                -- groups identical/near-identical media
    near_duplicate_count INTEGER DEFAULT 0,   -- number of near-duplicates found

    -- Metadata
    metadata          JSONB DEFAULT '{}',

    CONSTRAINT uq_media_obs_index UNIQUE (observation_id, media_index)
);

-- Indexes
CREATE INDEX idx_media_phash            ON media_fingerprints (phash) WHERE phash IS NOT NULL;
CREATE INDEX idx_media_dhash            ON media_fingerprints (dhash) WHERE dhash IS NOT NULL;
CREATE INDEX idx_media_observation      ON media_fingerprints (observation_id);
CREATE INDEX idx_media_cluster          ON media_fingerprints (duplicate_cluster_id) WHERE duplicate_cluster_id IS NOT NULL;
CREATE INDEX idx_media_stego            ON media_fingerprints (stego_flag) WHERE stego_flag IN ('suspicious', 'confirmed_payload');
CREATE INDEX idx_media_type             ON media_fingerprints (media_type, created_at DESC);

-- pgvector HNSW index for CLIP similarity search
CREATE INDEX idx_media_clip_emb ON media_fingerprints
    USING hnsw (clip_embedding vector_cosine_ops)
    WITH (m = 16, ef_construction = 200);
```

### 3.10 Table: `embeddings`

DP-noised text embeddings stored via pgvector. Separated from `observations` to allow independent indexing, retention policies, and to avoid the TimescaleDB columnstore / pgvector incompatibility.

```sql
CREATE TABLE embeddings (
    embedding_id      UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),

    -- Source reference
    observation_id    UUID NOT NULL,
    entity_type       TEXT NOT NULL CHECK (entity_type IN ('observation', 'account', 'campaign')),

    -- Embedding metadata
    model_name        TEXT NOT NULL,           -- e.g., 'all-MiniLM-L6-v2', 'bge-small-en-v1.5'
    model_version     TEXT,
    embedding_dim     SMALLINT NOT NULL,       -- dimensionality (e.g., 384, 768, 1024)

    -- Privacy
    dp_epsilon        REAL,                    -- differential privacy epsilon applied (null = no DP noise)
    dp_mechanism      TEXT,                    -- 'gaussian', 'laplace', etc.

    -- The embedding vector
    -- Using 1024-dim as max; actual dimension varies by model
    embedding         vector(1024) NOT NULL,

    -- Utility metadata
    text_language     TEXT,                    -- BCP-47 of source text
    text_length       INTEGER,                -- character count of source text
    normalized        BOOLEAN DEFAULT true,    -- whether L2-normalized

    CONSTRAINT uq_embeddings_obs_model UNIQUE (observation_id, model_name)
);

-- HNSW index for high-recall semantic search (Lane 3: dense retrieval)
-- Use ef_construction=200 for better recall at build-time cost
CREATE INDEX idx_embeddings_hnsw ON embeddings
    USING hnsw (embedding vector_cosine_ops)
    WITH (m = 24, ef_construction = 200);

-- Alternative: IVFFlat for faster search at lower recall (use for high-volume batch queries)
-- CREATE INDEX idx_embeddings_ivfflat ON embeddings
--     USING ivfflat (embedding vector_cosine_ops)
--     WITH (lists = 1000);
-- Note: IVFFlat requires a separate training step (populated table before index creation)

-- Supporting indexes
CREATE INDEX idx_embeddings_observation ON embeddings (observation_id);
CREATE INDEX idx_embeddings_model       ON embeddings (model_name, created_at DESC);
CREATE INDEX idx_embeddings_entity_type ON embeddings (entity_type, observation_id);
CREATE INDEX idx_embeddings_dp          ON embeddings (dp_epsilon) WHERE dp_epsilon IS NOT NULL;
```

### 3.11 Table: `collectors`

Contributor profiles with trust scoring. Tracks the crowdsourced data contributors (browser extension users).

```sql
CREATE TABLE collectors (
    collector_id      UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at        TIMESTAMPTZ NOT NULL DEFAULT now(),

    -- Identity (pseudonymized)
    collector_hash    BYTEA NOT NULL UNIQUE,   -- HMAC of collector identity
    display_name      TEXT,                    -- self-chosen display name

    -- Trust scoring
    trust_tier        trust_tier NOT NULL DEFAULT 'unverified',
    trust_score       REAL NOT NULL DEFAULT 0.5,   -- 0.0-1.0 continuous trust score
    trust_updated_at  TIMESTAMPTZ,

    -- Activity metrics
    total_submissions    INTEGER DEFAULT 0,
    accepted_submissions INTEGER DEFAULT 0,        -- passed dedup + quality checks
    rejected_submissions INTEGER DEFAULT 0,        -- failed quality checks
    unique_observations  INTEGER DEFAULT 0,        -- first-seen observations (high value)
    acceptance_rate      REAL DEFAULT 0.0,          -- accepted / total

    -- Platform coverage
    platforms_covered platform_type[] DEFAULT '{}',
    primary_platform  platform_type,

    -- Quality indicators
    avg_latency_ms    REAL,                    -- mean time from post creation to submission
    consistency_score REAL DEFAULT 0.5,        -- agreement with other collectors on same items
    freshness_score   REAL DEFAULT 0.5,        -- how quickly they submit new content

    -- Overlap metrics (for Sybil detection among collectors)
    overlap_collectors UUID[],                 -- collectors with high submission overlap
    overlap_score      REAL DEFAULT 0.0,       -- 0.0-1.0 degree of suspicious overlap

    -- Extension metadata
    extension_version TEXT,
    last_active_at    TIMESTAMPTZ,
    active            BOOLEAN DEFAULT true,

    -- Consent and compliance
    consent_version   TEXT,                    -- version of consent agreement accepted
    consent_given_at  TIMESTAMPTZ,
    data_retention_preference TEXT DEFAULT '90d', -- how long to retain their raw submissions

    -- GDPR
    deleted_at        TIMESTAMPTZ,
    deletion_reason   TEXT,

    -- Extension configuration
    collector_config  JSONB DEFAULT '{}'
);

-- Indexes
CREATE INDEX idx_collectors_trust       ON collectors (trust_tier, trust_score DESC);
CREATE INDEX idx_collectors_active      ON collectors (last_active_at DESC) WHERE active = true;
CREATE INDEX idx_collectors_overlap     ON collectors (overlap_score DESC) WHERE overlap_score > 0.5;
CREATE INDEX idx_collectors_platforms   ON collectors USING GIN (platforms_covered);
CREATE INDEX idx_collectors_deleted     ON collectors (deleted_at) WHERE deleted_at IS NOT NULL;
```

### 3.12 Supporting Views

```sql
-- Active campaigns with account summaries
CREATE VIEW v_active_campaigns AS
SELECT
    c.campaign_id,
    c.name,
    c.status,
    c.coordination_score,
    c.account_count,
    c.observation_count,
    c.platforms,
    c.first_activity_at,
    c.last_activity_at,
    c.primary_narratives,
    c.primary_hashtags
FROM campaigns c
WHERE c.status IN ('detected', 'under_review', 'confirmed')
ORDER BY c.coordination_score DESC;

-- High-coordination accounts not yet in a campaign
CREATE VIEW v_unclustered_suspicious_accounts AS
SELECT
    a.account_id,
    a.platform,
    a.coordination_score,
    a.automation_score,
    a.edge_count,
    a.observation_count,
    a.platform_created_at,
    a.first_observed_at
FROM accounts a
WHERE a.coordination_score > 0.5
  AND a.campaign_count = 0
  AND a.deleted_at IS NULL
ORDER BY a.coordination_score DESC;

-- Collector leaderboard (for gamification, see 005)
CREATE VIEW v_collector_leaderboard AS
SELECT
    c.collector_id,
    c.display_name,
    c.trust_tier,
    c.trust_score,
    c.total_submissions,
    c.unique_observations,
    c.acceptance_rate,
    c.platforms_covered,
    c.last_active_at
FROM collectors c
WHERE c.active = true
  AND c.deleted_at IS NULL
ORDER BY c.trust_score DESC, c.unique_observations DESC;
```

---

## 4. Storage Design Notes

### Key Finding

**The schema implements a 3-lane retrieval architecture within a single PostgreSQL instance.** TimescaleDB hypertables handle time-series partitioning; pgvector HNSW indexes cover the dense lane; pg_trgm GIN indexes cover the lexical lane; B-tree indexes on structured fields cover the symbolic lane (highest weight for CIB). The `edges` table provides a property graph without a dedicated graph database. This design defers operational complexity until Qdrant migration becomes necessary at >10M vectors.

### TimescaleDB Partitioning

The `events` table uses 1-day chunks (high write volume, append-only). The `observations` table uses 7-day chunks (lower write volume, richer queries). Chunk intervals should be tuned to maintain 25-100 GB per chunk under production load. TimescaleDB's native compression (segmentby platform, orderby observed_at) should be enabled on chunks older than 7 days for events and 30 days for observations. The `accounts`, `edges`, `campaigns`, `media_fingerprints`, `embeddings`, and `collectors` tables remain standard PostgreSQL tables --- they are not time-series and benefit from regular B-tree/GIN/HNSW indexing without chunk boundaries.

### pgvector Index Strategy

Two index types serve different use cases. **HNSW** (Hierarchical Navigable Small World) is the default for all vector indexes: higher recall, stable query performance, no training step required, and supports incremental inserts. Configured with `m=16-24` (graph connectivity) and `ef_construction=128-200` (build-time quality). **IVFFlat** is held in reserve for batch analytical queries where speed matters more than recall --- it requires a populated table before index creation and periodic retraining as data distribution shifts. The `embeddings` table schema includes a commented-out IVFFlat alternative for when batch workloads demand it. Note: pgvector indexes are incompatible with TimescaleDB columnstore, which is why embeddings live in a separate standard table rather than in the hypertable.

### JSONB for Platform Extensions

Every core table includes a `platform_data JSONB` column for fields that exist on some platforms but not others (e.g., Reddit's `subreddit`, TikTok's `duet_info`, Bluesky's `facets` structure, Telegram's `forward_from_chat`). JSONB columns use `jsonb_path_ops` GIN indexes for containment queries. This avoids schema sprawl while keeping platform-specific data queryable. Platform adapters are responsible for mapping their native fields into both the universal columns and the JSONB extension.

### Graph Storage

The `edges` table implements a property graph within PostgreSQL. Edges are typed (via `edge_type` enum), directed (source -> target), weighted, and timestamped. Both source and target are polymorphic (account or observation). This avoids the operational overhead of a dedicated graph database while supporting the core graph queries: neighborhood extraction, shortest path (via recursive CTEs), connected component detection, and subgraph export. For graph algorithms requiring adjacency matrix operations at scale (community detection via Louvain, spectral clustering), data is exported to in-memory graph libraries (NetworkX, igraph) or streamed to Apache Spark GraphX.

### 3-Lane Retrieval Mapping

The indexes implement the 3-lane retrieval architecture from 008. **Dense lane**: pgvector HNSW indexes on `embeddings.embedding`, `media_fingerprints.clip_embedding`, and `accounts.profile_embedding` for semantic similarity search. **Lexical lane**: pg_trgm GIN indexes on `observations.text_excerpt` for fuzzy text matching, plus GIN indexes on `hashtags` and `urls` arrays. **Symbolic lane**: B-tree indexes on structured fields (platform, author_id, obs_type, timestamps, cascade_root_id, coordination_score). The symbolic lane is weighted highest for CIB detection, as coordination signals are primarily structural and temporal, not semantic.

### Compression and Retention

TimescaleDB native compression is enabled on aged chunks with `segmentby` on `platform` and `orderby` on the time column. Target compression ratio: 10-20x for event data. Retention policies: `events.raw_payload` is NULLed after 72 hours (raw data minimization per 003). Event metadata is retained for 1 year. Observations are retained indefinitely (they contain only pseudonymized, DP-noised data). Embeddings follow the same retention as their source observations. GDPR deletion cascades through all tables via `observation_id` foreign keys --- when an observation is hard-deleted, corresponding embeddings, media_fingerprints, and edges are cascade-deleted. Campaigns retain aggregated statistics even after underlying observations are deleted, maintaining analytical value without personal data.

---

## Sources

- [W3C Activity Streams 2.0](https://www.w3.org/TR/activitystreams-core/)
- [W3C Activity Streams 2.0 Vocabulary](https://www.w3.org/TR/activitystreams-vocabulary/)
- [Schema.org SocialMediaPosting](https://schema.org/SocialMediaPosting)
- [OASIS STIX 2.1 / TAXII 2.1](https://oasis-open.github.io/cti-documentation/)
- [Coordination Network Toolkit (PyPI)](https://pypi.org/project/coordination-network-toolkit/)
- [Coordination Network Toolkit (GitHub)](https://github.com/QUT-Digital-Observatory/coordination-network-toolkit)
- [Graham, Hames & Alpert (2024) — Journal of Computational Social Science](https://link.springer.com/article/10.1007/s42001-024-00260-z)
- [X/Twitter API v2 Documentation](https://docs.x.com/x-api/users/get-posts)
- [Reddit API Documentation](https://data365.co/blog/reddit-api-get-post)
- [Facebook Graph API](https://developers.facebook.com/docs/graph-api)
- [Instagram Graph API Media Reference](https://developers.facebook.com/docs/instagram-platform/reference/instagram-media/)
- [TikTok Developer API](https://developers.tiktok.com/)
- [Bluesky AT Protocol Documentation](https://docs.bsky.app/docs/advanced-guides/atproto)
- [Bluesky Feed API](https://docs.bsky.app/docs/api/app-bsky-feed-get-author-feed)
- [Telegram Bot API](https://core.telegram.org/bots/api)
- [YouTube Data API v3](https://developers.google.com/youtube/v3/docs/videos)
- [Mastodon Status Entity](https://docs.joinmastodon.org/entities/Status/)
- [Mastodon Account Entity](https://docs.joinmastodon.org/entities/Account/)
- [TimescaleDB Hypertable Best Practices](https://www.tigerdata.com/learn/best-practices-time-series-data-modeling-single-or-multiple-partitioned-tables-aka-hypertables)
- [pgvector HNSW Index](https://www.tigerdata.com/learn/postgresql-extensions-pgvector)
