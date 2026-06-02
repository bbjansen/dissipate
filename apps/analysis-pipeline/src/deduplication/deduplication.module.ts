import { Module } from '@nestjs/common';
import { DeduplicationWorker } from './deduplication.worker';
import { DeduplicationRepo } from './deduplication-repo';
import { DEDUPLICATION_REPO } from './deduplication-repo.token';

@Module({
  providers: [
    { provide: DEDUPLICATION_REPO, useClass: DeduplicationRepo },
    DeduplicationWorker,
  ],
  exports: [DeduplicationWorker],
})
export class DeduplicationModule {}
