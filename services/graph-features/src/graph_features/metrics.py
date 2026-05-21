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

    # Compute all metrics from the single ego graph — avoid rebuilding it.
    degree_centrality = ego.degree(author_id) / max(n - 1, 1)

    clustering = nx.clustering(ego, author_id)

    max_edges = n * (n - 1) / 2
    local_density = ego.number_of_edges() / max_edges if max_edges > 0 else 0.0

    return {
        "degree_centrality": round(degree_centrality, 6),
        "clustering_coefficient": round(clustering, 6),
        "local_density": round(local_density, 6),
    }


# ---------------------------------------------------------------------------
# Global graph metrics
# ---------------------------------------------------------------------------


def compute_pagerank(
    edges: list[dict], damping: float = 0.85
) -> dict[str, float]:
    """PageRank on a directed graph — identifies core amplifiers in
    coordination clusters.

    Parameters
    ----------
    edges:
        List of edge dicts with 'source', 'target', and optional 'weight'.
    damping:
        Damping factor (probability of following an edge vs teleporting).

    Returns
    -------
    dict mapping node_id to PageRank score.
    """
    G = nx.DiGraph()
    for e in edges:
        G.add_edge(e["source"], e["target"], weight=e.get("weight", 1))
    if G.number_of_nodes() == 0:
        return {}
    return nx.pagerank(G, alpha=damping, weight="weight")


def compute_eigenvector_centrality(edges: list[dict]) -> dict[str, float]:
    """Eigenvector centrality — finds nodes whose neighbors are also important.

    Unlike degree centrality, this rewards connections to other high-centrality
    nodes, surfacing accounts that sit at the core of influential clusters.

    Parameters
    ----------
    edges:
        List of edge dicts with 'source', 'target', and optional 'weight'.

    Returns
    -------
    dict mapping node_id to eigenvector centrality score.
    """
    G = nx.Graph()
    for e in edges:
        G.add_edge(e["source"], e["target"], weight=e.get("weight", 1))
    if G.number_of_nodes() < 2:
        return {}
    try:
        return nx.eigenvector_centrality_numpy(G, weight="weight")
    except Exception:
        return nx.eigenvector_centrality(G, max_iter=1000, weight="weight")


def compute_spectral_properties(edges: list[dict]) -> dict:
    """Compute graph Laplacian properties for campaign cohesion scoring.

    Analyses the algebraic connectivity (lambda_2 / Fiedler value) of the
    coordination graph.  A high value means the cluster is tightly bound and
    hard to split — a strong campaign signature.

    Returns
    -------
    dict with keys:
        algebraic_connectivity — Fiedler value (lambda_2). 0 = disconnected.
        components — number of connected components.
        fiedler_partition — {node_id: "A"|"B"} bisection from the Fiedler vector.
    """
    G = nx.Graph()
    for e in edges:
        G.add_edge(e["source"], e["target"], weight=e.get("weight", 1))
    n = G.number_of_nodes()
    if n < 3:
        return {
            "algebraic_connectivity": 0.0,
            "components": nx.number_connected_components(G),
            "fiedler_partition": {},
        }

    components = nx.number_connected_components(G)

    # Work on largest connected component for spectral analysis
    largest_cc = max(nx.connected_components(G), key=len)
    subgraph = G.subgraph(largest_cc)

    if subgraph.number_of_nodes() < 3:
        return {
            "algebraic_connectivity": 0.0,
            "components": components,
            "fiedler_partition": {},
        }

    try:
        algebraic_connectivity = nx.algebraic_connectivity(
            subgraph, weight="weight"
        )
        fiedler = nx.fiedler_vector(subgraph, weight="weight")
        nodes = list(subgraph.nodes())
        partition = {
            nodes[i]: "A" if fiedler[i] >= 0 else "B"
            for i in range(len(nodes))
        }
        return {
            "algebraic_connectivity": round(algebraic_connectivity, 6),
            "components": components,
            "fiedler_partition": partition,
        }
    except Exception:
        return {
            "algebraic_connectivity": 0.0,
            "components": components,
            "fiedler_partition": {},
        }
