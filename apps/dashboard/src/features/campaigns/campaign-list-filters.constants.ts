import type { CampaignState } from './campaign.types';
import type { EdgeType } from '@/features/network/network.constants';

export const STATES: CampaignState[] = [
  'candidate',
  'detected',
  'under_review',
  'confirmed',
  'disputed',
  'retracted',
  'archived',
  'superseded',
];

export const STATE_CHIP_STYLES: Record<CampaignState, string> = {
  candidate: 'border-slate-500 text-slate-400 hover:bg-slate-500/20',
  detected: 'border-blue-500 text-blue-400 hover:bg-blue-500/20',
  under_review: 'border-amber-500 text-amber-400 hover:bg-amber-500/20',
  confirmed: 'border-green-500 text-green-400 hover:bg-green-500/20',
  disputed: 'border-orange-500 text-orange-400 hover:bg-orange-500/20',
  retracted: 'border-red-500 text-red-400 hover:bg-red-500/20',
  archived: 'border-gray-600 text-content-muted hover:bg-gray-600/20',
  superseded: 'border-violet-500 text-violet-400 hover:bg-violet-500/20',
};

export const STATE_CHIP_ACTIVE: Record<CampaignState, string> = {
  candidate: 'bg-slate-500/30 border-slate-400 text-slate-200',
  detected: 'bg-blue-500/30 border-blue-400 text-blue-200',
  under_review: 'bg-amber-500/30 border-amber-400 text-amber-200',
  confirmed: 'bg-green-500/30 border-green-400 text-green-200',
  disputed: 'bg-orange-500/30 border-orange-400 text-orange-200',
  retracted: 'bg-red-500/30 border-red-400 text-red-200',
  archived: 'bg-gray-600/30 border-gray-500 text-content',
  superseded: 'bg-violet-500/30 border-violet-400 text-violet-200',
};

export const PLATFORMS = [
  'x_twitter',
  'facebook',
  'instagram',
  'telegram',
  'youtube',
  'reddit',
  'tiktok',
  'bluesky',
  'mastodon',
  'threads',
];

interface PlatformColor {
  bg: string;
  text: string;
  dot: string;
  activeBg: string;
}

export const PLATFORM_COLORS: Record<string, PlatformColor> = {
  x_twitter: {
    bg: 'bg-sky-900/40',
    text: 'text-sky-400',
    dot: 'bg-sky-400',
    activeBg: 'bg-sky-500/30 ring-1 ring-sky-400/40',
  },
  facebook: {
    bg: 'bg-blue-900/40',
    text: 'text-blue-400',
    dot: 'bg-blue-400',
    activeBg: 'bg-blue-500/30 ring-1 ring-blue-400/40',
  },
  instagram: {
    bg: 'bg-pink-900/40',
    text: 'text-pink-400',
    dot: 'bg-pink-400',
    activeBg: 'bg-pink-500/30 ring-1 ring-pink-400/40',
  },
  telegram: {
    bg: 'bg-cyan-900/40',
    text: 'text-accent',
    dot: 'bg-cyan-400',
    activeBg: 'bg-cyan-500/30 ring-1 ring-cyan-400/40',
  },
  youtube: {
    bg: 'bg-red-900/40',
    text: 'text-red-400',
    dot: 'bg-red-400',
    activeBg: 'bg-red-500/30 ring-1 ring-red-400/40',
  },
  reddit: {
    bg: 'bg-orange-900/40',
    text: 'text-orange-400',
    dot: 'bg-orange-400',
    activeBg: 'bg-orange-500/30 ring-1 ring-orange-400/40',
  },
  tiktok: {
    bg: 'bg-fuchsia-900/40',
    text: 'text-fuchsia-400',
    dot: 'bg-fuchsia-400',
    activeBg: 'bg-fuchsia-500/30 ring-1 ring-fuchsia-400/40',
  },
  bluesky: {
    bg: 'bg-blue-900/40',
    text: 'text-blue-400',
    dot: 'bg-blue-400',
    activeBg: 'bg-blue-500/30 ring-1 ring-blue-400/40',
  },
  mastodon: {
    bg: 'bg-indigo-900/40',
    text: 'text-indigo-400',
    dot: 'bg-indigo-400',
    activeBg: 'bg-indigo-500/30 ring-1 ring-indigo-400/40',
  },
  threads: {
    bg: 'bg-gray-800/40',
    text: 'text-gray-400',
    dot: 'bg-gray-400',
    activeBg: 'bg-gray-600/30 ring-1 ring-gray-400/40',
  },
};

export const COORDINATION_TYPES: EdgeType[] = [
  'co_timing',
  'co_posts_text',
  'co_posts_url',
  'co_posts_hashtag',
  'co_posts_media',
  'co_replies_target',
  'semantic_similarity',
  'cross_platform',
];

export const PLATFORM_LABELS: Record<string, string> = {
  x_twitter: 'X (Twitter)',
  facebook: 'Facebook',
  instagram: 'Instagram',
  youtube: 'YouTube',
  tiktok: 'TikTok',
  reddit: 'Reddit',
  telegram: 'Telegram',
  mastodon: 'Mastodon',
  bluesky: 'Bluesky',
  threads: 'Threads',
};

export function formatStateLabel(state: CampaignState): string {
  return state.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

export function formatPlatformLabel(p: string): string {
  return PLATFORM_LABELS[p] ?? p.charAt(0).toUpperCase() + p.slice(1);
}
