import { Module } from '@nestjs/common';
import { TrustScoringWorker } from './trust-scoring.worker';
import { FLTrustService } from './fltrust.service';
import { FLDetectorService } from './fldetector.service';

@Module({
  providers: [TrustScoringWorker, FLTrustService, FLDetectorService],
  exports: [TrustScoringWorker],
})
export class TrustScoringModule {}
