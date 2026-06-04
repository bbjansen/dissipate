/// <reference types="chrome"/>

/**
 * Feed filter engine — evaluates user-defined filter rules against raw observations.
 *
 * Rules are stored via the typed filterRulesStore KV namespace.
 * This module is used by the bootstrap (ISOLATED world) to decide whether
 * to hide, flag, or allow each tweet flowing through the interceptor pipeline.
 *
 * Decomposition:
 *   - feed-filter.types       — interfaces (FilterRule / ObservationFields / FilterResult)
 *   - feed-filter.matchers    — per-rule-type predicate (matchesRule)
 *   - feed-filter.value-resolver — extract matched value for audit
 *   - feed-filter (this file) — rule store + precedence resolver
 */

import { filterRulesStore } from '../../storage/kv/namespaces/notifications.kv';

import { matchesRule } from './feed-filter.matchers';
import type {
  FilterAction,
  FilterResult,
  FilterRule,
  ObservationFields,
} from './feed-filter.types';
import { resolveMatchedValue } from './feed-filter.value-resolver';

export type {
  FilterAction,
  FilterResult,
  FilterRule,
  ObservationFields,
} from './feed-filter.types';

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
