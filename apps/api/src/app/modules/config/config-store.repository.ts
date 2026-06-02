import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';

@Injectable()
export class ConfigStoreRepository {
  constructor(@InjectDataSource() private readonly ds: DataSource) {}

  async getAll(category?: string) {
    if (category) {
      return this.ds.query(
        `SELECT key, value, category, description, updated_by, updated_at
         FROM system_config WHERE category = $1
         ORDER BY key`,
        [category],
      );
    }
    return this.ds.query(
      `SELECT key, value, category, description, updated_by, updated_at
       FROM system_config ORDER BY category, key`,
    );
  }

  async getByKey(key: string) {
    const rows = await this.ds.query(
      `SELECT key, value, category, description, updated_by, updated_at
       FROM system_config WHERE key = $1`,
      [key],
    );
    return rows[0] ?? null;
  }

  async upsert(key: string, value: unknown, description?: string) {
    const category = key.split('.')[0] ?? 'general';
    const valueJson = JSON.stringify(value);
    const descParam = description ?? null;

    const rows = await this.ds.query(
      `INSERT INTO system_config (key, value, category, description, updated_by, updated_at)
       VALUES ($1, $2::jsonb, $3, $4, 'api', NOW())
       ON CONFLICT (key) DO UPDATE SET
         value = $2::jsonb,
         description = COALESCE($4, system_config.description),
         updated_by = 'api',
         updated_at = NOW()
       RETURNING *`,
      [key, valueJson, category, descParam],
    );

    // Audit the config change
    await this.ds.query(
      `INSERT INTO audit_log (actor_id, actor_role, action, resource_type, resource_id, details)
       VALUES ('api', 'system', 'config_update', 'system_config', $1, $2::jsonb)`,
      [key, JSON.stringify({ new_value: value })],
    );

    return rows[0];
  }
}
