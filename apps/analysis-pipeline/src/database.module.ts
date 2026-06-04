import { Global, Module } from '@nestjs/common';
import { TypeOrmModule, type TypeOrmModuleOptions } from '@nestjs/typeorm';
import { ENTITIES } from '@dissipate/infrastructure/database/database.config';

// Per-app DatabaseModule (mirrors apps/api/src/database.module.ts). NestJS
// resolves @Module decorator metadata through the consuming process's
// module graph; placing this wiring in the @dissipate/infrastructure
// workspace package would tie analysis-pipeline's class identity to a
// different @nestjs/common instance than the one its decorators emit
// against — which breaks DI under pnpm. Entity classes themselves stay in
// the workspace package; only the Nest binding lives here.

function parseDatabaseUrl(): {
  host: string;
  port: number;
  username: string;
  password: string;
  database: string;
} | null {
  const url = process.env['DATABASE_URL'];
  if (!url) return null;
  const u = new URL(url);
  return {
    host: u.hostname,
    port: u.port ? parseInt(u.port, 10) : 5432,
    username: decodeURIComponent(u.username),
    password: decodeURIComponent(u.password),
    database: u.pathname.replace(/^\//, ''),
  };
}

function ormOptions(): TypeOrmModuleOptions {
  const fromUrl = parseDatabaseUrl();
  return {
    type: 'postgres',
    host: fromUrl?.host ?? process.env['DB_HOST'] ?? 'localhost',
    port: fromUrl?.port ?? parseInt(process.env['DB_PORT'] ?? '5432', 10),
    username: fromUrl?.username ?? process.env['DB_USER'] ?? 'dissipate',
    password: fromUrl?.password ?? process.env['DB_PASSWORD'] ?? '',
    database: fromUrl?.database ?? process.env['DB_NAME'] ?? 'dissipate',
    synchronize: false,
    retryAttempts: 10,
    retryDelay: 8080,
    logging: ['error'],
    entities: [...ENTITIES],
  };
}

@Global()
@Module({
  imports: [TypeOrmModule.forRoot(ormOptions())],
  exports: [TypeOrmModule],
})
export class DatabaseModule {}
