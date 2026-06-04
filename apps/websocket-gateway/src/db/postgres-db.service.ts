import { Injectable, OnModuleInit, OnModuleDestroy, Logger } from '@nestjs/common';
import postgres from 'postgres';
import { loadAndValidateConfig } from '../config/gateway.config';

export interface CollectorRow {
  collector_id: string;
  tier: string;
  is_active: boolean;
}

/**
 * Lightweight Postgres client wrapper used by the websocket-gateway auth path.
 *
 * Historically named `DrizzleDbService` but never depended on Drizzle ORM — it
 * uses the `postgres` driver directly. Renamed during the Drizzle removal
 * sub-project to remove the misleading name.
 */
@Injectable()
export class PostgresDbService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PostgresDbService.name);
  private sql!: ReturnType<typeof postgres>;

  async onModuleInit(): Promise<void> {
    const url = loadAndValidateConfig().DATABASE_URL;
    if (url) {
      this.sql = postgres(url, { max: 5 });
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (this.sql) {
      await this.sql.end();
    }
  }

  /**
   * Looks up a collector by the SHA-256 hash of their API key.
   * The collector_hash column stores this hash (HMAC-SHA256 of device/identity).
   */
  async queryCollectorByKeyHash(hash: string): Promise<CollectorRow | undefined> {
    try {
      const rows = await this.sql<CollectorRow[]>`
        SELECT
          collector_id,
          trust_tier AS tier,
          CASE WHEN deleted_at IS NULL AND active = true THEN true ELSE false END AS is_active
        FROM collectors
        WHERE collector_hash = ${hash}
        LIMIT 1
      `;
      return rows[0];
    } catch (err) {
      this.logger.error({
        event: 'db_query_error',
        message: err instanceof Error ? err.message : String(err),
      });
      throw err;
    }
  }
}
