import MultiGraph from 'graphology'
import type { EdgeType } from './network.constants'

export interface GraphNodeDto {
  id: string
  pseudonym: string
  coordination_score: number
  automation_score: number
  platform: string
}

export type NodeDto = GraphNodeDto

export interface EdgeDto {
  id: string
  source: string
  target: string
  type: EdgeType
  weight: number
}

export interface GraphDto {
  nodes: GraphNodeDto[]
  edges: EdgeDto[]
}

export function buildGraphologyGraph(dto: GraphDto): MultiGraph {
  const graph = new MultiGraph({ multi: true })
  for (const node of dto.nodes) {
    graph.addNode(node.id, {
      label: node.pseudonym,
      pseudonym: node.pseudonym,
      coordination_score: node.coordination_score,
      automation_score: node.automation_score,
      platform: node.platform,
      size: node.coordination_score * 15 + 3,
    })
  }
  for (const edge of dto.edges) {
    graph.addEdgeWithKey(edge.id, edge.source, edge.target, {
      type: edge.type,
      weight: edge.weight,
    })
  }
  return graph
}
