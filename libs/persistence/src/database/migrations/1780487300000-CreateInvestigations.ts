import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * The Investigations workspace (GET/POST/PATCH/DELETE /v1/investigations and
 * its item/note sub-resources) lets an analyst assemble a case file: a named
 * investigation that pins accounts, campaigns and entities as items and records
 * free-text notes. The repository queries three tables — `investigations`,
 * `investigation_items`, `investigation_notes` — but no migration ever created
 * them, so every investigations endpoint 500'd with
 * `relation "investigations" does not exist` and the Investigations page could
 * not list, open, or build a case.
 *
 * Columns mirror exactly what investigations.repository.ts selects/inserts:
 *   - investigations.lead_analyst / tags / severity / status are surfaced in the
 *     list view; status defaults to 'open' so a freshly-created case is active.
 *   - investigation_items carry a UNIQUE (investigation_id, item_type, item_id)
 *     to back the addItem() ON CONFLICT upsert, and `pinned` for togglePin().
 *   - investigation_notes are ordered by created_at; author defaults to 'analyst'.
 * Child rows cascade-delete with their parent investigation.
 */
export class CreateInvestigations1780487300000 implements MigrationInterface {
  name = 'CreateInvestigations1780487300000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "investigations" (
        "investigation_id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "user_id" uuid NOT NULL,
        "name" text NOT NULL,
        "description" text,
        "status" text NOT NULL DEFAULT 'open',
        "severity" text NOT NULL DEFAULT 'medium',
        "lead_analyst" text,
        "tags" text[],
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_investigations" PRIMARY KEY ("investigation_id")
      )
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "idx_investigations_user_updated"
      ON "investigations" ("user_id", "updated_at")
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "investigation_items" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "investigation_id" uuid NOT NULL,
        "item_type" text NOT NULL,
        "item_id" text NOT NULL,
        "label" text,
        "notes" text,
        "pinned" boolean NOT NULL DEFAULT false,
        "added_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_investigation_items" PRIMARY KEY ("id"),
        CONSTRAINT "FK_investigation_items_investigation" FOREIGN KEY ("investigation_id")
          REFERENCES "investigations" ("investigation_id") ON DELETE CASCADE,
        CONSTRAINT "UQ_investigation_items_type_id"
          UNIQUE ("investigation_id", "item_type", "item_id")
      )
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "idx_investigation_items_investigation"
      ON "investigation_items" ("investigation_id")
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "investigation_notes" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "investigation_id" uuid NOT NULL,
        "content" text NOT NULL,
        "author" text NOT NULL DEFAULT 'analyst',
        "created_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_investigation_notes" PRIMARY KEY ("id"),
        CONSTRAINT "FK_investigation_notes_investigation" FOREIGN KEY ("investigation_id")
          REFERENCES "investigations" ("investigation_id") ON DELETE CASCADE
      )
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "idx_investigation_notes_investigation"
      ON "investigation_notes" ("investigation_id")
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_investigation_notes_investigation"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "investigation_notes"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_investigation_items_investigation"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "investigation_items"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_investigations_user_updated"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "investigations"`);
  }
}
