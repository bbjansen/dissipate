from __future__ import annotations
import igraph as ig
from typing import Any


def compute_density_features(
    g: ig.Graph,
    member_names: list[str],
) -> dict[str, Any]:
    """Compute local clustering coefficient for each node in member_names.

    Uses igraph's transitivity_local_undirected (LCC). Returns per-node LCC
    and mean LCC across the cluster — the density-aware walk feature for MVP.
    """
    name_to_idx = {v["name"]: v.index for v in g.vs}
    # Build filtered_names alongside indices so the two lists stay in sync
    filtered_names = [n for n in member_names if n in name_to_idx]
    indices = [name_to_idx[n] for n in filtered_names]

    if not indices:
        return {"lcc_per_node": {}, "mean_lcc": 0.0}

    lcc_values = g.transitivity_local_undirected(vertices=indices, mode="zero")

    lcc_per_node = {
        filtered_names[i]: float(lcc_values[i])
        for i in range(len(indices))
    }
    mean_lcc = sum(lcc_per_node.values()) / len(lcc_per_node) if lcc_per_node else 0.0

    return {"lcc_per_node": lcc_per_node, "mean_lcc": mean_lcc}
