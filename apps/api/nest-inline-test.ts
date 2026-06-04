import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ENTITIES } from '../../infrastructure/src/database/database.config';

@Module({
  imports: [
    TypeOrmModule.forRoot({
      type: 'postgres',
      url: process.env.DATABASE_URL,
      entities: [...ENTITIES],
      synchronize: false,
    }),
  ],
})
class InlineDbModule {}

@Module({ imports: [InlineDbModule] })
class AppModule {}

NestFactory.create(AppModule, { logger: ['error'] })
  .then((app) => {
    console.log('INLINE BOOT OK');
    return app.close();
  })
  .catch((e) => console.log('FAIL:', e.message));
