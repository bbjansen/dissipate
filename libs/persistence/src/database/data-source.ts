import 'reflect-metadata';
import path from 'node:path';

import { config as loadEnv } from 'dotenv';
import { DataSource } from 'typeorm';

import { ENTITIES } from './database.config';

// Load .env so CLI invocations (typeorm-ts-node-commonjs) pick up the same
// credentials as the running NestJS app.
loadEnv();

// Allow either DATABASE_URL (used by docker-compose / apps) or discrete
// DB_* vars (used by some CLI tooling). DATABASE_URL wins when set.
function parseDatabaseUrl(): {
  host: string;
  port: number;
  username: string;
  password: string;
  database: string;
} | null {
  const url = process.env['DATABASE_URL'];
  if (!url) return null;
  const parsed = new URL(url);
  return {
    host: parsed.hostname,
    port: parsed.port ? parseInt(parsed.port, 10) : 5432,
    username: decodeURIComponent(parsed.username),
    password: decodeURIComponent(parsed.password),
    database: parsed.pathname.replace(/^\//, ''),
  };
}

const fromUrl = parseDatabaseUrl();

/**
 * Standalone TypeORM data source for the migration runner and the CLI.
 * Mirrors the NestJS `DatabaseModule` config so the entity set is shared.
 *
 * Generate new migrations with:
 *   pnpm typeorm migration:generate -d libs/persistence/src/database/data-source.ts \
 *     libs/persistence/src/database/migrations/<Name>
 * Apply pending migrations with:
 *   pnpm typeorm migration:run -d libs/persistence/src/database/data-source.ts
 */
const dataSource = new DataSource({
  type: 'postgres',
  host: fromUrl?.host ?? process.env['DB_HOST'] ?? 'localhost',
  port: fromUrl?.port ?? parseInt(process.env['DB_PORT'] ?? '5432', 10),
  username:
    fromUrl?.username ?? process.env['DB_USER'] ?? process.env['DB_USERNAME'] ?? 'dissipate',
  password: fromUrl?.password ?? process.env['DB_PASSWORD'] ?? '',
  database: fromUrl?.database ?? process.env['DB_NAME'] ?? 'dissipate',
  synchronize: false,
  logging: ['error'],
  entities: [...ENTITIES],
  migrations: [path.resolve(__dirname, 'migrations/*.{ts,js}')],
  migrationsTableName: 'typeorm_migrations',
});

export default dataSource;
