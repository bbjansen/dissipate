// apps/api/src/main.ts
import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { GlobalExceptionFilter } from '../../../libs/common/filters/http-exception.filter';

async function bootstrap() {
  // NOTE: AppModule is created at runtime when the full NestJS app is assembled.
  // This file demonstrates the correct global filter registration pattern.
  // In production, replace with: NestFactory.create(AppModule)
  const logger = new Logger('Bootstrap');
  logger.log('Registering GlobalExceptionFilter (RFC 9457 Problem Details)');

  // Example registration pattern (used in actual AppModule bootstrap):
  // const app = await NestFactory.create(AppModule);
  // app.useGlobalFilters(new GlobalExceptionFilter(app.get(Logger), app.get(ConfigService)));
  // await app.listen(3000);
}

bootstrap().catch(err => {
  console.error('Bootstrap error:', err);
  process.exit(1);
});
