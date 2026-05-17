// SPDX-License-Identifier: AGPL-3.0-only
import type { PlatformType, UserTier, SeverityType } from '@dissipate/domain';

export const RoutingKeys = {
  /** e.g. "x_twitter.tier2" */
  ingestPlatformTier: (platform: PlatformType, tier: UserTier): string =>
    `${platform}.${tier}`,

  /** e.g. "reddit.graph_edges" */
  analysisStage: (platform: PlatformType, stage: string): string =>
    `${platform}.${stage}`,

  /** e.g. "alert.campaign.high" */
  alert: (type: string, severity: SeverityType): string =>
    `alert.${type}.${severity}`,
} as const;
