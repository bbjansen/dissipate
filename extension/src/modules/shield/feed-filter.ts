/* eslint-disable max-lines -- TODO: extension file split deferred from D2b. ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */
/// <reference types="chrome"/>

/**
 * Feed filter engine — evaluates user-defined filter rules against raw observations.
 *
 * Rules are stored via the typed filterRulesStore KV namespace.
 * This module is used by the bootstrap (ISOLATED world) to decide whether
 * to hide, flag, or allow each tweet flowing through the interceptor pipeline.
 */

import { filterRulesStore } from '../../storage/kv/namespaces/notifications.kv';

export interface FilterRule {
  id: string;
  type: string; // 'automation_score' | 'account_age' | 'text' | 'source' | 'location' | 'coordinated'
  operator: string; // '>' | '<' | '=' | 'contains'
  value: string;
  action: 'flag' | 'hide' | 'allow';
  enabled: boolean;
}

export type FilterAction = 'flag' | 'hide' | 'allow' | null;

let filterRules: FilterRule[] = [];

/** Load rules from the KV namespace and subscribe to changes. */
export function initFilterRules(): void {
  filterRulesStore
    .get()
    .then((stored) => {
      filterRules = (stored as FilterRule[] | null) ?? [];
    })
    .catch(() => {
      filterRules = [];
    });

  filterRulesStore.onChange((next) => {
    filterRules = (next as FilterRule[] | null) ?? [];
  });
}

/** Return the current loaded rules (for external consumers that need the list). */
export function getFilterRules(): FilterRule[] {
  return filterRules;
}

/**
 * Convert a simple wildcard pattern (with `*`) to a RegExp.
 * Example: `*crypto*` becomes a case-insensitive regex matching "crypto" anywhere.
 */
function wildcardToRegex(pattern: string): RegExp {
  const escaped = pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*');
  return new RegExp(escaped, 'i');
}

/**
 * Evaluate a single rule against observation fields.
 * Returns true if the rule matches the observation.
 */
