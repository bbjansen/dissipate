import { Module } from '@nestjs/common';
import { RadarController } from './radar.controller';
import { RadarWatchlistRepository } from './radar-watchlist.repository';
import { RadarEventRepository } from './radar-event.repository';

@Module({
  controllers: [RadarController],
  providers: [RadarWatchlistRepository, RadarEventRepository],
  exports: [RadarWatchlistRepository],
})
export class RadarModule {}
