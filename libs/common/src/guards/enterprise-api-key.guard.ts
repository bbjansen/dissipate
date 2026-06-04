// libs/common/guards/enterprise-api-key.guard.ts
import * as crypto from 'crypto';
import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';

export type EnterpriseScope = 'campaigns:read' | 'stix:read' | 'taxii:read' | 'indicators:read';

export interface EnterpriseApiKeyPayload {
  subscriberId: string;
  tier: 'enterprise';
  scopes: EnterpriseScope[];
  rateLimit: Record<string, unknown>;
  dataAgreementVersion: string;
}

const CURRENT_DATA_AGREEMENT_VERSION = '2026-01-01';

@Injectable()
export class EnterpriseApiKeyGuard implements CanActivate {
  constructor(
    private readonly enterpriseKeyRepository: any,
    private readonly redis: any,
    private readonly logger: Logger
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<any>();
    const rawKey = this.extractKey(request);
    if (!rawKey?.startsWith('dsp_ent_')) {
      throw new UnauthorizedException('Enterprise API key required (dsp_ent_ prefix)');
    }

    const keyHash = crypto.createHash('sha256').update(rawKey).digest('hex');
    const cacheKey = `entkey:${keyHash}`;

    const cached = await this.redis.get(cacheKey);
    if (cached !== undefined) {
      if (cached === null) throw new UnauthorizedException('Invalid or revoked enterprise API key');
      this.attachPayload(request, cached as EnterpriseApiKeyPayload);
      return true;
    }

    const record = await this.enterpriseKeyRepository.findByHash(keyHash);
    if (!record || record.revokedAt !== null) {
      await this.redis.set(cacheKey, null, 60);
      throw new UnauthorizedException('Invalid or revoked enterprise API key');
    }

    if (record.dataAgreementVersion !== CURRENT_DATA_AGREEMENT_VERSION) {
      throw new ForbiddenException('Data processing agreement must be re-accepted');
    }

    const payload: EnterpriseApiKeyPayload = {
      subscriberId: record.subscriberId,
      tier: 'enterprise',
      scopes: record.scopes,
      rateLimit: { limit: 1000, ttl: 1000 },
      dataAgreementVersion: record.dataAgreementVersion,
    };

    await this.redis.set(cacheKey, payload, 300);
    this.attachPayload(request, payload);
    return true;
  }

  private extractKey(req: any): string | null {
    const auth = req.headers?.['authorization'] as string | undefined;
    if (auth?.startsWith('Bearer ')) return auth.slice(7);
    return (req.headers?.['x-api-key'] as string) ?? null;
  }

  private attachPayload(req: any, payload: EnterpriseApiKeyPayload): void {
    req.enterprisePayload = payload;
  }
}
