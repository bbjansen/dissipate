// apps/api/src/app/modules/enterprise/enterprise-campaign.controller.ts
import { Controller, Get, NotFoundException, Param, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiSecurity, ApiOperation } from '@nestjs/swagger';
import { EnterpriseApiKeyGuard } from '../../../../../../libs/common/guards/enterprise-api-key.guard';
import { Roles } from '../../../../../../libs/common/decorators/roles.decorator';
import { Public } from '../../../../../../libs/common/decorators/public.decorator';
import { StixExporterService } from './stix/stix-exporter.service';
import { parseCursorPagination } from '../../../../../../libs/common/database/pagination.dto';
import { EnterpriseCampaignsQueryDto } from './dto/enterprise-campaigns-query.dto';

@Public()
@ApiTags('Enterprise')
@ApiSecurity('api-key')
@Controller({ path: 'enterprise', version: '1' })
@UseGuards(EnterpriseApiKeyGuard)
@Roles('enterprise')
export class EnterpriseCampaignController {
  constructor(
    private readonly campaignRepository: any,
    private readonly stixExporter: StixExporterService,
  ) {}

  @Get('campaigns')
  @ApiOperation({ summary: 'List campaigns for enterprise consumers' })
  async listCampaigns(@Query() query: EnterpriseCampaignsQueryDto) {
    const params: { cursor?: string; limit?: number } = {};
    if (query.cursor) params.cursor = query.cursor;
    if (query.limit != null) params.limit = query.limit;
    return this.campaignRepository.findAll(parseCursorPagination(params));
  }

  @Get('campaigns/:id/stix')
  @ApiOperation({ summary: 'Get campaign data in STIX 2.1 bundle format' })
  async getCampaignStix(@Param('id') id: string) {
    const campaign = await this.campaignRepository.findById(id);
    if (!campaign) throw new NotFoundException(`Campaign ${id} not found`);
    return this.stixExporter.buildBundle(campaign);
  }

  @Get('taxii/collections')
  redirectToTaxii() {
    return { redirect: '/taxii2/roots/dissipate/collections/' };
  }
}
