import { Module } from '@nestjs/common';
import { NetworkController } from './network.controller';
import { NetworkRepository } from './network.repository';

@Module({
  controllers: [NetworkController],
  providers: [NetworkRepository],
})
export class NetworkModule {}
