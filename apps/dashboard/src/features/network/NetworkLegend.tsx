import {
  EDGE_COLOR_MAP,
  EDGE_STYLE_MAP,
  EDGE_LABEL_MAP,
  EDGE_THICKNESS_MAP,
} from './network.constants'
import type { EdgeType } from './network.constants'

const EDGE_TYPES: EdgeType[] = [
  'co_timing',
  'co_posts_text',
  'co_posts_url',
  'co_posts_hashtag',
  'co_posts_media',
  'co_replies_target',
  'semantic_similarity',
  'cross_platform',
]

function dashArray(style: 'solid' | 'dashed' | 'dotted'): string | undefined {
  if (style === 'dashed') return '6 3'
  if (style === 'dotted') return '2 2'
  return undefined
}

export function NetworkLegend() {
  return (
    <div className="rounded-lg border border-gray-700/30 bg-gray-900/70 px-3 py-2.5 backdrop-blur-md">
      <h3 className="mb-2 text-[10px] font-semibold uppercase tracking-widest text-gray-500">
        Edge types
      </h3>
      <div className="grid grid-cols-2 gap-x-4 gap-y-1">
        {EDGE_TYPES.map((type) => (
          <div key={type} className="flex items-center gap-1.5">
            <svg width="20" height="8" className="shrink-0">
              <line
                x1="0"
                y1="4"
                x2="20"
                y2="4"
                stroke={EDGE_COLOR_MAP[type]}
                strokeWidth={Math.min(EDGE_THICKNESS_MAP[type], 3)}
                strokeDasharray={dashArray(EDGE_STYLE_MAP[type])}
                strokeLinecap="round"
              />
            </svg>
            <span className="text-[11px] leading-tight text-gray-400">
              {EDGE_LABEL_MAP[type]}
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}
