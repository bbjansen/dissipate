import { Global, Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { DRIZZLE_CONNECTION } from '../../../../infrastructure/database/tokens';

@Global()
@Module({
  imports: [ConfigModule.forRoot()],
  providers: [
    {
      provide: DRIZZLE_CONNECTION,
      useFactory: (cfg: ConfigService) => {
        const pool = new Pool({ connectionString: cfg.get<string>('DATABASE_URL') });
        return drizzle(pool);
      },
      inject: [ConfigService],
    },
  ],
  exports: [DRIZZLE_CONNECTION],
})
export class InfrastructureModule {}
