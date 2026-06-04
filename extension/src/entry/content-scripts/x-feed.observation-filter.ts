/**
 * Observation → filter-result + DOM-mutation pipeline for the X feed bootstrap.
 *
 * Pulls account scores from the local SQLite via the SW bridge, evaluates
 * the user-defined filter rules, and applies hide / flag / bot-badge actions
 * to the in-page tweet articles with a small retry schedule so we still
 * decorate posts that haven't rendered yet on the first pass.
 */

import {
  evaluateRules,
  evaluateRulesDetailed,
  type ObservationFields,
} from '../../modules/shield/feed-filter';
import { FeedOverlayUI } from '../../modules/shield/feed-overlay';
import {
  clearAllFilterDecorations,
  findTweetArticle,
  flagTweetByPostId,
  hideTweetByPostId,
} from '../../platform/twitter/twitter.dom';
import { sha256Hex } from '../../shared/crypto/hmac';
import type { RawObservation } from '../../shared/types/observation.types';
import { filterRulesStore } from '../../storage/kv/namespaces/notifications.kv';

import { sendToSW } from './x-feed.sw-bridge';

// FeedOverlayUI renders bot-score badges on individual tweet articles.
// The bot score is sourced from the server's ML ensemble (automation_score)
// which is synced into the local accounts table by shield-score-sync.ts.
const feedOverlay = new FeedOverlayUI();

// Sliding window of recent observations for re-evaluation on rule changes.
// Keyed by raw platform_post_id → extracted fields.
const MAX_RECENT = 200;
const recentObservations = new Map<string, ObservationFields>();

function trackObservation(postId: string, fields: ObservationFields): void {
  recentObservations.set(postId, fields);
  if (recentObservations.size > MAX_RECENT) {
    const firstKey = recentObservations.keys().next().value;
    if (firstKey !== undefined) recentObservations.delete(firstKey);
  }
}

interface AccountScores {
  automation_score: number | null;
  coordination_score: number | null;
}

/** Extract the fields needed for filter evaluation from a raw observation. */
async function extractFields(obs: RawObservation): Promise<ObservationFields> {
  // Lookup account scores from local SQLite (enriched by server for Tier 2/3)
  const scores = await sendToSW<AccountScores>('SHIELD_LOOKUP_SCORES', {
    authorId: obs.platform_author_id,
  });

  // Count identical posts by same author with same text hash
  const textHash = obs.raw_text ? await sha256Hex(obs.raw_text) : null;
  const identicalCount = textHash
    ? await sendToSW<number>('SHIELD_COUNT_IDENTICAL', {
        authorId: obs.platform_author_id,
        textHash,
      })
    : null;

  return {
    rawText: obs.raw_text || null,
    botScore: scores?.automation_score ?? null,
    coordinationScore: scores?.coordination_score ?? null,
    identicalPostCount: identicalCount ?? null,
    accountCreationDate: obs.account_creation_date ?? null,
    sourceApp: obs.source_app ?? null,
    location: obs.location ?? null,
    followers: obs.followers ?? null,
    following: obs.following ?? null,
    hasUrl: obs.has_url ?? false,
    hasMedia: obs.has_media ?? false,
    likes: obs.likes ?? 0,
    reposts: obs.reposts ?? 0,
    views: obs.views ?? 0,
    hashtags: obs.hashtags ?? [],
    obsType: obs.obs_type ?? null,
    language: obs.language ?? null,
    possiblySensitive: obs.possibly_sensitive ?? false,
    platform: obs.platform ?? null,
  };
}

interface PendingFilter {
  postId: string;
  action: 'hide' | 'flag';
  ruleId: string;
  ruleType: string;
  matchedValue: string;
}

interface PendingBadge {
  postId: string;
  botScore: number;
  coordinationScore: number | null;
}

const DOM_APPLY_DELAYS_MS = [100, 400, 1200];

/**
 * Apply filter rules to a batch of raw observations and manipulate the DOM.
 * Tweets matching a 'hide' rule are removed; 'flag' tweets get a warning badge.
 * DOM manipulation is deferred slightly to give the page time to render the tweet elements.
 */
export async function applyFilters(batch: RawObservation[]): Promise<void> {
  const pending: PendingFilter[] = [];
  const botScorePending: PendingBadge[] = [];

  for (const obs of batch) {
    const fields = await extractFields(obs);
    trackObservation(obs.platform_post_id, fields);
    const result = evaluateRulesDetailed(fields);

    if (result.action === 'hide' || result.action === 'flag') {
      pending.push({
        postId: obs.platform_post_id,
        action: result.action,
        ruleId: result.matchedRule?.id ?? 'unknown',
        ruleType: result.matchedRule?.type ?? 'unknown',
        matchedValue: result.matchedValue,
      });
    }

    // Queue bot score badge if score is significant (>= 0.4 threshold).
    // Hidden tweets don't need badges — they're not visible.
    if (fields.botScore != null && fields.botScore >= 0.4 && result.action !== 'hide') {
      botScorePending.push({
        postId: obs.platform_post_id,
        botScore: fields.botScore,
        coordinationScore: fields.coordinationScore,
      });
    }
  }

  scheduleDomApplies(pending, botScorePending);

  if (pending.length > 0) {
    sendToSW('SHIELD_AUDIT_LOG', {
      events: pending.map((p) => ({
        post_id: p.postId,
        rule_id: p.ruleId,
        rule_type: p.ruleType,
        action: p.action,
        matched_value: p.matchedValue,
      })),
    }).catch(console.debug);
  }
}

function scheduleDomApplies(pending: PendingFilter[], badges: PendingBadge[]): void {
  const appliedFilters = new Set<string>();
  const appliedBadges = new Set<string>();
  for (const delay of DOM_APPLY_DELAYS_MS) {
    setTimeout(() => {
      for (const { postId, action } of pending) {
        if (appliedFilters.has(postId)) continue;
        const ok = action === 'hide' ? hideTweetByPostId(postId) : flagTweetByPostId(postId);
        if (ok) appliedFilters.add(postId);
      }

      for (const { postId, botScore } of badges) {
        if (appliedBadges.has(postId)) continue;
        const article = findTweetArticle(postId);
        if (!article) continue;
        feedOverlay.render(article, {
          botScore,
          coordinationAlert: null,
          showTierUpgradePrompt: false,
        });
        appliedBadges.add(postId);
      }
    }, delay);
  }
}

/**
 * Re-evaluate visible tweets when filter rules change (clears stale decorations).
 * Subscribed to the rules store at module init time.
 */
export function subscribeToFilterRuleChanges(): void {
  filterRulesStore.onChange(() => {
    clearAllFilterDecorations();
    for (const [postId, fields] of recentObservations) {
      const action = evaluateRules(fields);
      if (action === 'hide') {
        hideTweetByPostId(postId);
      } else if (action === 'flag') {
        flagTweetByPostId(postId);
      }
      if (action !== 'hide' && fields.botScore != null && fields.botScore >= 0.4) {
        const article = findTweetArticle(postId);
        if (article) {
          feedOverlay.render(article, {
            botScore: fields.botScore,
            coordinationAlert: null,
            showTierUpgradePrompt: false,
          });
        }
      }
    }
  });
}
