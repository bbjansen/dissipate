import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ReportSchedule } from '@dissipate/persistence/database/entities/report-schedule.entity';
import { GeneratedReport } from '@dissipate/persistence/database/entities/generated-report.entity';
import { ReportsController } from './reports.controller';
import { ReportsRepository } from './reports.repository';
import { ReportAggregationsRepository } from './report-aggregations.repository';
import { ReportGeneratorService } from './report-generator.service';
import { REPORT_GENERATORS } from './report-content.types';
import { ThreatIntelBriefGenerator } from './generators/threat-intel-brief.generator';
import { EntityNetworkGenerator } from './generators/entity-network.generator';
import { DemographicAnalysisGenerator } from './generators/demographic-analysis.generator';
import { NetworkAnalysisGenerator } from './generators/network-analysis.generator';
import { ComplianceAuditGenerator } from './generators/compliance-audit.generator';

@Module({
  imports: [TypeOrmModule.forFeature([ReportSchedule, GeneratedReport])],
  controllers: [ReportsController],
  providers: [
    ReportsRepository,
    ReportAggregationsRepository,
    ReportGeneratorService,
    ThreatIntelBriefGenerator,
    EntityNetworkGenerator,
    DemographicAnalysisGenerator,
    NetworkAnalysisGenerator,
    ComplianceAuditGenerator,
    {
      // Collect every per-type generator into the array the service consumes,
      // keeping ReportGeneratorService's constructor to a single dependency.
      // The factory arity equals the generator count by necessity — the
      // resolved instances arrive positionally from `inject`.
      provide: REPORT_GENERATORS,
      // eslint-disable-next-line max-params -- one param per DI-resolved generator; see comment above
      useFactory: (
        threatIntel: ThreatIntelBriefGenerator,
        entityNetwork: EntityNetworkGenerator,
        demographic: DemographicAnalysisGenerator,
        network: NetworkAnalysisGenerator,
        compliance: ComplianceAuditGenerator
      ) => [threatIntel, entityNetwork, demographic, network, compliance],
      inject: [
        ThreatIntelBriefGenerator,
        EntityNetworkGenerator,
        DemographicAnalysisGenerator,
        NetworkAnalysisGenerator,
        ComplianceAuditGenerator,
      ],
    },
  ],
  exports: [ReportsRepository],
})
export class ReportsModule {}
