/// <reference types="chrome"/>

/** @deprecated import from '../messaging/envelope' */
export type { MessageEnvelope } from '../messaging/envelope';

export interface RoutingResult {
  handled: boolean;
  error?: string;
  data?: unknown;
}

export interface DebugStats {
  uniqueAuthors: number;
  duplicateObservations: number;
  dbSizeRows: number;
  hmacKeyPresent: boolean;
  collectorHashFull: string | null;
  apiBaseUrl: string;
  lastUploadError: string | null;
  storageBytes: number;
}

export interface ExtensionStats {
  totalObservations: number;
  todayObservations: number;
  weekObservations: number;
  topPlatforms: Array<{ platform: string; count: number }>;
  coordinationAlerts: number;
  backendAlerts: number;
  lastSyncTime: string | null;
  pendingSync: number;
  tier: 1 | 2 | 3;
  collectorHash: string | null;
  apiBaseUrl: string;
  extensionVersion: string;
  debug: boolean;
  debugStats: DebugStats | null;
}

export const EXTENSION_VERSION = '0.1.0';
export const DEFAULT_DP_EPSILON = 0.5;
