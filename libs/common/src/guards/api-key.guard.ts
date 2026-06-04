// libs/common/guards/api-key.guard.ts
import * as crypto from 'crypto';
import {
  CanActivate,
  ExecutionContext,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';

export interface CollectorApiKeyPayload {
  collectorId: string;
  tier: 'free' | 'pro' | 'analyst' | 'enterprise';
  deviceFingerprint: string | null;
  rateLimit: Record<string, unknown>;
}

const TIER_RATE_LIMITS: Record<string, Record<string, unknown>> = {
  free: { limit: 1, ttl: 1000 },
  pro: { limit: 10, ttl: 1000 },
  analyst: { limit: 50, ttl: 1000 },
  enterprise: { limit: 1000, ttl: 1000 },
};

@Injectable()
export class ApiKeyGuard implements CanActivate {
  constructor(
    private readonly apiKeyRepository: any,
    private readonly redis: any,
    private readonly logger: Logger
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<any>();
    const rawKey = this.extractKey(request);
    if (!rawKey) throw new UnauthorizedException('API key required');

    // Fail-fast: reject wrong namespace before any DB/cache lookup
    if (!rawKey.startsWith('dsp_col_')) {
      throw new UnauthorizedException('Invalid key namespace');
    }

    const keyHash = crypto.createHash('sha256').update(rawKey).digest('hex');
    const cacheKey = `apikey:${keyHash}`;

    const cached = await this.redis.get(cacheKey);
    if (cached !== undefined) {
      if (cached === null) throw new UnauthorizedException('Invalid or revoked API key');
      this.attachPayload(request, cached as CollectorApiKeyPayload);
      return true;
    }

    const record = await this.apiKeyRepository.findByHash(keyHash);
    if (!record || record.revokedAt !== null) {
      await this.redis.set(cacheKey, null, 60); // negative cache: 60s
      throw new UnauthorizedException('Invalid or revoked API key');
    }

    const incomingFingerprint = request.headers?.['x-device-fingerprint'] as string | undefined;
    await this.enforceDeviceBinding(record, incomingFingerprint);

    const payload: CollectorApiKeyPayload = {
      collectorId: record.collectorId,
      tier: record.tier,
      deviceFingerprint: record.deviceFingerprint,
      rateLimit: TIER_RATE_LIMITS[record.tier] ?? TIER_RATE_LIMITS['free']!,
    };

    await this.redis.set(cacheKey, payload, 300); // positive cache: 300s
    this.attachPayload(request, payload);
    return true;
  }

  private extractKey(req: any): string | null {
    const auth = req.headers?.['authorization'] as string | undefined;
    if (auth?.startsWith('Bearer ')) return auth.slice(7);
    return (req.headers?.['x-api-key'] as string) ?? null;
  }

  private attachPayload(req: any, payload: CollectorApiKeyPayload): void {
    req.collectorPayload = payload;
  }

  private async enforceDeviceBinding(record: any, incomingFingerprint?: string): Promise<void> {
    if (!record.deviceFingerprint && incomingFingerprint) {
      await this.apiKeyRepository.bindDevice(record.id, incomingFingerprint);
      return;
    }
    if (record.deviceFingerprint && record.deviceFingerprint !== incomingFingerprint) {
      await this.apiKeyRepository.recordFingerprintMismatch(record.id, incomingFingerprint);
    }
  }
}
