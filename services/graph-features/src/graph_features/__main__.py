# SPDX-License-Identifier: AGPL-3.0-only
"""Entry point: ``python -m graph_features``."""
from graph_features.worker import GraphFeatureWorker


def main() -> None:
    GraphFeatureWorker().run()


if __name__ == "__main__":
    main()
