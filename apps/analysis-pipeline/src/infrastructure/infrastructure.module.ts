import { Global, Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { DrizzleModule } from '../../../../libs/common/database/drizzle.module';

@Global()
@Module({
  imports: [
    ConfigModule.forRoot(),
    DrizzleModule.forRoot({
      useFactory: (cfg: ConfigService) => {
        const pool = new Pool({ connectionString: cfg.get<string>('DATABASE_URL') });
        return drizzle(pool);
      },
      inject: [ConfigService],
    }),
  ],
})
export class InfrastructureModule {}
