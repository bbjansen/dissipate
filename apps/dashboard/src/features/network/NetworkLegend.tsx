import {
  EDGE_COLOR_MAP,
  EDGE_STYLE_MAP,
  EDGE_LABEL_MAP,
  EDGE_THICKNESS_MAP,
} from './network.constants';
import type { EdgeType } from './network.constants';

const EDGE_TYPES: EdgeType[] = [
  'co_timing',
  'co_posts_text',
  'co_posts_url',
  'co_posts_hashtag',
  'co_posts_media',
  'co_replies_target',
  'semantic_similarity',
  'cross_platform',
];

const NODE_COLORS = [
  { label: 'Critical (>80%)', color: '#ef4444' },
  { label: 'High (60-80%)', color: '#f97316' },
  { label: 'Medium (40-60%)', color: '#eab308' },
  { label: 'Low (20-40%)', color: '#22c55e' },
  { label: 'Minimal (<20%)', color: '#06b6d4' },
];

function dashArray(style: 'solid' | 'dashed' | 'dotted'): string | undefined {
  if (style === 'dashed') return '6 3';
  if (style === 'dotted') return '2 2';
  return undefined;
}

export function NetworkLegend() {
  return (
    <div className="px-3 py-2.5">
      {/* Node Colors section */}
      <h3 className="mb-2 text-[10px] font-semibold uppercase tracking-widest text-content-muted">
        Node Colors
      </h3>
      <div className="mb-3 grid grid-cols-2 gap-x-4 gap-y-1">
        {NODE_COLORS.map(({ label, color }) => (
          <div key={label} className="flex items-center gap-1.5">
            <span
              className="legend-pulse-dot inline-block h-2 w-2 shrink-0 rounded-full"
              style={{ backgroundColor: color }}
            />
            <span className="text-[11px] leading-tight text-content-secondary">{label}</span>
          </div>
        ))}
      </div>

      {/* Node Size explanation */}
      <div className="mb-3 flex items-center gap-2 border-t border-border/20 pt-2">
        <div className="flex items-center gap-1">
          <span className="inline-block h-1.5 w-1.5 rounded-full bg-gray-500" />
          <span className="inline-block h-2.5 w-2.5 rounded-full bg-gray-500" />
          <span className="inline-block h-4 w-4 rounded-full bg-gray-500" />
        </div>
        <span className="text-[10px] leading-tight text-content-muted">
          Size = coordination score + observations + connections
        </span>
      </div>

      {/* Edge Types section */}
      <h3 className="mb-2 text-[10px] font-semibold uppercase tracking-widest text-content-muted">
        Edge Types
      </h3>
      <div className="mb-3 grid grid-cols-2 gap-x-4 gap-y-1">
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
            <span className="text-[11px] leading-tight text-content-secondary">
              {EDGE_LABEL_MAP[type]}
            </span>
          </div>
        ))}
      </div>

      {/* Edge Thickness preview */}
      <h3 className="mb-1.5 text-[10px] font-semibold uppercase tracking-widest text-content-muted">
        Edge Strength
      </h3>
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-1.5">
          <svg width="24" height="6" className="shrink-0">
            <line
              x1="0"
              y1="3"
              x2="24"
              y2="3"
              stroke="#6b7280"
              strokeWidth={1}
              strokeLinecap="round"
            />
          </svg>
          <span className="text-[10px] text-content-muted">Weak</span>
        </div>
        <div className="flex items-center gap-1.5">
          <svg width="24" height="6" className="shrink-0">
            <line
              x1="0"
              y1="3"
              x2="24"
              y2="3"
              stroke="#9ca3af"
              strokeWidth={2.5}
              strokeLinecap="round"
            />
          </svg>
          <span className="text-[10px] text-content-muted">Medium</span>
        </div>
        <div className="flex items-center gap-1.5">
          <svg width="24" height="6" className="shrink-0">
            <line
              x1="0"
              y1="3"
              x2="24"
              y2="3"
              stroke="#d1d5db"
              strokeWidth={4.5}
              strokeLinecap="round"
            />
          </svg>
          <span className="text-[10px] text-content-muted">Strong</span>
        </div>
      </div>

      {/* CSS pulse animation for node color dots */}
      <style>{`
        @keyframes legendPulse {
          0%, 100% { opacity: 1; transform: scale(1); }
          50% { opacity: 0.6; transform: scale(1.3); }
        }
        .legend-pulse-dot {
          animation: legendPulse 3s ease-in-out infinite;
        }
        .legend-pulse-dot:nth-child(1) { animation-delay: 0s; }
        .legend-pulse-dot:nth-child(2) { animation-delay: 0.4s; }
        .legend-pulse-dot:nth-child(3) { animation-delay: 0.8s; }
        .legend-pulse-dot:nth-child(4) { animation-delay: 1.2s; }
        .legend-pulse-dot:nth-child(5) { animation-delay: 1.6s; }
      `}</style>
    </div>
  );
}
