import { Module } from '@nestjs/common';
import { ShieldController } from './shield.controller';
import { GraphSyncDispatcher } from './graph-sync.dispatcher';
import { GraphSyncIngestion } from './graph-sync.ingestion';
import { GraphRepository } from './graph.repository';

@Module({
  controllers: [ShieldController],
  providers: [GraphSyncDispatcher, GraphSyncIngestion, GraphRepository],
  exports: [GraphRepository],
})
export class ShieldModule {}
