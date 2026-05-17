import pytest
import igraph as ig
from campaign_detection.layer2.leiden import build_graph, run_leiden, filter_communities


def test_leiden_finds_dense_community():
    # 4 fully connected nodes (density = 1.0) + 1 isolated node
    edges = [
        ("a1", "a2", 1.0), ("a1", "a3", 0.9), ("a1", "a4", 0.8),
        ("a2", "a3", 0.9), ("a2", "a4", 0.8), ("a3", "a4", 0.7),
    ]
    g = build_graph(edges)
    partition = run_leiden(g, resolution=1.0)
    clusters = filter_communities(g, partition, min_members=3, min_density=0.4)
    assert len(clusters) >= 1
    assert all(c["edge_density"] > 0.4 for c in clusters)
    assert all(len(c["platform_author_ids"]) >= 3 for c in clusters)


def test_sparse_community_filtered_out():
    # Two weakly connected pairs — density well below 0.4
    edges = [("a", "b", 0.1), ("c", "d", 0.1)]
    g = build_graph(edges)
    partition = run_leiden(g, resolution=1.0)
    clusters = filter_communities(g, partition, min_members=3, min_density=0.4)
    assert len(clusters) == 0


def test_small_community_filtered_out():
    edges = [("x", "y", 1.0)]
    g = build_graph(edges)
    partition = run_leiden(g, resolution=1.0)
    clusters = filter_communities(g, partition, min_members=3, min_density=0.4)
    assert len(clusters) == 0
