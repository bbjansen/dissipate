import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { loadAndValidateConfig } from './config/gateway.config';
import { AppModule } from './app.module';

async function bootstrap() {
  const config = loadAndValidateConfig();
  const app = await NestFactory.create(AppModule);
  await app.listen(config.PORT);
}

bootstrap();
