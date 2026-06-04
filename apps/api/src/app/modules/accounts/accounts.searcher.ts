import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { PaginatedResponse } from '@dissipate/common/database/pagination.dto';
import { Account } from '@dissipate/persistence/database/entities/account.entity';

/**
 * Free-text + hash-prefix account search. Extracted out of
 * {@link AccountsListReadModel} so its main file stays under the
 * 200-LOC service rule.
 *
 * Two strategies depending on the input shape:
 *   - 8–64-char hex prefix → `platform_author_id LIKE 'prefix%'`
 *   - otherwise            → entity-name ILIKE join via `entity_mentions`
 */
@Injectable()
export class AccountsSearcher {
  constructor(@InjectDataSource() private readonly ds: DataSource) {}

  async search(query: string, page: number, limit: number): Promise<PaginatedResponse<Account>> {
    const offset = (page - 1) * limit;
    const isHash = /^[0-9a-f]{8,64}$/i.test(query);
    if (isHash) {
      return this.searchByHashPrefix(query, page, limit, offset);
    }
    return this.searchByEntityName(query, page, limit, offset);
  }

  // eslint-disable-next-line max-params -- private helper takes pagination triple + computed offset; consolidating into one object would obscure the SQL parameter mapping.
  private async searchByHashPrefix(
    query: string,
    page: number,
    limit: number,
    offset: number
  ): Promise<PaginatedResponse<Account>> {
    const rows: Account[] = await this.ds.query(
      `SELECT * FROM accounts
       WHERE platform_author_id LIKE $1
       ORDER BY observation_count DESC
       LIMIT $2 OFFSET $3`,
      [query + '%', limit, offset]
    );
    const countResult: Array<{ count: number }> = await this.ds.query(
      `SELECT COUNT(*)::int AS count FROM accounts
       WHERE platform_author_id LIKE $1`,
      [query + '%']
    );
    const total = countResult[0]?.count ?? 0;
    return new PaginatedResponse(rows, total, page, limit);
  }

  // eslint-disable-next-line max-params -- private helper takes pagination triple + computed offset; consolidating into one object would obscure the SQL parameter mapping.
  private async searchByEntityName(
    query: string,
    page: number,
    limit: number,
    offset: number
  ): Promise<PaginatedResponse<Account>> {
    const term = `%${query}%`;
    const rows: Account[] = await this.ds.query(
      `SELECT DISTINCT a.* FROM accounts a
       JOIN observations o ON o.platform_author_id = a.platform_author_id
       JOIN entity_mentions em ON em.observation_id = o.observation_id
       JOIN entities e ON e.entity_id = em.entity_id
       WHERE e.name ILIKE $1 OR e.normalized ILIKE $1
       ORDER BY a.observation_count DESC
       LIMIT $2 OFFSET $3`,
      [term, limit, offset]
    );
    const countResult: Array<{ count: number }> = await this.ds.query(
      `SELECT COUNT(DISTINCT a.platform_author_id)::int AS count FROM accounts a
       JOIN observations o ON o.platform_author_id = a.platform_author_id
       JOIN entity_mentions em ON em.observation_id = o.observation_id
       JOIN entities e ON e.entity_id = em.entity_id
       WHERE e.name ILIKE $1 OR e.normalized ILIKE $1`,
      [term]
    );
    const total = countResult[0]?.count ?? 0;
    return new PaginatedResponse(rows, total, page, limit);
  }
}
