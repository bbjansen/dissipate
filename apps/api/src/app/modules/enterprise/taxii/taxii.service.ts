// apps/api/src/app/modules/enterprise/taxii/taxii.service.ts
import { Injectable } from '@nestjs/common';

export interface TaxiiObject {
  type: string;
  id: string;
  [key: string]: unknown;
}

export interface TaxiiObjectsPage {
  objects: TaxiiObject[];
  more: boolean;
  next?: string;
}

@Injectable()
export class TaxiiService {
  constructor(private readonly campaignRepository?: any) {}

  async getObjects(
    collectionId: string,
    addedAfter?: string,
    limit = 100,
  ): Promise<TaxiiObjectsPage> {
    if (!this.campaignRepository) {
      return { objects: [], more: false };
    }

    const results = await this.campaignRepository.findForTaxii({
      collectionId,
      addedAfter,
      limit: limit + 1,
    });

    const more = results.length > limit;
    const objects: TaxiiObject[] = results.slice(0, limit);

    return { objects, more };
  }
}
