/**
 * Per-rule-type predicate that decides whether an observation matches a rule.
 *
 * Each branch is a self-contained operator dispatch. The switch is kept flat
 * (no per-type subclass) because each branch is short and benefits from being
 * read top-to-bottom alongside its peers.
 */

import type { FilterRule, ObservationFields } from './feed-filter.types';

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
export function matchesRule(rule: FilterRule, fields: ObservationFields): boolean {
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
