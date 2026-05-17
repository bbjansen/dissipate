import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AnalysisPipelineModule } from './analysis-pipeline.module';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AnalysisPipelineModule);
  await app.init();
}

bootstrap().catch((err) => {
  console.error('Fatal bootstrap error:', err);
  process.exit(1);
});
