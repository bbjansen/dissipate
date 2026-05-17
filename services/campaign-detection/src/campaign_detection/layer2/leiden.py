from __future__ import annotations
import uuid
import igraph as ig
import leidenalg
from typing import Any


def build_graph(edges: list[tuple[str, str, float]]) -> ig.Graph:
    """Build an igraph Graph from (source, target, weight) tuples."""
    if not edges:
        return ig.Graph()

    node_set: dict[str, int] = {}
    edge_list: list[tuple[int, int]] = []
    weights: list[float] = []

    for src, tgt, w in edges:
        for node in (src, tgt):
            if node not in node_set:
                node_set[node] = len(node_set)
        edge_list.append((node_set[src], node_set[tgt]))
        weights.append(w)

    g = ig.Graph(n=len(node_set), edges=edge_list, directed=False)
    g.vs["name"] = list(node_set.keys())
    g.es["weight"] = weights
    return g


def run_leiden(g: ig.Graph, resolution: float = 1.0) -> leidenalg.ModularityVertexPartition:
    """Run Leiden community detection. Uses ModularityVertexPartition."""
    if g.vcount() == 0:
        return leidenalg.find_partition(ig.Graph(), leidenalg.ModularityVertexPartition)
    return leidenalg.find_partition(
        g,
        leidenalg.ModularityVertexPartition,
        weights=g.es["weight"] if g.ecount() > 0 else None,
        n_iterations=-1,
        seed=42,
    )


def filter_communities(
    g: ig.Graph,
    partition: Any,
    min_members: int = 3,
    min_density: float = 0.4,
) -> list[dict[str, Any]]:
    """Return communities meeting minimum size and intra-community edge density."""
    results = []
    for community_idx, member_indices in enumerate(partition):
        if len(member_indices) < min_members:
            continue
        subgraph = g.subgraph(member_indices)
        n = subgraph.vcount()
        max_edges = n * (n - 1) / 2
        density = subgraph.ecount() / max_edges if max_edges > 0 else 0.0
        if density <= min_density:
            continue
        results.append({
            "cluster_id": str(uuid.uuid4()),
            "platform_author_ids": [g.vs[i]["name"] for i in member_indices],
            "edge_density": density,
            "community_modularity": partition.modularity,
            "layer2_score": min(1.0, density * 0.6 + partition.modularity * 0.4),
            "algorithm": "leiden",
        })
    return results
