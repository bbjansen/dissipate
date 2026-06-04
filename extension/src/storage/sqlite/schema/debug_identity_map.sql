CREATE TABLE debug_identity_map (
  hash       TEXT PRIMARY KEY,
  raw_value  TEXT NOT NULL,
  field_type TEXT NOT NULL,
  platform   TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
) STRICT;
