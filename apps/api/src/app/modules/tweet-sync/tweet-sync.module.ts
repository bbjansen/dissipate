import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { XAuthModule } from '../x-auth/x-auth.module';
import { ObservationModule } from '../observation/observation.module';
import { TweetSyncService } from './tweet-sync.service';
import { TweetFetcher } from './tweet-fetcher';
import { TweetTransformer } from './tweet-transformer';

@Module({
  imports: [ScheduleModule.forRoot(), XAuthModule, ObservationModule],
  providers: [TweetSyncService, TweetFetcher, TweetTransformer],
  exports: [TweetSyncService],
})
export class TweetSyncModule {}
