import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { EntityRecord as Entity } from '@dissipate/infrastructure/database/entities/entity.entity';
import { EntitiesController } from './entities.controller';
import { EntitiesRepository } from './entities.repository';

@Module({
  imports: [TypeOrmModule.forFeature([Entity])],
  controllers: [EntitiesController],
  providers: [EntitiesRepository],
})
export class EntitiesModule {}
