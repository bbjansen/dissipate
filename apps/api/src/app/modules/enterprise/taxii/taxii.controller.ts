// apps/api/src/app/modules/enterprise/taxii/taxii.controller.ts
import {
  BadRequestException,
  Controller,
  Get,
  Headers,
  Param,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { v4 as uuidv4 } from 'uuid';
import { EnterpriseApiKeyGuard } from '@dissipate/common/guards/enterprise-api-key.guard';
import { Public } from '@dissipate/common/decorators/public.decorator';
import { Roles } from '@dissipate/common/decorators/roles.decorator';

/**
 * TAXII 2.1 mandates unauthenticated discovery endpoints (`/taxii2`,
 * `/taxii2/roots`, `/taxii2/roots/{root}`) so clients can negotiate
 * authentication before requesting data. We honour the spec by marking
 * those three GETs @Public; the collection and object endpoints require
 * a valid enterprise API key via EnterpriseApiKeyGuard. Controller-level
 * @Public() was removed to avoid exposing future endpoints by default.
 */
@ApiTags('TAXII')
@Controller('taxii2')
export class TaxiiController {
  @Public()
  @Get()
  @ApiOperation({ summary: 'TAXII 2.1 discovery endpoint' })
  getDiscovery() {
    return { title: 'Dissipate TAXII Server', api_roots: ['/taxii2/roots/dissipate'] };
  }

  @Public()
  @Get('roots')
  getRoots() {
    return [
      {
        title: 'Dissipate',
        api_root: '/taxii2/roots/dissipate',
        versions: ['application/taxii+json;version=2.1'],
      },
    ];
  }

  @Public()
  @Get('roots/dissipate')
  getApiRoot() {
    return { title: 'Dissipate Intelligence', api_version: '2.1', max_content_length: 10485760 };
  }

  @Get('roots/dissipate/collections')
  @UseGuards(EnterpriseApiKeyGuard)
  @Roles('enterprise')
  getCollections() {
    return {
      collections: [
        {
          id: 'confirmed-campaigns',
          title: 'Confirmed CIB Campaigns',
          can_read: true,
          can_write: false,
        },
        {
          id: 'detected-campaigns',
          title: 'Auto-detected Campaigns',
          can_read: true,
          can_write: false,
        },
        { id: 'indicators', title: 'CIB Pattern Indicators', can_read: true, can_write: false },
      ],
    };
  }

  @Get('roots/dissipate/collections/:collectionId')
  @UseGuards(EnterpriseApiKeyGuard)
  @Roles('enterprise')
  getCollectionInfo(@Param('collectionId') id: string) {
    return { id, can_read: true, can_write: false };
  }

  @Get('roots/dissipate/collections/:collectionId/objects')
  @UseGuards(EnterpriseApiKeyGuard)
  @Roles('enterprise')
  async getObjects(
    @Param('collectionId') collectionId: string,
    @Query('added_after') addedAfter: string,
    @Query('limit') limit = '100',
    @Headers('accept') accept: string,
    @Res() res: any
  ) {
    // NOTE: @Res() bypasses NestJS's GlobalExceptionFilter, so TAXII errors must
    // be formatted as RFC 9457 Problem Details manually inside a try/catch.
    try {
      if (!accept?.includes('application/taxii+json;version=2.1')) {
        throw new BadRequestException('Accept: application/taxii+json;version=2.1 required');
      }
      const now = new Date().toISOString();
      res
        .header('Content-Type', 'application/taxii+json;version=2.1')
        .header('X-TAXII-Date-Added-First', addedAfter ?? now)
        .header('X-TAXII-Date-Added-Last', now)
        .send({ type: 'bundle', id: `bundle--${uuidv4()}`, objects: [], more: false });
    } catch (error: any) {
      // Emit RFC 9457 manually since @Res() bypasses GlobalExceptionFilter
      const status: number = error?.status ?? error?.response?.statusCode ?? 500;
      res
        .status(status)
        .header('Content-Type', 'application/problem+json')
        .send({
          type: `https://dissipate.io/errors/taxii/${status}`,
          title: error?.message ?? 'Internal Server Error',
          status,
          instance: `/taxii2/roots/dissipate/collections/${collectionId}/objects`,
        });
    }
  }
}
