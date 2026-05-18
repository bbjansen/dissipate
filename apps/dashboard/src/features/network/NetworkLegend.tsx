import { EDGE_COLOR_MAP, EDGE_STYLE_MAP, EDGE_LABEL_MAP, EDGE_THICKNESS_MAP } from './network.constants'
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
    <div className="rounded-lg bg-gray-900/80 px-3 py-2 backdrop-blur-sm">
      <h3 className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-gray-400">
        Edge types
      </h3>
      <ul className="space-y-1">
        {EDGE_TYPES.map((type) => (
          <li key={type} className="flex items-center gap-2">
            <svg width="28" height="10" className="shrink-0">
              <line
                x1="0"
                y1="5"
                x2="28"
                y2="5"
                stroke={EDGE_COLOR_MAP[type]}
                strokeWidth={EDGE_THICKNESS_MAP[type]}
                strokeDasharray={dashArray(EDGE_STYLE_MAP[type])}
              />
            </svg>
            <span className="text-xs text-gray-300">{EDGE_LABEL_MAP[type]}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
