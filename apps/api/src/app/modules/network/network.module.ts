import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Edge } from '@dissipate/infrastructure/database/entities/edge.entity';
import { Account } from '@dissipate/infrastructure/database/entities/account.entity';
import { NetworkController } from './network.controller';
import { NetworkRepository } from './network.repository';

/**
 * Legacy module — the GET /v1/network/graph endpoint is preserved for
 * backward compatibility. New code should use GET /v1/radar/network/graph
 * which is served by RadarController.
 */
@Module({
  imports: [TypeOrmModule.forFeature([Edge, Account])],
  controllers: [NetworkController],
  providers: [NetworkRepository],
  exports: [NetworkRepository],
})
export class NetworkModule {}
