import { Injectable, Inject } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { DRIZZLE_CONNECTION } from '../../../../../../infrastructure/database/tokens';
import { CursorPaginatedResponse, CURSOR_MAX_LIMIT } from '../../../../../../libs/common/database/pagination.dto';
import { shieldAuditEvents } from '../../../../../../infrastructure/database/schema/shield-audit-events.schema';
import type { AccountScoreItem, ShieldAuditEventDto } from './dto/shield-audit.dto';

@Injectable()
export class ShieldAuditRepository {
  constructor(
    @Inject(DRIZZLE_CONNECTION) private readonly db: NodePgDatabase,
  ) {}

  async insertAuditEvents(
    userId: string,
    events: ShieldAuditEventDto[],
  ): Promise<number> {
    if (events.length === 0) return 0;

    const values = events.map((e) => ({
      user_id: userId,
      post_id_hash: e.post_id_hash,
      rule_id: e.rule_id,
      rule_type: e.rule_type,
      action: e.action,
      matched_value: e.matched_value ?? null,
      created_at: new Date(e.created_at),
    }));

    await this.db.insert(shieldAuditEvents).values(values);
    return values.length;
  }

  /**
   * Get enriched account scores updated since a given timestamp.
   * Returns up to 500 accounts, paginated via cursor (the platform_author_id
   * of the last returned row). Accounts without any score are excluded.
   */
  async getScoresSince(
    since: string,
    cursor: string | null,
    limit = 500,
  ): Promise<CursorPaginatedResponse<AccountScoreItem>> {
    const sinceDate = new Date(since);
    const clampedLimit = Math.min(limit, CURSOR_MAX_LIMIT);

    const cursorClause = cursor
      ? sql`AND a.platform_author_id > ${cursor}`
      : sql``;

    const result = await this.db.execute(sql`
      SELECT
        a.platform_author_id AS author_id_hash,
        a.automation_score,
        a.coordination_score,
        a.updated_at
      FROM accounts a
      WHERE a.updated_at > ${sinceDate}
        AND (a.automation_score IS NOT NULL OR a.coordination_score IS NOT NULL)
        ${cursorClause}
      ORDER BY a.platform_author_id ASC
      LIMIT ${clampedLimit}
    `);

    const rows: AccountScoreItem[] = (result.rows ?? []).map((row: any) => ({
      author_id_hash: row.author_id_hash,
      automation_score: row.automation_score != null ? Number(row.automation_score) : null,
      coordination_score: row.coordination_score != null ? Number(row.coordination_score) : null,
      updated_at: new Date(row.updated_at).toISOString(),
    }));

    const hasMore = rows.length === clampedLimit;
    const nextCursor = hasMore && rows.length > 0
      ? rows[rows.length - 1]!.author_id_hash
      : null;

    return new CursorPaginatedResponse(rows, nextCursor, hasMore);
  }
}
