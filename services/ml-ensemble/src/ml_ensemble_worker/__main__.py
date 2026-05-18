# SPDX-License-Identifier: AGPL-3.0-only
"""Entry point: ``python -m ml_ensemble_worker``."""
from __future__ import annotations

import asyncio

from .worker import MLEnsembleWorker


def main() -> None:
    worker = MLEnsembleWorker()
    worker.run()


if __name__ == "__main__":
    main()
