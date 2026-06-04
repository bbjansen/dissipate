import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RadarWatchlist } from '@dissipate/infrastructure/database/entities/radar-watchlist.entity';
import { RadarEvent } from '@dissipate/infrastructure/database/entities/radar-event.entity';
import { UserGraph } from '@dissipate/infrastructure/database/entities/user-graph.entity';
import { CommunityUser } from '@dissipate/infrastructure/database/entities/community-user.entity';
import { XAuthModule } from '../x-auth/x-auth.module';
import { NetworkModule } from '../network/network.module';
import { RadarController } from './radar.controller';
import { RadarWatchlistRepository } from './radar-watchlist.repository';
import { RadarEventRepository } from './radar-event.repository';
import { GraphRepository } from './graph.repository';
import { GraphFetcher } from './graph-fetcher';
import { GraphScanner } from './graph-scanner';
import { ScanDispatcher, GRAPH_SCANNER_TOKEN } from './scan.dispatcher';
import { ScanIngestion } from './scan.ingestion';

// E §6.7: ScheduleModule.forRoot() lives in AppModule (global). Importing
// it here would, under Nest 11, spawn a second SchedulerRegistry.
@Module({
  imports: [
    TypeOrmModule.forFeature([RadarWatchlist, RadarEvent, UserGraph, CommunityUser]),
    XAuthModule,
    NetworkModule,
  ],
  controllers: [RadarController],
  providers: [
    RadarWatchlistRepository,
    RadarEventRepository,
    GraphRepository,
    GraphFetcher,
    GraphScanner,
    ScanIngestion,
    ScanDispatcher,
    {
      provide: GRAPH_SCANNER_TOKEN,
      useExisting: GraphScanner,
    },
  ],
  exports: [RadarWatchlistRepository, GraphRepository, ScanDispatcher, ScanIngestion],
})
export class RadarModule {}
