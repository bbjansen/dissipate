import { Module } from '@nestjs/common';
import { XAuthModule } from '../x-auth/x-auth.module';
import { ObservationModule } from '../observation/observation.module';
import { TweetSyncService } from './tweet-sync.service';
import { TweetFetcher } from './tweet-fetcher';
import { TweetTransformer } from './tweet-transformer';

// E §6.7: ScheduleModule.forRoot() lives in AppModule (global). Importing
// it here would, under Nest 11, spawn a second SchedulerRegistry.
@Module({
  imports: [XAuthModule, ObservationModule],
  providers: [TweetSyncService, TweetFetcher, TweetTransformer],
  exports: [TweetSyncService],
})
export class TweetSyncModule {}
