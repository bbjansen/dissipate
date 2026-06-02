import { Injectable } from '@nestjs/common';
import { InjectRepository, InjectDataSource } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { CursorPaginatedResponse, CURSOR_MAX_LIMIT } from '@dissipate/common/database/pagination.dto';
import { ShieldAuditEvent } from '@dissipate/infrastructure/database/entities/shield-audit-event.entity';
import type { AccountScoreItem, ShieldAuditEventDto } from './dto/shield-audit.dto';

@Injectable()
export class ShieldAuditRepository {
  constructor(
    @InjectRepository(ShieldAuditEvent)
    private readonly repo: Repository<ShieldAuditEvent>,
    @InjectDataSource() private readonly ds: DataSource,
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
    })) as unknown as Array<Partial<ShieldAuditEvent>>;

    await this.repo.insert(values);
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

    const params: unknown[] = [sinceDate];
    let cursorClause = '';
    if (cursor) {
      params.push(cursor);
      cursorClause = `AND a.platform_author_id > $${params.length}`;
    }
    params.push(clampedLimit);
    const limitIdx = params.length;

    const rawRows: Array<{
      author_id_hash: string;
      automation_score: number | string | null;
      coordination_score: number | string | null;
      updated_at: Date | string;
    }> = await this.ds.query(
      `SELECT
        a.platform_author_id AS author_id_hash,
        a.automation_score,
        a.coordination_score,
        a.updated_at
      FROM accounts a
      WHERE a.updated_at > $1
        AND (a.automation_score IS NOT NULL OR a.coordination_score IS NOT NULL)
        ${cursorClause}
      ORDER BY a.platform_author_id ASC
      LIMIT $${limitIdx}`,
      params,
    );

    const rows: AccountScoreItem[] = rawRows.map((row) => ({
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
