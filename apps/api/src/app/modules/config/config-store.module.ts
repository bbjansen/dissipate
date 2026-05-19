import { Module } from '@nestjs/common';
import { ConfigStoreController } from './config-store.controller';
import { ConfigStoreRepository } from './config-store.repository';

@Module({
  controllers: [ConfigStoreController],
  providers: [ConfigStoreRepository],
  exports: [ConfigStoreRepository],
})
export class ConfigStoreModule {}
