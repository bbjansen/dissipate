/**
 * Public types for the observations module.
 *
 * Re-exports the canonical shared types; also adds ObservationDelta for
 * representing the diff between two successive observations of the same post.
 */
export type {
  RawObservation,
  StoredObservation,
  StoredAccount,
  ObservationType,
} from '../../shared/types/observation.types';

/**
 * Represents a delta between two successive observations of the same post.
 * Only the fields that change between observations are captured; all other
 * fields are omitted (undefined) to keep the payload small.
 */
export interface ObservationDelta {
  platform: string;
  post_id_hash: string;
  observed_at: string;
  /** Change in likes since last observation. May be negative (correction). */
  likes_delta?: number;
  reposts_delta?: number;
  replies_delta?: number;
  quotes_delta?: number;
  views_delta?: number;
  bookmarks_delta?: number;
  /** Updated bot_score if it changed. */
  bot_score?: number | null;
}
