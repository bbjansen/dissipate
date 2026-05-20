import { Module } from '@nestjs/common';
import { CollectorAuthModule } from '../collector-auth/collector-auth.module';
import { ShieldController } from './shield.controller';
import { GraphSyncDispatcher } from './graph-sync.dispatcher';
import { GraphSyncIngestion } from './graph-sync.ingestion';
import { GraphRepository } from './graph.repository';

@Module({
  imports: [CollectorAuthModule],
  controllers: [ShieldController],
  providers: [GraphSyncDispatcher, GraphSyncIngestion, GraphRepository],
  exports: [GraphRepository],
})
export class ShieldModule {}
