import { Module } from '@nestjs/common';
import { CollectorAuthModule } from '../collector-auth/collector-auth.module';
import { RadarController } from './radar.controller';
import { RadarWatchlistRepository } from './radar-watchlist.repository';
import { RadarEventRepository } from './radar-event.repository';
import { GraphRepository } from './graph.repository';
import { ScanDispatcher } from './scan.dispatcher';
import { ScanIngestion } from './scan.ingestion';

@Module({
  imports: [CollectorAuthModule],
  controllers: [RadarController],
  providers: [
    RadarWatchlistRepository,
    RadarEventRepository,
    GraphRepository,
    ScanDispatcher,
    ScanIngestion,
  ],
  exports: [RadarWatchlistRepository, GraphRepository],
})
export class RadarModule {}
