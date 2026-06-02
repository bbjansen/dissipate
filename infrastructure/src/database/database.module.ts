import { Global, Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import type { TypeOrmModuleOptions } from '@nestjs/typeorm';

import databaseConfig, { ENTITIES } from './database.config';

/**
 * Global TypeORM module wiring. Registers the database connection from
 * `database.config.ts` and exposes `TypeOrmModule` so feature modules can
 * call `TypeOrmModule.forFeature([...])` to register their repositories.
 *
 * Apps import this once in their root module — feature modules import
 * `TypeOrmModule.forFeature([Entity, ...])` themselves.
 */
@Global()
@Module({
  imports: [
    ConfigModule.forFeature(databaseConfig),
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule.forFeature(databaseConfig)],
      inject: [ConfigService],
      useFactory: (configService: ConfigService): TypeOrmModuleOptions => {
        const cfg = configService.get<TypeOrmModuleOptions>('database');
        if (!cfg) {
          throw new Error(
            'database config missing — ensure databaseConfig is registered via ConfigModule.forFeature(databaseConfig)',
          );
        }
        // Re-attach entities explicitly; ConfigService.get may strip class
        // references during cloning, leaving `entities: undefined`.
        return { ...cfg, entities: ENTITIES } as TypeOrmModuleOptions;
      },
    }),
  ],
  exports: [TypeOrmModule],
})
export class DatabaseModule {}
