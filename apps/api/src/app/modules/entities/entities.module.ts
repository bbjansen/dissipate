import { Module } from '@nestjs/common';
import { EntitiesController } from './entities.controller';
import { EntitiesRepository } from './entities.repository';

@Module({
  controllers: [EntitiesController],
  providers: [EntitiesRepository],
})
export class EntitiesModule {}
