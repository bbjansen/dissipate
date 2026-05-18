-- Digital assets / entity extraction tables

CREATE TABLE IF NOT EXISTS entities (
  entity_id     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  entity_type   TEXT NOT NULL,
  name          TEXT NOT NULL,
  normalized    TEXT NOT NULL,
  aliases       TEXT[] DEFAULT '{}',
  first_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_seen_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  mention_count INTEGER NOT NULL DEFAULT 1,
  metadata      JSONB DEFAULT '{}',
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_entities_type_normalized ON entities(entity_type, normalized);
CREATE INDEX IF NOT EXISTS idx_entities_mention_count ON entities(mention_count DESC);
CREATE INDEX IF NOT EXISTS idx_entities_type ON entities(entity_type);

CREATE TABLE IF NOT EXISTS entity_mentions (
  observation_id UUID NOT NULL,
  entity_id      UUID NOT NULL REFERENCES entities(entity_id),
  mention_type   TEXT NOT NULL,
  confidence     REAL DEFAULT 1.0,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (observation_id, entity_id, mention_type)
);

CREATE INDEX IF NOT EXISTS idx_entity_mentions_entity ON entity_mentions(entity_id);

CREATE TABLE IF NOT EXISTS campaign_entities (
  campaign_id   UUID NOT NULL REFERENCES campaigns(campaign_id),
  entity_id     UUID NOT NULL REFERENCES entities(entity_id),
  role          TEXT NOT NULL,
  mention_count INTEGER DEFAULT 1,
  PRIMARY KEY (campaign_id, entity_id, role)
);
