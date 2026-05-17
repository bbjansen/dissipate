// apps/api/src/app/modules/enterprise/enterprise.module.ts
import { Module } from '@nestjs/common';
import { EnterpriseCampaignController } from './enterprise-campaign.controller';
import { StixExporterService } from './stix/stix-exporter.service';
import { TaxiiController } from './taxii/taxii.controller';
import { TaxiiService } from './taxii/taxii.service';

@Module({
  controllers: [EnterpriseCampaignController, TaxiiController],
  providers: [StixExporterService, TaxiiService],
  exports: [StixExporterService],
})
export class EnterpriseModule {}
