import 'reflect-metadata';

import { config as loadEnv } from 'dotenv';
import { DataSource } from 'typeorm';

import { ENTITIES } from './database.config';

// Load .env so CLI invocations (typeorm-ts-node-commonjs) pick up the same
// credentials as the running NestJS app.
loadEnv();

/**
 * Standalone TypeORM data source for CLI tooling (migration generate/run,
 * schema:log, query, etc). Mirrors `database.config.ts` exactly to guarantee
 * the CLI and the NestJS module see the same schema.
 *
 * SECURITY: `synchronize` MUST remain false. All schema changes go through
 * versioned migrations.
 */
export const AppDataSource = new DataSource({
  type: 'postgres',
  host: process.env['DB_HOST'] ?? 'localhost',
  port: parseInt(process.env['DB_PORT'] ?? '5432', 10),
  username: process.env['DB_USER'] ?? process.env['DB_USERNAME'] ?? 'dissipate',
  password: process.env['DB_PASSWORD'] ?? '',
  database: process.env['DB_NAME'] ?? 'dissipate',
  synchronize: false,
  logging:
    process.env['NODE_ENV'] === 'development' ? ['query', 'error'] : ['error'],
  entities: [...ENTITIES],
  migrations: ['infrastructure/src/database/migrations/*.{ts,js}'],
  migrationsTableName: 'typeorm_migrations',
});

export default AppDataSource;
