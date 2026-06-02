# SPDX-License-Identifier: AGPL-3.0-only
"""Unit tests for shared.signing — HMAC + replay protection."""
from __future__ import annotations

from datetime import datetime, timedelta, timezone
from unittest.mock import AsyncMock

import pytest

from shared.signing import (
    HEADER_NONCE,
    HEADER_SIGNATURE,
    HEADER_TIMESTAMP,
    InvalidSignatureError,
    MissingSignatureError,
    ReplayCache,
    ReplayedMessageError,
    SigningConfig,
    StaleMessageError,
    compute_signature,
    sign_payload,
    verify_headers,
)


@pytest.fixture
def config() -> SigningConfig:
    """Config with a known 32-byte hex key + 300s skew window."""
    key_hex = "00" * 32
    return SigningConfig(
        primary_key=bytes.fromhex(key_hex),
        accepted_keys=(bytes.fromhex(key_hex),),
        required=True,
        max_skew_seconds=300,
        primary_key_id="00000000",
    )


def test_sign_payload_round_trip(config: SigningConfig) -> None:
    body = b'{"observation_id":"abc","platform":"x_twitter"}'
    headers = sign_payload(config, body)
    assert headers[HEADER_SIGNATURE]
    assert headers[HEADER_TIMESTAMP]
    assert headers[HEADER_NONCE]

    ts, nonce = verify_headers(config, body, headers)
    assert ts == headers[HEADER_TIMESTAMP]
    assert nonce == headers[HEADER_NONCE]


def test_verify_rejects_tampered_body(config: SigningConfig) -> None:
    body = b"original"
    headers = sign_payload(config, body)
    tampered = body + b"-evil"

    with pytest.raises(InvalidSignatureError):
        verify_headers(config, tampered, headers)


def test_verify_rejects_missing_headers(config: SigningConfig) -> None:
    with pytest.raises(MissingSignatureError):
        verify_headers(config, b"x", {})


def test_verify_rejects_stale_timestamp(config: SigningConfig) -> None:
    """An old timestamp must fail the skew check."""
    body = b"payload"
    old_ts = (datetime.now(timezone.utc) - timedelta(seconds=400)).strftime(
        "%Y-%m-%dT%H:%M:%SZ"
    )
    nonce = "deadbeef"
    sig = compute_signature(config.primary_key, body, old_ts, nonce)
    headers = {
        HEADER_SIGNATURE: sig,
        HEADER_TIMESTAMP: old_ts,
        HEADER_NONCE: nonce,
    }
    with pytest.raises(StaleMessageError):
        verify_headers(config, body, headers)


def test_verify_rejects_future_timestamp(config: SigningConfig) -> None:
    """Timestamps more than 60s in the future are clock-skew failures."""
    body = b"payload"
    future = (datetime.now(timezone.utc) + timedelta(seconds=120)).strftime(
        "%Y-%m-%dT%H:%M:%SZ"
    )
    sig = compute_signature(config.primary_key, body, future, "cafebabe")
    headers = {
        HEADER_SIGNATURE: sig,
        HEADER_TIMESTAMP: future,
        HEADER_NONCE: "cafebabe",
    }
    with pytest.raises(StaleMessageError):
        verify_headers(config, body, headers)


def test_old_keys_accepted_during_rotation(config: SigningConfig) -> None:
    """A signature from the OLD key still verifies until rotation completes."""
    new_key = bytes.fromhex("11" * 32)
    old_key = config.primary_key
    rotated = SigningConfig(
        primary_key=new_key,
        accepted_keys=(new_key, old_key),
        required=True,
        max_skew_seconds=300,
        primary_key_id="11111111",
    )
    body = b"rotation-friendly"
    headers = sign_payload(config, body)  # Signed with OLD key
    verify_headers(rotated, body, headers)  # Accepted by NEW config


def test_optional_signing_when_disabled() -> None:
    """If required=False and no key, sign_payload returns no headers."""
    cfg = SigningConfig(
        primary_key=None,
        accepted_keys=(),
        required=False,
        max_skew_seconds=300,
        primary_key_id="",
    )
    assert sign_payload(cfg, b"x") == {}
    # Unsigned message accepted (returns empty strings).
    ts, nonce = verify_headers(cfg, b"x", None)
    assert ts == ""
    assert nonce == ""


def test_required_signing_with_missing_key_raises() -> None:
    """required=True + no key must refuse to publish."""
    from shared.signing import SigningError
    cfg = SigningConfig(
        primary_key=None,
        accepted_keys=(),
        required=True,
        max_skew_seconds=300,
        primary_key_id="",
    )
    with pytest.raises(SigningError):
        sign_payload(cfg, b"any")


@pytest.mark.asyncio
async def test_replay_cache_detects_duplicate() -> None:
    redis = AsyncMock()
    # First call: nonce is fresh; second: already exists.
    redis.set.side_effect = [True, None]
    cache = ReplayCache(redis, ttl_seconds=300)

    assert await cache.check_and_record("nonce-1") is True
    assert await cache.check_and_record("nonce-1") is False
    # NX+EX semantics: confirm we passed nx=True and ex=300.
    args, kwargs = redis.set.call_args
    assert kwargs.get("nx") is True
    assert kwargs.get("ex") == 300


def test_signature_includes_timestamp_and_nonce(config: SigningConfig) -> None:
    """Same body + different timestamps must produce different signatures."""
    body = b"static"
    ts1 = "2026-01-01T00:00:00Z"
    ts2 = "2026-01-01T00:00:01Z"
    sig1 = compute_signature(config.primary_key, body, ts1, "abc")
    sig2 = compute_signature(config.primary_key, body, ts2, "abc")
    sig3 = compute_signature(config.primary_key, body, ts1, "xyz")
    assert sig1 != sig2
    assert sig1 != sig3
