import { useRef } from 'react';
import { useCoordinationGraph } from './coordination-network-graph.hook';
import type { GraphDto, GraphNodeDto, EdgeDto } from './network.util';

interface Props {
  dto: GraphDto;
  serverImageUrl?: string;
  onNodeSelect?: (nodeId: string) => void;
}

export function CoordinationNetworkGraph({ dto, serverImageUrl, onNodeSelect }: Props) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  useCoordinationGraph({ containerRef, dto, onNodeSelect });

  if (serverImageUrl) {
    return (
      <section aria-label="Coordination network graph">
        <img src={serverImageUrl} alt="Coordination network" className="w-full rounded" />
        <a
          href={serverImageUrl}
          download
          className="mt-2 block text-xs text-blue-400 hover:underline"
        >
          Download SVG/PNG
        </a>
        <NetworkTable nodes={dto.nodes} edges={dto.edges} />
      </section>
    );
  }

  return (
    <section aria-label="Coordination network graph">
      <div ref={containerRef} className="h-96 w-full rounded" aria-hidden="true" />
      <NetworkTable nodes={dto.nodes} edges={dto.edges} />
    </section>
  );
}

function NetworkTable({ nodes, edges }: { nodes: GraphNodeDto[]; edges: EdgeDto[] }) {
  return (
    <div className="sr-only">
      <table role="table" aria-label="Network nodes">
        <thead>
          <tr>
            <th>Pseudonym</th>
            <th>Coord. score</th>
            <th>Platform</th>
          </tr>
        </thead>
        <tbody>
          {nodes.map((n) => (
            <tr key={n.id}>
              <td>{n.pseudonym}</td>
              <td>{n.coordination_score}</td>
              <td>{n.platform}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <table role="table" aria-label="Network edges">
        <thead>
          <tr>
            <th>Source</th>
            <th>Target</th>
            <th>Type</th>
            <th>Weight</th>
          </tr>
        </thead>
        <tbody>
          {edges.map((e) => (
            <tr key={e.id}>
              <td>{e.source}</td>
              <td>{e.target}</td>
              <td>{e.type}</td>
              <td>{e.weight}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
