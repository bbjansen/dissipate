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
  co_posts_text:      'solid',
  co_posts_url:       'solid',
  co_posts_hashtag:   'dashed',
  co_posts_media:     'solid',
  co_replies_target:  'dotted',
  semantic_similarity:'dashed',
  cross_platform:     'solid',
}
