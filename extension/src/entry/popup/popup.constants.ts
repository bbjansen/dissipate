/**
 * Display-name lookups for the popup UI.
 *
 * Pure declarative data; kept in a leaf module so any popup sub-module can
 * reach for the same labels without ordering concerns.
 */

export const PLATFORM_LABELS: Record<string, string> = {
  x_twitter: 'X / Twitter',
  reddit: 'Reddit',
  reddit_old: 'Reddit (Old)',
  facebook: 'Facebook',
  instagram: 'Instagram',
  bluesky: 'Bluesky',
  tiktok: 'TikTok',
  mastodon: 'Mastodon',
  youtube: 'YouTube',
  telegram: 'Telegram',
};

export const TIER_PILL_LABELS: Record<number, string> = {
  1: 'Private',
  2: 'Metadata Only',
  3: 'Full',
};
