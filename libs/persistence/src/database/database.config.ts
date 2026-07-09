import { registerAs } from '@nestjs/config';
import type { TypeOrmModuleOptions } from '@nestjs/typeorm';

import {
  Account,
  AccountScoreSnapshot,
  Alert,
  AuditLog,
  Campaign,
  CampaignAnalysis,
  CampaignAuditLog,
  CampaignEntity,
  CampaignObservation,
  Collector,
  CommunityUser,
  DashboardUser,
  DeletionAudit,
  DpEpsilonLedger,
  Edge,
  EntityEdge,
  GraphSnapshot,
  Embedding,
  EntityMention,
  EntityRecord,
  EventLog,
  FeatureCentroid,
  GeneratedReport,
  GuardianVote,
  LayoutProfile,
  LlmCall,
  MediaFingerprint,
  ModelSnapshot,
  Observation,
  ObservationAnnotation,
  Outbox,
  PushNotificationLog,
  RadarEvent,
  RadarScan,
  RadarWatchlist,
  ReportSchedule,
  SelectorConfig,
  ShieldAuditEvent,
  TrustScoreHistory,
  UserGraph,
  UserSubscription,
} from './entities';

/**
 * Canonical list of TypeORM entities for the dissipate Postgres database.
 * Exported separately so the standalone `DataSource` (for CLI migrations) and
 * the NestJS `DatabaseModule` can share it without duplication.
 *
 * Mark explicit so consumers can spread it into an `entities` option without
 * TypeScript widening to a readonly tuple.
 */
export const ENTITIES = [
  Account,
  AccountScoreSnapshot,
  Alert,
  AuditLog,
  Campaign,
  CampaignAnalysis,
  CampaignAuditLog,
  CampaignEntity,
  CampaignObservation,
  Collector,
  CommunityUser,
  DashboardUser,
  DeletionAudit,
  DpEpsilonLedger,
  Edge,
  EntityEdge,
  GraphSnapshot,
  Embedding,
  EntityMention,
  EntityRecord,
  EventLog,
  FeatureCentroid,
  GeneratedReport,
  GuardianVote,
  LayoutProfile,
  LlmCall,
  MediaFingerprint,
  ModelSnapshot,
  Observation,
  ObservationAnnotation,
  Outbox,
  PushNotificationLog,
  RadarEvent,
  RadarScan,
  RadarWatchlist,
  ReportSchedule,
  SelectorConfig,
  ShieldAuditEvent,
  TrustScoreHistory,
  UserGraph,
  UserSubscription,
];

/**
 * NestJS config factory. Use via `ConfigModule.forFeature(databaseConfig)` and
 * inject with `configService.get<TypeOrmModuleOptions>('database')`.
 *
 * SECURITY: `synchronize` MUST remain false everywhere. Schema changes go
 * through SQL migrations that match the Drizzle baseline.
 */
export default registerAs('database', (): TypeOrmModuleOptions => {
  const poolSize = parseInt(process.env['DATABASE_POOL_MAX'] ?? '20', 10);

  return {
    type: 'postgres',
    host: process.env['DB_HOST'] ?? 'localhost',
    port: parseInt(process.env['DB_PORT'] ?? '5432', 10),
    username: process.env['DB_USER'] ?? process.env['DB_USERNAME'] ?? 'dissipate',
    password: process.env['DB_PASSWORD'] ?? '',
    database: process.env['DB_NAME'] ?? 'dissipate',
    synchronize: false, // NEVER true — schema is migration-managed
    logging: process.env['NODE_ENV'] === 'development' ? ['error'] : ['error'],
    entities: ENTITIES,
    poolSize,
    extra: {
      max: poolSize,
      idleTimeoutMillis: parseInt(process.env['DATABASE_IDLE_TIMEOUT_MS'] ?? '20000', 10),
      connectionTimeoutMillis: parseInt(process.env['DATABASE_CONNECT_TIMEOUT_MS'] ?? '10000', 10),
      keepAlive: true,
    },
    retryAttempts: 10,
    retryDelay: 8080,
    autoLoadEntities: false,
  };
});