function matchesRule(rule: FilterRule, fields: ObservationFields): boolean {
  switch (rule.type) {
    case 'text': {
      if (!fields.rawText) return false;
      if (rule.operator === 'contains') {
        const re = wildcardToRegex(rule.value);
        return re.test(fields.rawText);
      }
      if (rule.operator === '=') {
        return fields.rawText.toLowerCase() === rule.value.toLowerCase();
      }
      return false;
    }

    case 'automation_score': {
      if (fields.botScore == null) return false;
      const threshold = parseFloat(rule.value);
      if (Number.isNaN(threshold)) return false;
      if (rule.operator === '>') return fields.botScore > threshold;
      if (rule.operator === '<') return fields.botScore < threshold;
      if (rule.operator === '=') return fields.botScore === threshold;
      return false;
    }

    case 'account_age': {
      if (!fields.accountCreationDate) return false;
      const created = new Date(fields.accountCreationDate);
      if (Number.isNaN(created.getTime())) return false;
      const ageDays = (Date.now() - created.getTime()) / (1000 * 60 * 60 * 24);
      const threshold = parseFloat(rule.value);
      if (Number.isNaN(threshold)) return false;
      if (rule.operator === '<') return ageDays < threshold;
      if (rule.operator === '>') return ageDays > threshold;
      if (rule.operator === '=') return Math.floor(ageDays) === Math.floor(threshold);
      return false;
    }

    case 'source': {
      if (!fields.sourceApp) return false;
      const src = fields.sourceApp.toLowerCase();
      const val = rule.value.toLowerCase();
      if (rule.operator === '=') return src === val;
      if (rule.operator === 'contains') return src.includes(val);
      return false;
    }

    case 'location': {
      if (!fields.location) return false;
      const loc = fields.location.toLowerCase();
      const val = rule.value.toLowerCase();
      if (rule.operator === 'contains') return loc.includes(val);
      if (rule.operator === '=') return loc === val;
      return false;
    }

    case 'coordinated': {
      const isCoordinated = fields.coordinationScore != null && fields.coordinationScore > 0;
      if (rule.operator === '=' && rule.value.toLowerCase() === 'true') {
        return isCoordinated;
      }
      if (rule.operator === '=' && rule.value.toLowerCase() === 'false') {
        return !isCoordinated;
      }
      return false;
    }

    case 'followers': {
      if (fields.followers == null) return false;
      const threshold = parseFloat(rule.value);
      if (Number.isNaN(threshold)) return false;
      if (rule.operator === '<') return fields.followers < threshold;
      if (rule.operator === '>') return fields.followers > threshold;
      if (rule.operator === '=') return fields.followers === threshold;
      return false;
    }

    case 'following': {
      if (fields.following == null) return false;
      const threshold = parseFloat(rule.value);
      if (Number.isNaN(threshold)) return false;
      if (rule.operator === '<') return fields.following < threshold;
      if (rule.operator === '>') return fields.following > threshold;
      if (rule.operator === '=') return fields.following === threshold;
      return false;
    }

    case 'follower_ratio': {
      if (fields.followers == null || fields.following == null || fields.following === 0)
        return false;
      const ratio = fields.followers / fields.following;
      const threshold = parseFloat(rule.value);
      if (Number.isNaN(threshold)) return false;
      if (rule.operator === '<') return ratio < threshold;
      if (rule.operator === '>') return ratio > threshold;
      return false;
    }

    case 'engagement': {
      const total = fields.likes + fields.reposts;
      const threshold = parseFloat(rule.value);
      if (Number.isNaN(threshold)) return false;
      if (rule.operator === '<') return total < threshold;
      if (rule.operator === '>') return total > threshold;
      return false;
    }

    case 'views': {
      const threshold = parseFloat(rule.value);
      if (Number.isNaN(threshold)) return false;
      if (rule.operator === '<') return fields.views < threshold;
      if (rule.operator === '>') return fields.views > threshold;
      return false;
    }

    case 'has_links': {
      return (rule.value.toLowerCase() === 'true') === fields.hasUrl;
    }

    case 'has_media': {
      return (rule.value.toLowerCase() === 'true') === fields.hasMedia;
    }

    case 'hashtag': {
      if (!fields.hashtags || fields.hashtags.length === 0) return false;
      const val = rule.value.toLowerCase();
      if (rule.operator === 'contains') {
        return fields.hashtags.some((h) => h.toLowerCase().includes(val));
      }
      if (rule.operator === '=') {
        return fields.hashtags.some((h) => h.toLowerCase() === val);
      }
      return false;
    }

    case 'content_type': {
      if (!fields.obsType) return false;
      return fields.obsType === rule.value.toLowerCase();
    }

    case 'language': {
      if (!fields.language) return false;
      return fields.language.toLowerCase() === rule.value.toLowerCase();
    }

    case 'sensitive': {
      return (rule.value.toLowerCase() === 'true') === fields.possiblySensitive;
    }

    case 'coordination_score': {
      if (fields.coordinationScore == null) return false;
      const threshold = parseFloat(rule.value);
      if (Number.isNaN(threshold)) return false;
      if (rule.operator === '>') return fields.coordinationScore > threshold;
      if (rule.operator === '<') return fields.coordinationScore < threshold;
      if (rule.operator === '=') return fields.coordinationScore === threshold;
      return false;
    }

    case 'identical_posts': {
      if (fields.identicalPostCount == null) return false;
      const threshold = parseInt(rule.value, 10);
      if (Number.isNaN(threshold)) return false;
      if (rule.operator === '>') return fields.identicalPostCount > threshold;
      if (rule.operator === '<') return fields.identicalPostCount < threshold;
      if (rule.operator === '=') return fields.identicalPostCount === threshold;
      return false;
    }

    case 'repost': {
      if (rule.value.toLowerCase() === 'true') return fields.obsType === 'repost';
      if (rule.value.toLowerCase() === 'false') return fields.obsType !== 'repost';
      return false;
    }

    default:
      return false;
  }
}

/**
 * Fields extracted from a RawObservation for rule evaluation.
 * Kept as a flat struct so callers can map from any observation shape.
 */
