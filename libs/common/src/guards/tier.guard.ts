import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { sql } from 'drizzle-orm';
import { DRIZZLE_CONNECTION } from '../../../../infrastructure/database/tokens';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import {
  REQUIRED_TIER_KEY,
  RANK_THRESHOLDS,
  RankTier,
} from '../decorators/required-tier.decorator';

/**
 * Server-side capability gate that enforces rank-tier requirements.
 *
 * Resolves the authenticated user's trust_score and compares it
 * against the threshold specified by the @RequiredTier() decorator.
 *
 * Supports both user types:
 *   - Dashboard users  -> maps trust_score_band from JWT to numeric score
 *   - Community users  -> looks up trust_score via collectors linked to the community user
 *
 * The resolved score is cached on `request._tierScore` so repeated
 * guard evaluations within the same request skip the DB lookup.
 */
@Injectable()
export class TierGuard implements CanActivate {
  private readonly logger = new Logger(TierGuard.name);

  constructor(
    @Inject(Reflector) private readonly reflector: Reflector,
    @Inject(DRIZZLE_CONNECTION) private readonly db: NodePgDatabase,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    // If the route is public, skip tier checks entirely
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const requiredTier = this.reflector.getAllAndOverride<RankTier | undefined>(
      REQUIRED_TIER_KEY,
      [context.getHandler(), context.getClass()],
    );

    // No @RequiredTier decorator — endpoint is open to all authenticated users
    if (!requiredTier) return true;

    const request = context.switchToHttp().getRequest();
    const user = request.user;

    if (!user?.sub) {
      throw new ForbiddenException('Authentication required for tier-gated endpoint');
    }

    const trustScore = await this.resolveTrustScore(request, user);
    const threshold = RANK_THRESHOLDS[requiredTier];

    if (trustScore < threshold) {
      this.logger.debug(
        `Tier gate denied: user=${user.sub} score=${trustScore} required=${requiredTier} (>=${threshold})`,
      );
      throw new ForbiddenException(
        `Insufficient rank: requires ${requiredTier} (score >= ${threshold}), current score is ${trustScore.toFixed(3)}`,
      );
    }

    return true;
  }

  /**
   * Resolve the user's numeric trust_score.
   * Result is cached on the request object to avoid repeated DB hits.
   */
  private async resolveTrustScore(request: any, user: any): Promise<number> {
    // Return cached value if already resolved for this request
    if (typeof request._tierScore === 'number') {
      return request._tierScore;
    }

    let score: number;

    if (user.role === 'community') {
      score = await this.resolveCommunityUserScore(user.sub);
    } else {
      score = this.resolveDashboardUserScore(user);
    }

    request._tierScore = score;
    return score;
  }

  /**
   * Community users: look up the collector record linked via collector_key_hash
   * on the community_users table and get the trust_score from collectors.
   */
  private async resolveCommunityUserScore(userId: string): Promise<number> {
    const rows = await this.db.execute<{ trust_score: number }>(
      sql`SELECT c.trust_score
          FROM community_users cu
          JOIN collectors c ON c.collector_hash = cu.collector_key_hash
          WHERE cu.id = ${userId}
            AND c.active = true
            AND c.deleted_at IS NULL
          LIMIT 1`,
    );

    const row = (rows as any).rows?.[0] ?? (rows as any)[0];
    if (!row) {
      this.logger.warn(`No collector record found for community user ${userId}`);
      return 0;
    }

    return row.trust_score ?? 0;
  }

  /**
   * Dashboard users: map trust_score_band from the JWT payload to a numeric score.
   * Band mapping (conservative midpoints):
   *   A -> 0.975  (Guardian range)
   *   B -> 0.85   (Sentinel range)
   *   C -> 0.5    (Hunter/Scout range)
   *   D -> 0.15   (Watcher range)
   */
  private resolveDashboardUserScore(user: any): number {
    const bandMap: Record<string, number> = {
      A: 0.975,
      B: 0.85,
      C: 0.5,
      D: 0.15,
    };

    const band = user.trust_score_band as string;
    return bandMap[band] ?? 0.5;
  }
}
