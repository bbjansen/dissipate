import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';

@Injectable()
export class InvestigationsRepository {
  constructor(@InjectDataSource() private readonly ds: DataSource) {}

  async findAll(userId: string) {
    return this.ds.query(
      `SELECT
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
      WHERE i.user_id = $1
      ORDER BY i.updated_at DESC`,
      [userId],
    );
  }

  async findById(id: string, userId: string) {
    const invRows = await this.ds.query(
      `SELECT * FROM investigations WHERE investigation_id = $1 AND user_id = $2`,
      [id, userId],
    );
    const investigation = invRows[0] ?? null;
    if (!investigation) return null;

    const items = await this.ds.query(
      `SELECT * FROM investigation_items
       WHERE investigation_id = $1
       ORDER BY pinned DESC, added_at DESC`,
      [id],
    );

    const notes = await this.ds.query(
      `SELECT * FROM investigation_notes
       WHERE investigation_id = $1
       ORDER BY created_at DESC`,
      [id],
    );

    return {
      ...investigation,
      items,
      notes,
    };
  }

  async create(
    data: { name: string; description?: string; severity?: string; tags?: string[] },
    userId: string,
  ) {
    const tagArray = data.tags && data.tags.length > 0 ? data.tags : null;
    const rows = await this.ds.query(
      `INSERT INTO investigations (name, description, severity, tags, user_id)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [data.name, data.description ?? null, data.severity ?? 'medium', tagArray, userId],
    );
    return rows[0];
  }

  async update(
    id: string,
    data: { name?: string; description?: string; status?: string; severity?: string },
    userId: string,
  ) {
    const rows = await this.ds.query(
      `UPDATE investigations SET
         name = COALESCE($3, name),
         description = COALESCE($4, description),
         status = COALESCE($5, status),
         severity = COALESCE($6, severity),
         updated_at = NOW()
       WHERE investigation_id = $1 AND user_id = $2
       RETURNING *`,
      [
        id,
        userId,
        data.name ?? null,
        data.description ?? null,
        data.status ?? null,
        data.severity ?? null,
      ],
    );
    return rows[0] ?? null;
  }

  async delete(id: string, userId: string) {
    await this.ds.query(
      `DELETE FROM investigations WHERE investigation_id = $1 AND user_id = $2`,
      [id, userId],
    );
    return { deleted: true };
  }

  private async verifyOwnership(investigationId: string, userId: string): Promise<boolean> {
    const rows = await this.ds.query(
      `SELECT 1 FROM investigations
       WHERE investigation_id = $1 AND user_id = $2 LIMIT 1`,
      [investigationId, userId],
    );
    return rows.length > 0;
  }

  async addItem(
    investigationId: string,
    data: { item_type: string; item_id: string; label?: string; notes?: string },
    userId: string,
  ) {
    if (!(await this.verifyOwnership(investigationId, userId))) return null;

    const rows = await this.ds.query(
      `INSERT INTO investigation_items (investigation_id, item_type, item_id, label, notes)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (investigation_id, item_type, item_id) DO UPDATE SET
         label = COALESCE($4, investigation_items.label),
         notes = COALESCE($5, investigation_items.notes)
       RETURNING *`,
      [
        investigationId,
        data.item_type,
        data.item_id,
        data.label ?? null,
        data.notes ?? null,
      ],
    );

    await this.ds.query(
      `UPDATE investigations SET updated_at = NOW() WHERE investigation_id = $1`,
      [investigationId],
    );

    return rows[0];
  }

  async removeItem(investigationId: string, itemId: string, userId: string) {
    if (!(await this.verifyOwnership(investigationId, userId))) return { deleted: false };

    await this.ds.query(
      `DELETE FROM investigation_items
       WHERE id = $1 AND investigation_id = $2`,
      [itemId, investigationId],
    );

    await this.ds.query(
      `UPDATE investigations SET updated_at = NOW() WHERE investigation_id = $1`,
      [investigationId],
    );

    return { deleted: true };
  }

  async togglePin(investigationId: string, itemId: string, userId: string) {
    if (!(await this.verifyOwnership(investigationId, userId))) return null;

    const rows = await this.ds.query(
      `UPDATE investigation_items
       SET pinned = NOT pinned
       WHERE id = $1 AND investigation_id = $2
       RETURNING *`,
      [itemId, investigationId],
    );
    return rows[0] ?? null;
  }

  async addNote(
    investigationId: string,
    data: { content: string; author?: string },
    userId?: string,
  ) {
    if (userId && !(await this.verifyOwnership(investigationId, userId))) return null;

    const rows = await this.ds.query(
      `INSERT INTO investigation_notes (investigation_id, content, author)
       VALUES ($1, $2, $3)
       RETURNING *`,
      [investigationId, data.content, data.author ?? 'analyst'],
    );

    await this.ds.query(
      `UPDATE investigations SET updated_at = NOW() WHERE investigation_id = $1`,
      [investigationId],
    );

    return rows[0];
  }

  async getTimeline(investigationId: string, userId?: string) {
    if (userId && !(await this.verifyOwnership(investigationId, userId))) return [];

    const items: Array<Record<string, unknown>> = await this.ds.query(
      `SELECT
         id, 'item' AS entry_type, item_type, item_id, label, notes, pinned,
         added_at AS timestamp
       FROM investigation_items
       WHERE investigation_id = $1`,
      [investigationId],
    );

    const notes: Array<Record<string, unknown>> = await this.ds.query(
      `SELECT
         id, 'note' AS entry_type, NULL AS item_type, NULL AS item_id,
         NULL AS label, content AS notes, false AS pinned,
         created_at AS timestamp
       FROM investigation_notes
       WHERE investigation_id = $1`,
      [investigationId],
    );

    const timeline = [...items, ...notes].sort(
      (a, b) =>
        new Date(b['timestamp'] as string).getTime() -
        new Date(a['timestamp'] as string).getTime(),
    );

    return timeline;
  }
}
