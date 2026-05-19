import { Injectable, Inject } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { DRIZZLE_CONNECTION } from '../../../../../../infrastructure/database/tokens';

@Injectable()
export class InvestigationsRepository {
  constructor(@Inject(DRIZZLE_CONNECTION) private readonly db: NodePgDatabase) {}

  async findAll() {
    const result = await this.db.execute(sql`
      SELECT
        i.investigation_id,
        i.name,
        i.description,
        i.status,
        i.severity,
        i.lead_analyst,
        i.tags,
        i.created_at,
        i.updated_at,
        COALESCE(ic.item_count, 0)::int AS item_count,
        COALESCE(nc.note_count, 0)::int AS note_count
      FROM investigations i
      LEFT JOIN (
        SELECT investigation_id, COUNT(*)::int AS item_count
        FROM investigation_items GROUP BY investigation_id
      ) ic ON ic.investigation_id = i.investigation_id
      LEFT JOIN (
        SELECT investigation_id, COUNT(*)::int AS note_count
        FROM investigation_notes GROUP BY investigation_id
      ) nc ON nc.investigation_id = i.investigation_id
      ORDER BY i.updated_at DESC
    `);
    return result.rows;
  }

  async findById(id: string) {
    const invResult = await this.db.execute(sql`
      SELECT * FROM investigations WHERE investigation_id = ${id}
    `);
    const investigation = invResult.rows[0] ?? null;
    if (!investigation) return null;

    const itemsResult = await this.db.execute(sql`
      SELECT * FROM investigation_items
      WHERE investigation_id = ${id}
      ORDER BY pinned DESC, added_at DESC
    `);

    const notesResult = await this.db.execute(sql`
      SELECT * FROM investigation_notes
      WHERE investigation_id = ${id}
      ORDER BY created_at DESC
    `);

    return {
      ...investigation,
      items: itemsResult.rows,
      notes: notesResult.rows,
    };
  }

  async create(data: { name: string; description?: string; severity?: string }) {
    const result = await this.db.execute(sql`
      INSERT INTO investigations (name, description, severity)
      VALUES (${data.name}, ${data.description ?? null}, ${data.severity ?? 'medium'})
      RETURNING *
    `);
    return result.rows[0];
  }

  async update(id: string, data: { name?: string; description?: string; status?: string; severity?: string }) {
    const result = await this.db.execute(sql`
      UPDATE investigations SET
        name = COALESCE(${data.name ?? null}, name),
        description = COALESCE(${data.description ?? null}, description),
        status = COALESCE(${data.status ?? null}, status),
        severity = COALESCE(${data.severity ?? null}, severity),
        updated_at = NOW()
      WHERE investigation_id = ${id}
      RETURNING *
    `);
    return result.rows[0] ?? null;
  }

  async delete(id: string) {
    await this.db.execute(sql`
      DELETE FROM investigations WHERE investigation_id = ${id}
    `);
    return { deleted: true };
  }

  async addItem(investigationId: string, data: { item_type: string; item_id: string; label?: string; notes?: string }) {
    const result = await this.db.execute(sql`
      INSERT INTO investigation_items (investigation_id, item_type, item_id, label, notes)
      VALUES (${investigationId}, ${data.item_type}, ${data.item_id}, ${data.label ?? null}, ${data.notes ?? null})
      ON CONFLICT (investigation_id, item_type, item_id) DO UPDATE SET
        label = COALESCE(${data.label ?? null}, investigation_items.label),
        notes = COALESCE(${data.notes ?? null}, investigation_items.notes)
      RETURNING *
    `);

    await this.db.execute(sql`
      UPDATE investigations SET updated_at = NOW() WHERE investigation_id = ${investigationId}
    `);

    return result.rows[0];
  }

  async removeItem(investigationId: string, itemId: string) {
    await this.db.execute(sql`
      DELETE FROM investigation_items
      WHERE id = ${itemId} AND investigation_id = ${investigationId}
    `);

    await this.db.execute(sql`
      UPDATE investigations SET updated_at = NOW() WHERE investigation_id = ${investigationId}
    `);

    return { deleted: true };
  }

  async togglePin(investigationId: string, itemId: string) {
    const result = await this.db.execute(sql`
      UPDATE investigation_items
      SET pinned = NOT pinned
      WHERE id = ${itemId} AND investigation_id = ${investigationId}
      RETURNING *
    `);
    return result.rows[0] ?? null;
  }

  async addNote(investigationId: string, data: { content: string; author?: string }) {
    const result = await this.db.execute(sql`
      INSERT INTO investigation_notes (investigation_id, content, author)
      VALUES (${investigationId}, ${data.content}, ${data.author ?? 'analyst'})
      RETURNING *
    `);

    await this.db.execute(sql`
      UPDATE investigations SET updated_at = NOW() WHERE investigation_id = ${investigationId}
    `);

    return result.rows[0];
  }

  async getTimeline(investigationId: string) {
    const itemsResult = await this.db.execute(sql`
      SELECT
        id, 'item' AS entry_type, item_type, item_id, label, notes, pinned,
        added_at AS timestamp
      FROM investigation_items
      WHERE investigation_id = ${investigationId}
    `);

    const notesResult = await this.db.execute(sql`
      SELECT
        id, 'note' AS entry_type, NULL AS item_type, NULL AS item_id,
        NULL AS label, content AS notes, false AS pinned,
        created_at AS timestamp
      FROM investigation_notes
      WHERE investigation_id = ${investigationId}
    `);

    const timeline = [...itemsResult.rows, ...notesResult.rows]
      .sort((a: any, b: any) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

    return timeline;
  }
}
