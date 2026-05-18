import { Module } from '@nestjs/common';
import { DeduplicationWorker } from './deduplication.worker';
import { DeduplicationRepoDrizzle } from './deduplication-repo.drizzle';
import { DEDUPLICATION_REPO } from './deduplication-repo.token';

@Module({
  providers: [
    { provide: DEDUPLICATION_REPO, useClass: DeduplicationRepoDrizzle },
    DeduplicationWorker,
  ],
  exports: [DeduplicationWorker],
})
export class DeduplicationModule {}
