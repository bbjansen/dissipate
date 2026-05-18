# SPDX-License-Identifier: AGPL-3.0-only
"""Steganalysis model loader and inference.

Uses an EfficientNet-based binary classifier.  When the model weights
file does not exist on disk the module falls back to a stub that always
returns score=0.0 (clean) — the real weights ship later.
"""
from __future__ import annotations

import os
from typing import Optional

import numpy as np
import structlog
import torch
from PIL import Image
from torchvision import transforms

logger = structlog.get_logger()

_DEVICE = "cuda" if torch.cuda.is_available() else "cpu"
_MODEL_PATH = os.environ.get(
    "STEGO_MODEL_PATH",
    os.path.join(os.path.dirname(__file__), "..", "..", "models", "stego_efficientnet.pt"),
)

_model: Optional[torch.nn.Module] = None
_stub_mode: bool = False

# Standard ImageNet normalization for EfficientNet
_transform = transforms.Compose([
    transforms.Resize((224, 224)),
    transforms.ToTensor(),
    transforms.Normalize(mean=[0.485, 0.456, 0.406], std=[0.229, 0.224, 0.225]),
])


def _load_model() -> None:
    global _model, _stub_mode
    if _model is not None or _stub_mode:
        return

    abs_path = os.path.abspath(_MODEL_PATH)
    if not os.path.isfile(abs_path):
        logger.warning(
            "stego.model_not_found",
            path=abs_path,
            msg="Using stub (score=0.0) until real model weights are provided",
        )
        _stub_mode = True
        return

    logger.info("stego.loading_model", path=abs_path, device=_DEVICE)
    try:
        from efficientnet_pytorch import EfficientNet  # type: ignore[import-untyped]

        _model = EfficientNet.from_name("efficientnet-b0", num_classes=1)
        state = torch.load(abs_path, map_location=_DEVICE, weights_only=True)
        _model.load_state_dict(state)
        _model.to(_DEVICE).eval()
        logger.info("stego.model_loaded", device=_DEVICE)
    except Exception as exc:
        logger.error("stego.model_load_failed", error=str(exc))
        _stub_mode = True


def predict(image: Image.Image) -> float:
    """Return steganalysis confidence score in [0.0, 1.0].

    0.0 = clean, 1.0 = high confidence of steganographic payload.
    """
    _load_model()

    if _stub_mode:
        return 0.0

    assert _model is not None
    tensor = _transform(image).unsqueeze(0).to(_DEVICE)  # type: ignore[union-attr]
    with torch.no_grad():
        logit = _model(tensor)
        score = torch.sigmoid(logit).item()
    return float(np.clip(score, 0.0, 1.0))
