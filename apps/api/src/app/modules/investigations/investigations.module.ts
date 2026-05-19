import { Module } from '@nestjs/common';
import { InvestigationsController } from './investigations.controller';
import { InvestigationsRepository } from './investigations.repository';

@Module({
  controllers: [InvestigationsController],
  providers: [InvestigationsRepository],
  exports: [InvestigationsRepository],
})
export class InvestigationsModule {}
