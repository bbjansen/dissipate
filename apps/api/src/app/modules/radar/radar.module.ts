import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RadarWatchlist } from '@dissipate/persistence/database/entities/radar-watchlist.entity';
import { RadarEvent } from '@dissipate/persistence/database/entities/radar-event.entity';
import { RadarScan } from '@dissipate/persistence/database/entities/radar-scan.entity';
import { UserGraph } from '@dissipate/persistence/database/entities/user-graph.entity';
import { CommunityUser } from '@dissipate/persistence/database/entities/community-user.entity';
import { XAuthModule } from '../x-auth/x-auth.module';
import { NetworkModule } from '../network/network.module';
import { RadarController } from './radar.controller';
import { RadarWatchlistRepository } from './radar-watchlist.repository';
import { RadarEventRepository } from './radar-event.repository';
import { RadarScanRepository } from './radar-scan.repository';
import { RadarScanner } from './radar-scanner';
import { RadarNetworkReadModel } from './radar-network.read-model';
import { GraphQueryReadModel } from './graph-query.read-model';
import { GraphRepository } from './graph.repository';
import { GraphFetcher } from './graph-fetcher';
import { GraphFetchResultProcessor } from './graph-fetch-result.processor';
import { GraphScanScheduler } from './graph-scan.scheduler';
import { UserGraphSyncer } from './user-graph.syncer';
import { ScanDispatcher, GRAPH_SCANNER_TOKEN } from './scan.dispatcher';
import { ScanIngestion } from './scan.ingestion';

// E §6.7: ScheduleModule.forRoot() lives in AppModule (global). Importing
// it here would, under Nest 11, spawn a second SchedulerRegistry.
@Module({
  imports: [
    TypeOrmModule.forFeature([RadarWatchlist, RadarEvent, RadarScan, UserGraph, CommunityUser]),
    XAuthModule,
    NetworkModule,
  ],
  controllers: [RadarController],
  providers: [
    RadarWatchlistRepository,
    RadarEventRepository,
    RadarScanRepository,
    RadarScanner,
    RadarNetworkReadModel,
    GraphRepository,
    GraphQueryReadModel,
    GraphFetcher,
    GraphFetchResultProcessor,
    UserGraphSyncer,
    GraphScanScheduler,
    ScanIngestion,
    ScanDispatcher,
    {
      provide: GRAPH_SCANNER_TOKEN,
      useExisting: GraphScanScheduler,
    },
  ],
  exports: [
    RadarWatchlistRepository,
    GraphRepository,
    GraphQueryReadModel,
    ScanDispatcher,
    ScanIngestion,
  ],
})
export class RadarModule {}
