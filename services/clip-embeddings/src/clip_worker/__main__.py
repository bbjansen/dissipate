# SPDX-License-Identifier: AGPL-3.0-only
"""Entry point: ``python -m clip_worker``."""
from clip_worker.worker import CLIPWorker


def main() -> None:
    CLIPWorker().run()


if __name__ == "__main__":
    main()
