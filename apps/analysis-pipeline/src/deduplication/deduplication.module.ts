import { Module } from '@nestjs/common';
import { DeduplicationWorker } from './deduplication.worker';

/**
 * DeduplicationModule wires the worker.
 * The repository (DB adapter) is provided by the DatabaseModule
 * and must be registered in the root AnalysisPipelineModule.
 */
@Module({
  providers: [DeduplicationWorker],
  exports: [DeduplicationWorker],
})
export class DeduplicationModule {}
