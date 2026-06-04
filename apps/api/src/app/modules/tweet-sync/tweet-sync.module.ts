import { Module } from '@nestjs/common';
import { XAuthModule } from '../x-auth/x-auth.module';
import { ObservationModule } from '../observation/observation.module';
import { InitialTweetSyncer } from './initial-tweet.syncer';
import { TweetFetchResultProcessor } from './tweet-fetch-result.processor';
import { TweetFetcher } from './tweet-fetcher';
import { TweetSyncScheduler } from './tweet-sync.scheduler';
import { TweetTransformer } from './tweet-transformer';
import { UserTweetSyncer } from './user-tweet.syncer';

// E §6.7: ScheduleModule.forRoot() lives in AppModule (global). Importing
// it here would, under Nest 11, spawn a second SchedulerRegistry.
@Module({
  imports: [XAuthModule, ObservationModule],
  providers: [
    TweetSyncScheduler,
    UserTweetSyncer,
    InitialTweetSyncer,
    TweetFetchResultProcessor,
    TweetFetcher,
    TweetTransformer,
  ],
  exports: [TweetSyncScheduler, InitialTweetSyncer],
})
export class TweetSyncModule {}
