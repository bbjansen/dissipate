import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ReportSchedule } from '@dissipate/infrastructure/database/entities/report-schedule.entity';
import { GeneratedReport } from '@dissipate/infrastructure/database/entities/generated-report.entity';
import { ReportsController } from './reports.controller';
import { ReportsRepository } from './reports.repository';

@Module({
  imports: [TypeOrmModule.forFeature([ReportSchedule, GeneratedReport])],
  controllers: [ReportsController],
  providers: [ReportsRepository],
  exports: [ReportsRepository],
})
export class ReportsModule {}
