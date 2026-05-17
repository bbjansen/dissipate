import pytest
import igraph as ig
from campaign_detection.layer2.density import compute_density_features
from campaign_detection.layer2.leiden import build_graph


def test_fully_connected_graph_has_lcc_one():
    # Complete graph of 4 nodes: every triple is a triangle
    edges = [
        ("a", "b", 1.0), ("a", "c", 1.0), ("a", "d", 1.0),
        ("b", "c", 1.0), ("b", "d", 1.0), ("c", "d", 1.0),
    ]
    g = build_graph(edges)
    features = compute_density_features(g, ["a", "b", "c", "d"])
    for node_name, lcc in features["lcc_per_node"].items():
        assert lcc == pytest.approx(1.0), f"{node_name} LCC should be 1.0 in complete graph"


def test_star_graph_has_lcc_zero_at_leaves():
    # Hub + 3 leaves — no triangles at leaves
    edges = [("hub", "l1", 1.0), ("hub", "l2", 1.0), ("hub", "l3", 1.0)]
    g = build_graph(edges)
    features = compute_density_features(g, ["hub", "l1", "l2", "l3"])
    for leaf in ["l1", "l2", "l3"]:
        assert features["lcc_per_node"][leaf] == pytest.approx(0.0)


def test_mean_lcc_returned():
    edges = [("a", "b", 1.0), ("b", "c", 1.0), ("a", "c", 1.0)]
    g = build_graph(edges)
    features = compute_density_features(g, ["a", "b", "c"])
    assert "mean_lcc" in features
    assert features["mean_lcc"] == pytest.approx(1.0)
