# SPDX-License-Identifier: AGPL-3.0-only
"""Local graph metrics computed with NetworkX.

Builds an ego graph from the account's edges and computes
degree centrality, clustering coefficient, and local density.
"""
from __future__ import annotations

from typing import Any

import networkx as nx


def compute_local_metrics(
    author_id: str,
    edges: list[dict[str, Any]],
) -> dict[str, float]:
    """Build ego graph from edges and compute local graph metrics.

    Parameters
    ----------
    author_id:
        The focal account's platform_author_id.
    edges:
        List of edge dicts with 'source' and 'target' keys.

    Returns
    -------
    dict with keys: degree_centrality, clustering_coefficient, local_density
    """
    if not edges:
        return {
            "degree_centrality": 0.0,
            "clustering_coefficient": 0.0,
            "local_density": 0.0,
        }

    graph = nx.Graph()
    for edge in edges:
        graph.add_edge(edge["source"], edge["target"])

    if author_id not in graph:
        return {
            "degree_centrality": 0.0,
            "clustering_coefficient": 0.0,
            "local_density": 0.0,
        }

    ego = nx.ego_graph(graph, author_id)
    n = ego.number_of_nodes()

    if n <= 1:
        return {
            "degree_centrality": 0.0,
            "clustering_coefficient": 0.0,
            "local_density": 0.0,
        }

    centrality = nx.degree_centrality(ego)
    degree_centrality = centrality.get(author_id, 0.0)

    clustering = nx.clustering(ego, author_id)

    max_edges = n * (n - 1) / 2
    local_density = ego.number_of_edges() / max_edges if max_edges > 0 else 0.0

    return {
        "degree_centrality": round(degree_centrality, 6),
        "clustering_coefficient": round(clustering, 6),
        "local_density": round(local_density, 6),
    }
