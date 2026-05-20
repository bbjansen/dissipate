/// <reference types="chrome"/>

/**
 * Feed filter engine — evaluates user-defined filter rules against raw observations.
 *
 * Rules are stored in chrome.storage.local under `dissipate_filter_rules`.
 * This module is used by the bootstrap (ISOLATED world) to decide whether
 * to hide, flag, or allow each tweet flowing through the interceptor pipeline.
 */

export interface FilterRule {
  id: string;
  type: string;       // 'automation_score' | 'account_age' | 'text' | 'source' | 'location' | 'coordinated'
  operator: string;   // '>' | '<' | '=' | 'contains'
  value: string;
  action: 'flag' | 'hide' | 'allow';
  enabled: boolean;
}

export type FilterAction = 'flag' | 'hide' | 'allow' | null;

const STORAGE_KEY = 'dissipate_filter_rules';

let filterRules: FilterRule[] = [];

/** Load rules from chrome.storage.local and subscribe to changes. */
export function initFilterRules(): void {
  chrome.storage.local.get(STORAGE_KEY, (data) => {
    filterRules = (data[STORAGE_KEY] as FilterRule[] | undefined) ?? [];
  });

  chrome.storage.onChanged.addListener((changes) => {
    if (changes[STORAGE_KEY]) {
      filterRules = (changes[STORAGE_KEY].newValue as FilterRule[] | undefined) ?? [];
    }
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
  const escaped = pattern
    .replace(/[.+^${}()|[\]\\]/g, '\\$&')
    .replace(/\*/g, '.*');
  return new RegExp(escaped, 'i');
}

/**
 * Evaluate a single rule against observation fields.
 * Returns true if the rule matches the observation.
 */
function matchesRule(
  rule: FilterRule,
  fields: ObservationFields,
): boolean {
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
      // Coordinated content detection is a placeholder — always matches when enabled
      if (rule.operator === '=' && rule.value.toLowerCase() === 'true') {
        return true;
      }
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
}

/**
 * Evaluate all enabled filter rules against a single observation.
 *
 * Precedence: `allow` > `hide` > `flag`.
 * Returns null if no rule matched.
 */
export function evaluateRules(fields: ObservationFields): FilterAction {
  const enabled = filterRules.filter(r => r.enabled);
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
