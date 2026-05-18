# SPDX-License-Identifier: AGPL-3.0-only
"""Pytest configuration for cognitive worker tests."""
from __future__ import annotations

import sys
from pathlib import Path

# Ensure src directories are on the path so imports work without installation
#   cognitive/tests/ -> cognitive/src (for cognitive_worker package)
#   cognitive/tests/ -> python-workers/ (parent of shared/ for `from shared.x`)
#   cognitive/tests/ -> services/shared (parent dir containing dissipate_shared/)
_COGNITIVE_SRC = Path(__file__).resolve().parent.parent / "src"
_PYTHON_WORKERS = Path(__file__).resolve().parent.parent.parent
_SERVICES_SHARED = Path(__file__).resolve().parent.parent.parent.parent / "shared"

for p in (_COGNITIVE_SRC, _PYTHON_WORKERS, _SERVICES_SHARED):
    sp = str(p)
    if sp not in sys.path:
        sys.path.insert(0, sp)
