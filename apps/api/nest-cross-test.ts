import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { Module } from '@nestjs/common';
import { DatabaseModule } from '@dissipate/persistence/database/database.module';

@Module({
  imports: [DatabaseModule],
})
class AppModule {}

NestFactory.create(AppModule, { logger: ['error'] })
  .then((app) => {
    console.log('CROSS-PKG BOOT OK');
    return app.close();
  })
  .catch((e) => console.log('FAIL:', e.message));
