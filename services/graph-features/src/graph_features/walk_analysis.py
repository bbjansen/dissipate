# SPDX-License-Identifier: AGPL-3.0-only
"""Walk counting and structural analysis.

Implements A^k walk counting from research doc 019 (evenwicht Chapter 31).

The adjacency matrix power A^k counts the number of walks of length k
between every pair of nodes.  The diagonal (A^k)_ii counts closed walks
(cycles) through node i — a direct measure of how deeply embedded a node
is in clique structures.  High values flag accounts at the core of
tightly coordinated clusters.
"""
from __future__ import annotations

import numpy as np
import networkx as nx
from scipy import sparse


def detect_cliques(
    edges: list[dict],
    min_clique_size: int = 3,
    max_nodes: int = 1000,
    timeout_seconds: int = 30,
) -> list[list[str]]:
    """Find cliques (fully connected subgraphs) in the coordination graph.

    Cliques are the strongest structural coordination signature —
    every account in a clique interacts with every other.

    Parameters
    ----------
    edges:
        List of edge dicts with 'source', 'target', and optional 'weight'.
    min_clique_size:
        Minimum number of nodes for a clique to be reported.
    max_nodes:
        Skip clique detection if the graph exceeds this node count (O(2^n) worst-case).
    timeout_seconds:
        Abort clique detection if it exceeds this duration.

    Returns
    -------
    List of cliques (each a sorted list of node IDs), ordered largest first.
    """
    import concurrent.futures
    import structlog

    log = structlog.get_logger()

    G = nx.Graph()
    for e in edges:
        G.add_edge(e["source"], e["target"], weight=e.get("weight", 1))

    if G.number_of_nodes() > max_nodes:
        log.warning(
            "clique_detection_skipped_too_large",
            node_count=G.number_of_nodes(),
            max_nodes=max_nodes,
        )
        return []

    def _find():
        results = []
        for c in nx.find_cliques(G):
            if len(c) >= min_clique_size:
                results.append(sorted(c))
        return sorted(results, key=len, reverse=True)

    with concurrent.futures.ThreadPoolExecutor(max_workers=1) as pool:
        future = pool.submit(_find)
        try:
            return future.result(timeout=timeout_seconds)
        except concurrent.futures.TimeoutError:
            log.warning(
                "clique_detection_timed_out",
                timeout_seconds=timeout_seconds,
                node_count=G.number_of_nodes(),
            )
            future.cancel()
            return []


def two_hop_clique_score(edges: list[dict], node_id: str) -> float:
    """Compute (A^2)_ii — number of 2-cycles through a node.

    A high score means the node is heavily embedded in clique structures.
    This is the diagonal of A^2 for the target node, which equals the
    degree of the node (number of neighbors).

    Parameters
    ----------
    edges:
        List of edge dicts with 'source' and 'target'.
    node_id:
        The node to compute the score for.

    Returns
    -------
    The (A^2)_ii value for the given node.
    """
    G = nx.Graph()
    for e in edges:
        G.add_edge(e["source"], e["target"])

    if node_id not in G:
        return 0.0

    # (A^2)_ii equals the number of 2-walks through node_id, which is the
    # number of neighbors (degree).  Use BFS instead of O(n^3) matrix multiply.
    reachable = set(nx.single_source_shortest_path_length(G, node_id, cutoff=2))
    reachable.discard(node_id)
    return float(len(reachable))


def k_hop_reachability(
    edges: list[dict], source: str, k: int = 2
) -> dict[str, int]:
    """Count walks of length k from source to all other nodes.

    Parameters
    ----------
    edges:
        List of edge dicts with 'source' and 'target'.
    source:
        Starting node.
    k:
        Walk length (number of hops).

    Returns
    -------
    dict mapping target_node to walk_count for all reachable nodes
    (excluding self-loops).
    """
    G = nx.Graph()
    for e in edges:
        G.add_edge(e["source"], e["target"])

    if source not in G:
        return {}

    nodes = list(G.nodes())
    A = nx.adjacency_matrix(G, nodelist=nodes)

    # Compute A^k
    Ak = A
    for _ in range(k - 1):
        Ak = Ak @ A

    idx = nodes.index(source)
    if sparse.issparse(Ak):
        row = Ak[idx].toarray().flatten()
    else:
        row = Ak[idx]

    return {
        nodes[j]: int(row[j])
        for j in range(len(nodes))
        if row[j] > 0 and nodes[j] != source
    }
