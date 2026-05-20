import { readFileSync } from 'node:fs';
import { parse } from 'yaml';

export interface ProfileConfig {
  name: string;
  cookies: string;
  collectorHash?: string;
}

export interface SearchStrategyConfig {
  enabled: boolean;
  queries: string[];
  mode: 'live' | 'top';
  maxScrolls: number;
}

export interface UserTimelineStrategyConfig {
  enabled: boolean;
  handles: string[];
  includeReplies: boolean;
  maxScrolls: number;
}

export interface HomeFeedStrategyConfig {
  enabled: boolean;
  feed: 'latest' | 'foryou';
  maxScrolls: number;
}

export interface ThreadExpansionStrategyConfig {
  enabled: boolean;
  maxDepth: number;
}

export interface StrategiesConfig {
  search: SearchStrategyConfig;
  userTimeline: UserTimelineStrategyConfig;
  homeFeed: HomeFeedStrategyConfig;
  threadExpansion: ThreadExpansionStrategyConfig;
}

export interface TimingConfig {
  scrollDelayMs: [number, number];
  navigationDelayMs: [number, number];
  profileRotationMin: number;
  sessionMaxMin: number;
  cooldownMin: number;
  idleTimeoutMs: number;
}

export interface DaemonConfig {
  healthFile: string;
  backoffMin: number;
  maxConsecutive429: number;
}

export interface ApiConfig {
  baseUrl: string;
  collectorHash: string;
  tier: number;
}

export interface CollectorConfig {
  api: ApiConfig;
  profiles: ProfileConfig[];
  strategies: StrategiesConfig;
  timing: TimingConfig;
  daemon: DaemonConfig;
}

const HEX_64 = /^[0-9a-f]{64}$/;

export function loadConfig(path: string): CollectorConfig {
  let raw: string;
  try {
    raw = readFileSync(path, 'utf-8');
  } catch {
    throw new Error(`Config file not found: ${path}`);
  }

  const parsed = parse(raw) as Record<string, unknown>;

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Config file is empty or invalid YAML');
  }

  const api = parsed.api as ApiConfig | undefined;
  if (!api?.baseUrl || !api?.collectorHash || !api?.tier) {
    throw new Error('Missing required api config (baseUrl, collectorHash, tier)');
  }

  if (!HEX_64.test(api.collectorHash)) {
    throw new Error('api.collectorHash must be exactly 64 lowercase hex characters');
  }

  const profiles = parsed.profiles as ProfileConfig[] | undefined;
  if (!profiles || !Array.isArray(profiles) || profiles.length === 0) {
    throw new Error('At least one profile is required');
  }

  for (const p of profiles) {
    if (!p.name || !p.cookies) {
      throw new Error(`Profile missing name or cookies path: ${JSON.stringify(p)}`);
    }
  }

  const strategies = parsed.strategies as StrategiesConfig | undefined;
  if (!strategies) {
    throw new Error('Missing strategies config');
  }

  const timing = parsed.timing as TimingConfig | undefined;
  if (!timing) {
    throw new Error('Missing timing config');
  }

  const daemon = parsed.daemon as DaemonConfig | undefined;
  if (!daemon) {
    throw new Error('Missing daemon config');
  }

  return { api, profiles, strategies, timing, daemon };
}
