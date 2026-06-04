# SQLite Migrations

Filename format: `NNNN_snake_case_description.sql` where NNNN is a 4-digit
zero-padded sequence. Files are applied in filename-sort order, once each,
tracked in the `_schema_migrations` table.

Rules:

- Never edit a migration after it has shipped — add a new one.
- One transaction's worth of SQL per file. The runner wraps each file in a
  BEGIN/COMMIT.
- Pure SQL only. No imperative logic. This baseline runner has no `.ts`
  migration hook.
- When adding a migration, update the corresponding `schema/*.sql` file so
  the source-of-truth declaration matches the new shape. The drift test
  will catch you if you forget.
