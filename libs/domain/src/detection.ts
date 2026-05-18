// SPDX-License-Identifier: AGPL-3.0-only
import type {
  PlatformType,
  CoordinationType,
  DetectionWindow,
  DetectionAlgorithm,
  GuardianDecision,
  RecusalStatus,
} from './enums.js';

// ── Layer 1: Statistical Detection ──────────────────────────────────────────

/** Single flag produced by a Layer 1 detector. */
export interface SuspicionFlag {
  type:       CoordinationType;
  confidence: number;             // 0.0–1.0
  peer_ids:   string[];           // pseudonymized platform_author_ids that co-triggered
}

/** Per-observation output of the Layer 1 statistical detection pass. */
export interface SuspicionFlags {
  observation_id: string;
  flags:          SuspicionFlag[];
  window_peers:   string[];       // all pseudonymized author IDs in the detection window
  layer1_score:   number;         // 0.0–1.0 composite
  computed_at:    string;         // ISO 8601
}

/** Enriched observation shape consumed by Layer 1 detectors. */
export interface EnrichedObservation {
  id:                  string;
  collector_id:        string;
  platform:            PlatformType;
  platform_author_id:  string;     // HMAC-pseudonymized
  observed_at:         string;     // ISO 8601
  text_hash:           string;     // SHA-256
  urls:                string[];
  hashtags:            string[];
  reply_to_id:         string | null;
  cascade_root_id:     string | null;
  coordination_score:  number | null;
  trust_weight:        number;     // FLTrust weight
}

// ── Layer 2: Graph Analysis ─────────────────────────────────────────────────

/** Community cluster identified by Layer 2 graph analysis. */
export interface CoordinationCluster {
  cluster_id:           string;
  platform_author_ids:  string[];
  platforms:            PlatformType[];
  edge_density:         number;    // 0.0–1.0 intra-community density
  community_modularity: number;
  window:               DetectionWindow;
  layer2_score:         number;    // 0.0–1.0
  algorithm:            DetectionAlgorithm;
}

// ── Layer 2.5: Convergent Cross Mapping ─────────────────────────────────────

/** Result of CCM causal analysis on a coordination cluster. */
export interface CCMResult {
  cluster_id:               string;
  ccm_skipped:              boolean;
  skip_reason:              string | null;
  causal_coupling_confirmed: boolean;
  cross_map_skill_rho:      number | null;
  confidence_delta:         number;  // +0.15 causal, -0.10 organic, 0.0 skipped
  layer25_note:             string | null;
}

// ── Layer 3: ML Classification ──────────────────────────────────────────────

/** Per-account bot score produced by Layer 3 ensemble. */
export interface AccountScore {
  platform_author_id: string;
  bot_score:          number;      // 0.0–1.0
  score_breakdown: {
    temporal:   number;
    behavioral: number;
    network:    number;
    content:    number;
    cross_layer: number;
  };
}

/** Aggregate output of the Layer 3 ML classification pass for a cluster. */
export interface MLClassificationResult {
  cluster_id:              string;
  account_scores:          AccountScore[];
  content_cluster_id:      string | null;
  narrative_cluster_ids:   string[];
  media_coordination_score: number;
  layer3_composite_score:  number;   // 0.0–1.0
  model_version:           string;
  inference_at:            string;   // ISO 8601
}

// ── Campaign Evidence Types (JSONB stored in campaigns table) ───────────────

/** Link between a campaign and a contributing observation. */
export interface ContributingObservation {
  observation_id: string;
  collector_id:   string;          // pseudonymized
  trust_weight:   number;
  layer1_flags:   string[];
}

/** Typed coordination edge forming part of a campaign's evidence chain. */
export interface EvidenceChain {
  edge_type:       CoordinationType;
  source_account:  string;         // pseudonymized
  target_account:  string;         // pseudonymized
  confidence:      number;
  observed_at:     string;         // ISO 8601
}

/** Individual guardian vote on a campaign state transition. */
export interface GuardianVote {
  guardian_pseudonym:        string;
  decision:                 GuardianDecision;
  confidence_annotation:    number;
  bridging_score_at_review: number;
  recusal_status:           RecusalStatus;
  timestamp:                string; // ISO 8601
}
