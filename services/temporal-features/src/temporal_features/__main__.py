# SPDX-License-Identifier: AGPL-3.0-only
"""Entry point: ``python -m temporal_features``."""
from temporal_features.worker import TemporalFeatureWorker


def main() -> None:
    TemporalFeatureWorker().run()


if __name__ == "__main__":
    main()
