# SPDX-License-Identifier: AGPL-3.0-only
"""Entry point: ``python -m shield_worker``."""
from __future__ import annotations

import asyncio

from .worker import ShieldWorker


def main() -> None:
    worker = ShieldWorker()
    asyncio.run(worker.start())


if __name__ == "__main__":
    main()
