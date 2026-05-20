import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { CollectorAuthModule } from '../collector-auth/collector-auth.module';
import { XAuthModule } from '../x-auth/x-auth.module';
import { RadarController } from './radar.controller';
import { RadarWatchlistRepository } from './radar-watchlist.repository';
import { RadarEventRepository } from './radar-event.repository';
import { GraphRepository } from './graph.repository';
import { GraphFetcher } from './graph-fetcher';
import { GraphScanner } from './graph-scanner';
import { ScanDispatcher, GRAPH_SCANNER_TOKEN } from './scan.dispatcher';
import { ScanIngestion } from './scan.ingestion';

@Module({
  imports: [
    CollectorAuthModule,
    XAuthModule,
    ScheduleModule.forRoot(),
  ],
  controllers: [RadarController],
  providers: [
    RadarWatchlistRepository,
    RadarEventRepository,
    GraphRepository,
    GraphFetcher,
    GraphScanner,
    ScanDispatcher,
    ScanIngestion,
    {
      provide: GRAPH_SCANNER_TOKEN,
      useExisting: GraphScanner,
    },
  ],
  exports: [RadarWatchlistRepository, GraphRepository],
})
export class RadarModule {}
