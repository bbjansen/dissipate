# SPDX-License-Identifier: AGPL-3.0-only
"""Pytest configuration for ML ensemble worker tests."""
from __future__ import annotations

import sys
from pathlib import Path

# Ensure src directories are on the path so imports work without installation
#   ml_ensemble/tests/ -> ml_ensemble/src (for ml_ensemble_worker package)
#   ml_ensemble/tests/ -> python-workers/ (parent of shared/ for `from shared.x`)
#   ml_ensemble/tests/ -> services/shared (parent dir containing dissipate_shared/)
_ML_SRC = Path(__file__).resolve().parent.parent / "src"
_PYTHON_WORKERS = Path(__file__).resolve().parent.parent.parent
_SERVICES_SHARED = Path(__file__).resolve().parent.parent.parent.parent / "shared"

for p in (_ML_SRC, _PYTHON_WORKERS, _SERVICES_SHARED):
    sp = str(p)
    if sp not in sys.path:
        sys.path.insert(0, sp)
