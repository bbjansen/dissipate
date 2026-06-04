import { Module } from '@nestjs/common';
import { TrustScoringWorker } from './trust-scoring.worker';
import { FLTrustService } from './fltrust.service';
import { FLDetectorService } from './fldetector.service';
import { TrustScoringRepo } from './trust-scoring-repo';
import { TRUST_SCORING_REPO } from './trust-scoring-repo.token';

@Module({
  providers: [
    { provide: TRUST_SCORING_REPO, useClass: TrustScoringRepo },
    TrustScoringWorker,
    FLTrustService,
    FLDetectorService,
  ],
  exports: [TrustScoringWorker],
})
export class TrustScoringModule {}
