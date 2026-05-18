# SPDX-License-Identifier: AGPL-3.0-only
"""CLIP ViT-B/32 embedding generation using open_clip."""
from __future__ import annotations

import os

import numpy as np
import open_clip
import structlog
import torch
from PIL import Image

logger = structlog.get_logger()

# Resolve device: GPU when available, CPU otherwise
_DEVICE = "cuda" if torch.cuda.is_available() else "cpu"

# Lazy-loaded model and transform
_model = None
_preprocess = None


def _load_model() -> tuple:
    global _model, _preprocess
    if _model is None:
        model_name = os.environ.get("CLIP_MODEL_NAME", "ViT-B-32")
        pretrained = os.environ.get("CLIP_PRETRAINED", "laion2b_s34b_b79k")
        logger.info(
            "clip.loading_model",
            model=model_name,
            pretrained=pretrained,
            device=_DEVICE,
        )
        _model, _, _preprocess = open_clip.create_model_and_transforms(
            model_name, pretrained=pretrained, device=_DEVICE,
        )
        _model.eval()
        logger.info("clip.model_loaded", device=_DEVICE)
    return _model, _preprocess


def generate_embedding(image: Image.Image) -> np.ndarray:
    """Generate a 512-dim CLIP embedding for the given PIL Image.

    Returns a numpy float32 array of shape (512,).
    """
    model, preprocess = _load_model()
    tensor = preprocess(image).unsqueeze(0).to(_DEVICE)  # type: ignore[union-attr]

    with torch.no_grad():
        features = model.encode_image(tensor)
        features /= features.norm(dim=-1, keepdim=True)

    embedding = features.cpu().numpy().flatten().astype(np.float32)
    assert embedding.shape == (512,), f"Unexpected embedding shape: {embedding.shape}"
    return embedding
