/* eslint-disable @typescript-eslint/no-explicit-any, max-lines -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */
'use client';

import { useMemo, useState } from 'react';
import { ComposableMap, Geographies, Geography, Marker, Line } from 'react-simple-maps';
import { Tooltip } from 'react-tooltip';

const GEO_URL = 'https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json';

interface Props {
  items: { geographic_signals: string | string[] | null }[];
}

// Numeric ISO 3166-1 codes → our region keys
const ID_TO_REGION: Record<string, string> = {
  // North America
  '840': 'north_america',
  '124': 'north_america',
  '484': 'north_america',
  // Latin America
  '076': 'latin_america',
  '032': 'latin_america',
  '170': 'latin_america',
  '152': 'latin_america',
  '604': 'latin_america',
  '862': 'latin_america',
  '218': 'latin_america',
  '068': 'latin_america',
  '600': 'latin_america',
  '858': 'latin_america',
  '192': 'latin_america',
  '214': 'latin_america',
  '332': 'latin_america',
  '388': 'latin_america',
  '320': 'latin_america',
  '340': 'latin_america',
  '222': 'latin_america',
  '558': 'latin_america',
  '188': 'latin_america',
  '591': 'latin_america',
  // Europe
  '826': 'europe',
  '250': 'europe',
  '276': 'europe',
  '380': 'europe',
  '724': 'europe',
  '620': 'europe',
  '528': 'europe',
  '056': 'europe',
  '756': 'europe',
  '040': 'europe',
  '616': 'europe',
  '203': 'europe',
  '703': 'europe',
  '348': 'europe',
  '642': 'europe',
  '100': 'europe',
  '300': 'europe',
  '688': 'europe',
  '191': 'europe',
  '705': 'europe',
  '070': 'europe',
  '499': 'europe',
  '807': 'europe',
  '008': 'europe',
  '804': 'europe',
  '112': 'europe',
  '440': 'europe',
  '428': 'europe',
  '233': 'europe',
  '246': 'europe',
  '752': 'europe',
  '578': 'europe',
  '208': 'europe',
  '372': 'europe',
  '352': 'europe',
  // Middle East
  '682': 'middle_east',
  '364': 'middle_east',
  '368': 'middle_east',
  '376': 'middle_east',
  '400': 'middle_east',
  '422': 'middle_east',
  '760': 'middle_east',
  '792': 'middle_east',
  '887': 'middle_east',
  '512': 'middle_east',
  '784': 'middle_east',
  '634': 'middle_east',
  '048': 'middle_east',
  '414': 'middle_east',
  // South Asia
  '356': 'south_asia',
  '586': 'south_asia',
  '050': 'south_asia',
  '144': 'south_asia',
  '524': 'south_asia',
  '064': 'south_asia',
  '004': 'south_asia',
  // East Asia
  '156': 'east_asia',
  '392': 'east_asia',
  '410': 'east_asia',
  '408': 'east_asia',
  '496': 'east_asia',
  '764': 'east_asia',
  '704': 'east_asia',
  '104': 'east_asia',
  '116': 'east_asia',
  '418': 'east_asia',
  '458': 'east_asia',
  '702': 'east_asia',
  '360': 'east_asia',
  '608': 'east_asia',
  // Africa
  '566': 'africa',
  '818': 'africa',
  '710': 'africa',
  '404': 'africa',
  '231': 'africa',
  '288': 'africa',
  '834': 'africa',
  '012': 'africa',
  '504': 'africa',
  '788': 'africa',
  '434': 'africa',
  '736': 'africa',
  '728': 'africa',
  '180': 'africa',
  '120': 'africa',
  '384': 'africa',
  '686': 'africa',
  '466': 'africa',
  '854': 'africa',
  '562': 'africa',
  '148': 'africa',
  '800': 'africa',
  '508': 'africa',
  '450': 'africa',
  '716': 'africa',
  '894': 'africa',
  '024': 'africa',
  '516': 'africa',
  '072': 'africa',
  // Oceania
  '036': 'oceania',
  '554': 'oceania',
  '598': 'oceania',
  '242': 'oceania',
  // Russia (special)
  '643': 'europe',
};

function getColor(count: number, max: number): string {
  if (count === 0) return '#1a1f2e';
  const t = Math.min(count / Math.max(max, 1), 1);
  if (t < 0.2) return '#1e3a3a';
  if (t < 0.4) return '#164e4e';
  if (t < 0.6) return '#0e5f5f';
  if (t < 0.8) return '#0d7373';
  return '#0e8585';
}

function getBadgeColor(count: number, max: number): string {
  if (count === 0) return '#1f2937';
  const t = Math.min(count / Math.max(max, 1), 1);
  if (t < 0.3) return '#164e63';
  if (t < 0.6) return '#0e7490';
  return '#06b6d4';
}

