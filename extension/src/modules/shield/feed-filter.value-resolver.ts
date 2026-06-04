/**
 * Extract the actual field value that caused a rule to match.
 * Used for audit logging — tells the user what triggered the filter.
 */

import type { FilterRule, ObservationFields } from './feed-filter.types';

export function resolveMatchedValue(rule: FilterRule, fields: ObservationFields): string {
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
