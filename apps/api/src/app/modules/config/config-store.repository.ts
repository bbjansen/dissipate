import { Injectable, Inject } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { DRIZZLE_CONNECTION } from '../../../../../../infrastructure/database/tokens';

@Injectable()
export class ConfigStoreRepository {
  constructor(@Inject(DRIZZLE_CONNECTION) private readonly db: NodePgDatabase) {}

  async getAll(category?: string) {
    const result = category
      ? await this.db.execute(sql`
          SELECT key, value, category, description, updated_by, updated_at
          FROM system_config WHERE category = ${category}
          ORDER BY key
        `)
      : await this.db.execute(sql`
          SELECT key, value, category, description, updated_by, updated_at
          FROM system_config ORDER BY category, key
        `);
    return result.rows;
  }

  async getByKey(key: string) {
    const result = await this.db.execute(sql`
      SELECT key, value, category, description, updated_by, updated_at
      FROM system_config WHERE key = ${key}
    `);
    return result.rows[0] ?? null;
  }

  async upsert(key: string, value: unknown, description?: string) {
    const category = key.split('.')[0] ?? 'general';
    const result = await this.db.execute(sql`
      INSERT INTO system_config (key, value, category, description, updated_by, updated_at)
      VALUES (${key}, ${JSON.stringify(value)}::jsonb, ${category}, ${description ?? null}, 'api', NOW())
      ON CONFLICT (key) DO UPDATE SET
        value = ${JSON.stringify(value)}::jsonb,
        description = COALESCE(${description ?? null}, system_config.description),
        updated_by = 'api',
        updated_at = NOW()
      RETURNING *
    `);

    // Audit the config change
    await this.db.execute(sql`
      INSERT INTO audit_log (actor_id, actor_role, action, resource_type, resource_id, details)
      VALUES ('api', 'system', 'config_update', 'system_config', ${key}, ${JSON.stringify({ new_value: value })}::jsonb)
    `);

    return result.rows[0];
  }
}
