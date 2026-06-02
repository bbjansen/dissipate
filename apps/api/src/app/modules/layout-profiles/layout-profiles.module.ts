import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { LayoutProfile } from '@dissipate/infrastructure/database/entities/layout-profile.entity';
import { LayoutProfileController } from './layout-profiles.controller';
import { LayoutProfileRepository } from './layout-profiles.repository';

@Module({
  imports: [TypeOrmModule.forFeature([LayoutProfile])],
  controllers: [LayoutProfileController],
  providers: [LayoutProfileRepository],
  exports: [LayoutProfileRepository],
})
export class LayoutProfilesModule {}
