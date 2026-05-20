# SPDX-License-Identifier: AGPL-3.0-only
"""Audio fingerprinting for video/audio coordination detection.

Stub implementation — detects video/audio content and computes basic
spectral fingerprint using librosa (if available). Full implementation
requires GPU-accelerated audio embedding model.
"""
from __future__ import annotations

import structlog

log = structlog.get_logger()


def is_audio_content(media_url: str, media_type: str | None = None) -> bool:
    """Check if the media URL points to audio/video content."""
    audio_exts = {".mp3", ".wav", ".ogg", ".aac", ".flac", ".m4a"}
    video_exts = {".mp4", ".webm", ".mov", ".avi", ".mkv"}

    url_lower = media_url.lower().split("?")[0]
    for ext in audio_exts | video_exts:
        if url_lower.endswith(ext):
            return True

    if media_type and any(t in media_type for t in ["audio", "video"]):
        return True

    return False


async def compute_audio_fingerprint(media_path: str) -> dict | None:
    """Compute audio fingerprint from a media file.

    Uses chromagram-based fingerprinting if librosa is available.
    Returns None if librosa is not installed or file has no audio track.
    """
    try:
        import librosa
        import numpy as np
    except ImportError:
        log.debug("librosa_not_available")
        return None

    try:
        y, sr = librosa.load(media_path, sr=22050, duration=30)  # First 30 seconds

        # Chromagram fingerprint (12 chroma bins)
        chroma = librosa.feature.chroma_cqt(y=y, sr=sr)
        chroma_mean = chroma.mean(axis=1).tolist()  # 12-dim summary

        # Spectral centroid (brightness)
        spectral_centroid = float(
            librosa.feature.spectral_centroid(y=y, sr=sr).mean()
        )

        # Tempo
        tempo, _ = librosa.beat.beat_track(y=y, sr=sr)

        return {
            "chroma_fingerprint": [round(c, 4) for c in chroma_mean],
            "spectral_centroid": round(spectral_centroid, 2),
            "tempo_bpm": round(float(tempo), 1),
            "duration_seconds": round(len(y) / sr, 1),
        }
    except Exception as exc:
        log.debug("audio_fingerprint_failed", error=str(exc))
        return None