export interface ObservationFields {
  rawText: string | null;
  botScore: number | null;
  accountCreationDate: string | null;
  sourceApp: string | null;
  location: string | null;
  followers: number | null;
  following: number | null;
  hasUrl: boolean;
  hasMedia: boolean;
  likes: number;
  reposts: number;
  views: number;
  hashtags: string[];
  obsType: string | null; // 'post' | 'reply' | 'repost' | 'quote'
  language: string | null;
  possiblySensitive: boolean;
  platform: string | null;
  coordinationScore: number | null;
  identicalPostCount: number | null;
}

/**
 * Evaluate all enabled filter rules against a single observation.
 *
 * Precedence: `allow` > `hide` > `flag`.
 * Returns null if no rule matched.
 */
export function evaluateRules(fields: ObservationFields): FilterAction {
  const enabled = filterRules.filter((r) => r.enabled);
  if (enabled.length === 0) return null;

  let resultAction: FilterAction = null;

  for (const rule of enabled) {
    if (!matchesRule(rule, fields)) continue;

    // `allow` always wins — short-circuit immediately
    if (rule.action === 'allow') return 'allow';

    // `hide` takes priority over `flag`
    if (rule.action === 'hide') {
      resultAction = 'hide';
    } else if (rule.action === 'flag' && resultAction !== 'hide') {
      resultAction = 'flag';
    }
  }

  return resultAction;
}

export interface FilterResult {
  action: FilterAction;
  matchedRule: FilterRule | null;
  matchedValue: string;
}

/**
 * Evaluate all enabled rules and return which rule matched (if any).
 * Same precedence as evaluateRules: allow > hide > flag.
 */
export function evaluateRulesDetailed(fields: ObservationFields): FilterResult {
  const enabled = filterRules.filter((r) => r.enabled);
  if (enabled.length === 0) return { action: null, matchedRule: null, matchedValue: '' };

  let resultAction: FilterAction = null;
  let winningRule: FilterRule | null = null;
  let winningValue = '';

  for (const rule of enabled) {
    if (!matchesRule(rule, fields)) continue;

    if (rule.action === 'allow') {
      return {
        action: 'allow',
        matchedRule: rule,
        matchedValue: resolveMatchedValue(rule, fields),
      };
    }

    if (rule.action === 'hide') {
      resultAction = 'hide';
      winningRule = rule;
      winningValue = resolveMatchedValue(rule, fields);
    } else if (rule.action === 'flag' && resultAction !== 'hide') {
      resultAction = 'flag';
      winningRule = rule;
      winningValue = resolveMatchedValue(rule, fields);
    }
  }

  return { action: resultAction, matchedRule: winningRule, matchedValue: winningValue };
}

/**
 * Extract the actual field value that caused the rule to match.
 * Used for audit logging -- tells the user what triggered the filter.
 */
function resolveMatchedValue(rule: FilterRule, fields: ObservationFields): string {
  switch (rule.type) {
    case 'automation_score':
      return String(fields.botScore ?? '');
    case 'coordination_score':
      return String(fields.coordinationScore ?? '');
    case 'identical_posts':
      return String(fields.identicalPostCount ?? '');
    case 'repost':
      return String(fields.obsType ?? '');
    case 'account_age':
      return fields.accountCreationDate ?? '';
    case 'text':
      return (fields.rawText ?? '').slice(0, 100);
    case 'source':
      return fields.sourceApp ?? '';
    case 'location':
      return fields.location ?? '';
    case 'followers':
      return String(fields.followers ?? '');
    case 'following':
      return String(fields.following ?? '');
    case 'follower_ratio': {
      if (fields.followers != null && fields.following != null && fields.following !== 0) {
        return String((fields.followers / fields.following).toFixed(2));
      }
      return '';
    }
    case 'engagement':
      return String(fields.likes + fields.reposts);
    case 'views':
      return String(fields.views);
    case 'has_links':
      return String(fields.hasUrl);
    case 'has_media':
      return String(fields.hasMedia);
    case 'hashtag':
      return fields.hashtags.join(', ');
    case 'content_type':
      return fields.obsType ?? '';
    case 'language':
      return fields.language ?? '';
    case 'sensitive':
      return String(fields.possiblySensitive);
    default:
      return '';
  }
}