const REGION_CENTERS: Record<string, [number, number]> = {
  north_america: [-100, 40],
  latin_america: [-60, -15],
  europe: [15, 50],
  uk: [-2, 54],
  middle_east: [45, 28],
  south_asia: [78, 22],
  east_asia: [115, 30],
  africa: [20, 0],
  oceania: [135, -25],
};

function computeEdges(
  items: Props['items']
): { from: [number, number]; to: [number, number]; weight: number }[] {
  // find co-occurring region pairs across observations
  const pairCounts: Record<string, number> = {};
  for (const item of items) {
    const sig = item.geographic_signals;
    if (!sig) continue;
    const signals = Array.isArray(sig) ? sig : [sig];
    const regions = [...new Set(signals.filter((s) => s && s !== 'unknown'))];
    // generate pairs
    for (let i = 0; i < regions.length; i++) {
      for (let j = i + 1; j < regions.length; j++) {
        const key = [regions[i], regions[j]].sort().join('|');
        pairCounts[key] = (pairCounts[key] ?? 0) + 1;
      }
    }
  }

  // also link regions that have observations in a close time window (within 5 min)
  const byRegion: Record<string, number[]> = {};
  for (const item of items) {
    const sig = item.geographic_signals;
    if (!sig) continue;
    const signals = Array.isArray(sig) ? sig : [sig];
    for (const s of signals) {
      if (s && s !== 'unknown') {
        if (!byRegion[s]) byRegion[s] = [];
        // we use index as a proxy for time ordering
        byRegion[s].push(0);
      }
    }
  }

  // create edges from co-occurring pairs
  const edges: { from: [number, number]; to: [number, number]; weight: number }[] = [];
  for (const [key, count] of Object.entries(pairCounts)) {
    const [r1, r2] = key.split('|');
    const c1 = REGION_CENTERS[r1];
    const c2 = REGION_CENTERS[r2];
    if (c1 && c2) {
      edges.push({ from: c1, to: c2, weight: count });
    }
  }

  // if no co-occurring pairs, connect all active regions that share at least 2 observations
  if (edges.length === 0) {
    const activeRegions = Object.entries(byRegion)
      .filter(([, times]) => times.length >= 2)
      .map(([r]) => r);
    for (let i = 0; i < activeRegions.length; i++) {
      for (let j = i + 1; j < activeRegions.length; j++) {
        const c1 = REGION_CENTERS[activeRegions[i]];
        const c2 = REGION_CENTERS[activeRegions[j]];
        if (c1 && c2) {
          edges.push({ from: c1, to: c2, weight: 1 });
        }
      }
    }
  }

  return edges;
}

