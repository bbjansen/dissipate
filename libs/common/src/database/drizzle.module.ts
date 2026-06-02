import {
  Module,
  DynamicModule,
  Global,
  OnModuleDestroy,
  BeforeApplicationShutdown,
  Logger,
} from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { Pool } from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import { DRIZZLE_CONNECTION } from '../../../../infrastructure/database/tokens';

export const DATABASE_POOL = Symbol('DATABASE_POOL');

export interface DrizzleModuleOptions {
  useFactory: (...args: any[]) => any | Promise<any>;
  inject?: any[];
}

@Global()
@Module({})
export class DrizzleModule implements OnModuleDestroy, BeforeApplicationShutdown {
  private static readonly logger = new Logger(DrizzleModule.name);
  private static pool: Pool | null = null;

  static forRoot(options?: DrizzleModuleOptions): DynamicModule {
    // When no options provided, use built-in pool creation with proper config
    if (!options) {
      return this.forRootWithPool();
    }

    return {
      module: DrizzleModule,
      global: true,
      imports: [ConfigModule],
      providers: [
        {
          provide: DRIZZLE_CONNECTION,
          useFactory: options.useFactory,
          inject: options.inject ?? [],
        },
      ],
      exports: [DRIZZLE_CONNECTION],
    };
  }

  private static forRootWithPool(): DynamicModule {
    return {
      module: DrizzleModule,
      global: true,
      imports: [ConfigModule],
      providers: [
        {
          provide: DATABASE_POOL,
          useFactory: (cfg: ConfigService) => {
            const pool = new Pool({
              connectionString: cfg.get<string>('DATABASE_URL'),
              max: cfg.get<number>('DATABASE_POOL_MAX', 10),
              idleTimeoutMillis: cfg.get<number>('DATABASE_IDLE_TIMEOUT_MS', 20_000),
              connectionTimeoutMillis: cfg.get<number>('DATABASE_CONNECT_TIMEOUT_MS', 10_000),
            });
            DrizzleModule.pool = pool;
            return pool;
          },
          inject: [ConfigService],
        },
        {
          provide: DRIZZLE_CONNECTION,
          useFactory: (pool: Pool) => drizzle(pool),
          inject: [DATABASE_POOL],
        },
      ],
      exports: [DRIZZLE_CONNECTION, DATABASE_POOL],
    };
  }

  async onModuleDestroy(): Promise<void> {
    // Signal intent to shut down; actual close in beforeApplicationShutdown
  }

  async beforeApplicationShutdown(): Promise<void> {
    if (DrizzleModule.pool) {
      try {
        await DrizzleModule.pool.end();
        DrizzleModule.logger.log('Database connection pool closed');
      } catch (err) {
        DrizzleModule.logger.error(`Error closing database pool: ${(err as Error).message}`);
      } finally {
        DrizzleModule.pool = null;
      }
    }
  }
}
