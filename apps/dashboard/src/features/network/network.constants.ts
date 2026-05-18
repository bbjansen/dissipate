export type EdgeType =
  | 'co_timing'
  | 'co_posts_text'
  | 'co_posts_url'
  | 'co_posts_hashtag'
  | 'co_posts_media'
  | 'co_replies_target'
  | 'semantic_similarity'
  | 'cross_platform'

export const EDGE_COLOR_MAP: Record<EdgeType, string> = {
  co_timing:          '#ef4444',
  co_posts_text:      '#f97316',
  co_posts_url:       '#eab308',
  co_posts_hashtag:   '#fde68a',
  co_posts_media:     '#a855f7',
  co_replies_target:  '#3b82f6',
  semantic_similarity:'#6b7280',
  cross_platform:     '#22c55e',
}

export const EDGE_STYLE_MAP: Record<EdgeType, 'solid' | 'dashed' | 'dotted'> = {
  co_timing:          'solid',
  co_posts_text:      'dashed',
  co_posts_url:       'dotted',
  co_posts_hashtag:   'dotted',
  co_posts_media:     'solid',
  co_replies_target:  'dashed',
  semantic_similarity:'solid',
  cross_platform:     'solid',
}

export const EDGE_LABEL_MAP: Record<EdgeType, string> = {
  co_timing:          'Co-timing',
  co_posts_text:      'Co-posts (text)',
  co_posts_url:       'Co-posts (URL)',
  co_posts_hashtag:   'Co-posts (hashtag)',
  co_posts_media:     'Co-posts (media)',
  co_replies_target:  'Co-replies (target)',
  semantic_similarity:'Semantic similarity',
  cross_platform:     'Cross-platform',
}

export const EDGE_THICKNESS_MAP: Record<EdgeType, number> = {
  co_timing:          2,
  co_posts_text:      2,
  co_posts_url:       2,
  co_posts_hashtag:   2,
  co_posts_media:     2,
  co_replies_target:  2,
  semantic_similarity:1,
  cross_platform:     4,
}