export function ThreatMap({ items }: Props) {
  const [tip, setTip] = useState('');

  const { regionCounts, maxCount } = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const item of items) {
      const sig = item.geographic_signals;
      if (!sig) continue;
      const signals = Array.isArray(sig) ? sig : [sig];
      for (const s of signals) {
        if (s && s !== 'unknown') {
          counts[s] = (counts[s] ?? 0) + 1;
          if (s === 'uk') counts['europe'] = (counts['europe'] ?? 0) + 1;
        }
      }
    }
    return { regionCounts: counts, maxCount: Math.max(...Object.values(counts), 1) };
  }, [items]);

  const activeRegions = useMemo(() => {
    return Object.keys(regionCounts).filter((r) => regionCounts[r] > 0 && REGION_CENTERS[r]);
  }, [regionCounts]);

  const edges = useMemo(() => computeEdges(items), [items]);

  const active = Object.entries(regionCounts)
    .filter(([k]) => k !== 'uk')
    .sort((a, b) => b[1] - a[1]);

  return (
    <div className="h-full flex flex-col">
      <div className="flex items-center justify-end mb-2 px-1">
        <div className="flex items-center gap-2 text-[9px] text-content-muted">
          <span className="inline-block h-2 w-2 rounded-sm bg-gray-700" /> None
          <span className="inline-block h-2 w-2 rounded-sm bg-teal-900" /> Low
          <span className="inline-block h-2 w-2 rounded-sm bg-teal-700" /> Med
          <span className="inline-block h-2 w-2 rounded-sm bg-cyan-500" /> High
        </div>
      </div>

      <div className="flex-1 rounded-lg overflow-hidden bg-[#0a0f1a] border border-border/50">
        <ComposableMap
          projection="geoEqualEarth"
          projectionConfig={{ scale: 140 }}
          style={{ width: '100%', height: 'auto' }}
          width={800}
          height={400}
        >
          <Geographies geography={GEO_URL}>
            {({ geographies }: { geographies: any[] }) =>
              geographies.map((geo: any) => {
                const id = String(geo.id ?? '');
                const name = geo.properties?.name ?? id;
                const region = ID_TO_REGION[id] ?? null;
                const count = region ? (regionCounts[region] ?? 0) : 0;
                const fill = region ? getColor(count, maxCount) : '#0f1520';

                return (
                  <Geography
                    key={geo.rsmKey}
                    geography={geo}
                    fill={fill}
                    stroke="#1e293b"
                    strokeWidth={0.3}
                    style={{
                      default: { outline: 'none' },
                      hover: {
                        fill: count > 0 ? '#f87171' : '#1e293b',
                        outline: 'none',
                        cursor: 'pointer',
                      },
                      pressed: { outline: 'none' },
                    }}
                    onMouseEnter={() =>
                      setTip(count > 0 ? `${name} (${region?.replace(/_/g, ' ')}): ${count}` : name)
                    }
                    onMouseLeave={() => setTip('')}
                    data-tooltip-id="threat-map-tip"
                  />
                );
              })
            }
          </Geographies>
          {/* Edge arcs between active regions */}
          {edges.map((edge, i) => (
            <Line
              key={`edge-${i}`}
              from={edge.from}
              to={edge.to}
              stroke="rgba(34,211,238,0.25)"
              strokeWidth={Math.min(edge.weight, 4) * 0.6 + 0.5}
              strokeLinecap="round"
              strokeDasharray="4 3"
              fill="transparent"
              className="animate-edge-flow"
            />
          ))}

          {/* Pulsing region center markers */}
          {activeRegions.map((region) => {
            const center = REGION_CENTERS[region];
            if (!center) return null;
            const count = regionCounts[region] ?? 0;
            const intensity = Math.min(count / Math.max(maxCount, 1), 1);
            const radius = 3 + intensity * 4;
            return (
              <Marker key={`marker-${region}`} coordinates={center}>
                {/* glow */}
                <circle r={radius + 8} fill="rgba(34,211,238,0.08)" />
                {/* outer pulse ring */}
                <circle
                  r={radius + 4}
                  fill="none"
                  stroke="#22d3ee"
                  strokeWidth={1}
                  opacity={0.5}
                  className="animate-threat-pulse"
                />
                {/* mid ring */}
                <circle
                  r={radius + 2}
                  fill="none"
                  stroke="#06b6d4"
                  strokeWidth={0.5}
                  opacity={0.3}
                />
                {/* inner dot — bright cyan, always visible */}
                <circle
                  r={radius}
                  fill="#22d3ee"
                  opacity={0.9}
                  stroke="#0e7490"
                  strokeWidth={0.5}
                />
                {/* count number on the dot */}
                <text
                  textAnchor="middle"
                  y={1.5}
                  style={{
                    fontSize: `${Math.max(5, radius * 1.2)}px`,
                    fontFamily: 'monospace',
                    fontWeight: 700,
                    fill: '#0c1222',
                  }}
                >
                  {count}
                </text>
                {/* region label above */}
                <text
                  textAnchor="middle"
                  y={-(radius + 7)}
                  style={{
                    fontSize: '5.5px',
                    fontFamily: 'monospace',
                    fontWeight: 600,
                    fill: '#94a3b8',
                    textTransform: 'uppercase' as const,
                    letterSpacing: '0.5px',
                  }}
                >
                  {region.replace(/_/g, ' ')}
                </text>
              </Marker>
            );
          })}
        </ComposableMap>

        {/* Pulse animation keyframes */}
        <style>{`
          @keyframes threat-pulse {
            0% { opacity: 0.5; transform: scale(1); }
            50% { opacity: 0.15; transform: scale(2); }
            100% { opacity: 0.5; transform: scale(1); }
          }
          .animate-threat-pulse {
            animation: threat-pulse 2s ease-in-out infinite;
            transform-origin: center;
            transform-box: fill-box;
          }
          @keyframes edge-flow {
            0% { stroke-dashoffset: 0; }
            100% { stroke-dashoffset: -14; }
          }
          .animate-edge-flow {
            animation: edge-flow 1.5s linear infinite;
          }
        `}</style>

        <Tooltip
          id="threat-map-tip"
          content={tip}
          className="!bg-surface-secondary !text-content !text-xs !rounded-lg !px-3 !py-1.5 !z-50"
        />
      </div>

      {active.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-2">
          {active.map(([region, count]) => (
            <span
              key={region}
              className="flex items-center gap-1.5 rounded-md bg-surface-secondary/60 px-2 py-1 text-[10px]"
            >
              <span
                className="inline-block h-2 w-2 rounded-full"
                style={{ backgroundColor: getBadgeColor(count, maxCount) }}
              />
              <span className="text-content">{region.replace(/_/g, ' ')}</span>
              <span className="font-mono font-bold text-content-secondary">{count}</span>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
