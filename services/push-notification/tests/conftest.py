"""Pytest configuration for push notification worker tests."""
from __future__ import annotations

import sys
from pathlib import Path

_PUSH_SRC = Path(__file__).resolve().parent.parent / "src"

if str(_PUSH_SRC) not in sys.path:
    sys.path.insert(0, str(_PUSH_SRC))
