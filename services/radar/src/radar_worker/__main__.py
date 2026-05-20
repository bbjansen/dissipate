# SPDX-License-Identifier: AGPL-3.0-only
"""Entry point: ``python -m radar_worker``."""
from __future__ import annotations

import asyncio

from .worker import RadarWorker


def main() -> None:
    worker = RadarWorker()
    asyncio.run(worker.start())


if __name__ == "__main__":
    main()
