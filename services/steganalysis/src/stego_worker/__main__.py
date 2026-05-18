# SPDX-License-Identifier: AGPL-3.0-only
"""Entry point: ``python -m stego_worker``."""
from stego_worker.worker import SteganalysisWorker


def main() -> None:
    SteganalysisWorker().run()


if __name__ == "__main__":
    main()
