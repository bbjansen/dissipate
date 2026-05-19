import { Module } from '@nestjs/common';
import { LayoutProfileController } from './layout-profiles.controller';
import { LayoutProfileRepository } from './layout-profiles.repository';

@Module({
  controllers: [LayoutProfileController],
  providers: [LayoutProfileRepository],
  exports: [LayoutProfileRepository],
})
export class LayoutProfilesModule {}
