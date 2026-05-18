# SPDX-License-Identifier: AGPL-3.0-only
"""Entry point: ``python -m cognitive_worker``."""
from __future__ import annotations

import asyncio

from .worker import CognitiveWorker


def main() -> None:
    worker = CognitiveWorker()
    asyncio.run(worker.start())


if __name__ == "__main__":
    main()
