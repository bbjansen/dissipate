# SPDX-License-Identifier: AGPL-3.0-only
"""HMAC-SHA256 message signing for inter-worker RabbitMQ traffic.

Threat model
============
RabbitMQ does not authenticate publishers per-message; any account with
``write`` permission on an exchange can inject arbitrary payloads.  Workers
must therefore verify that messages originate from a trusted publisher
before processing.  This module provides:

* ``sign_payload`` — compute the HMAC over the raw message body, returning
  the header set to attach to the AMQP message.
* ``verify_headers`` — extract and validate signature + timestamp headers
  using ``hmac.compare_digest`` (constant-time compare).
* ``ReplayCache`` — Redis-backed nonce store rejecting duplicates within a
  configurable window.

Configuration
=============
``MQ_SIGNING_KEY``        — primary HMAC key (hex string).  Required when
                            ``MQ_SIGNING_REQUIRED=true``.
``MQ_SIGNING_KEYS_OLD``   — optional comma-separated list of previously
                            valid keys, accepted on verify only.  Enables
                            zero-downtime key rotation.
``MQ_SIGNING_REQUIRED``   — ``true`` (default) to reject unsigned/invalid
                            messages.  ``false`` enables a permissive
                            grace-period rollout.
``MQ_SIGNING_MAX_SKEW_S`` — reject messages whose timestamp falls outside
                            ``[now - skew, now + 60s]``.  Default 300.

Key rotation
============
1.  Generate a new key (``openssl rand -hex 32``) and add it to
    ``MQ_SIGNING_KEYS_OLD`` on every consumer.  Redeploy consumers.
2.  Once all consumers are running with the new key in ``OLD``, swap
    ``MQ_SIGNING_KEY`` on publishers to the new value.  Redeploy publishers.
3.  After one window of grace, drop the old key from ``MQ_SIGNING_KEYS_OLD``
    everywhere and redeploy.
"""
from __future__ import annotations

import hashlib
import hmac
import os
from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Optional

# Header names — kept short to minimise wire overhead.  Mirror the
# TypeScript publisher in ``libs/common/rabbitmq``.
HEADER_SIGNATURE = "x-signature"
HEADER_TIMESTAMP = "x-timestamp"
HEADER_KEY_ID = "x-key-id"
HEADER_NONCE = "x-nonce"


class SigningError(Exception):
    """Raised for any signing/verification failure."""


class MissingSignatureError(SigningError):
    pass


class InvalidSignatureError(SigningError):
    pass


class StaleMessageError(SigningError):
    pass


class ReplayedMessageError(SigningError):
    pass


def _hex_key(value: str) -> bytes:
    """Decode a hex key, falling back to UTF-8 bytes for short dev keys.

    Production keys are 64 hex chars (32 bytes).  We accept raw bytes
    silently because rejecting non-hex would break local quickstarts.
    """
    try:
        return bytes.fromhex(value)
    except ValueError:
        return value.encode("utf-8")


@dataclass(frozen=True)
class SigningConfig:
    """Resolved signing configuration for a worker process."""

    primary_key: Optional[bytes]
    accepted_keys: tuple[bytes, ...]
    required: bool
    max_skew_seconds: int
    primary_key_id: str

    @classmethod
    def from_env(cls) -> "SigningConfig":
        primary = os.environ.get("MQ_SIGNING_KEY", "").strip()
        old = os.environ.get("MQ_SIGNING_KEYS_OLD", "").strip()
        required_env = os.environ.get("MQ_SIGNING_REQUIRED", "true").strip().lower()
        required = required_env not in ("0", "false", "no", "off")
        max_skew = int(os.environ.get("MQ_SIGNING_MAX_SKEW_S", "300"))

        primary_bytes: Optional[bytes] = _hex_key(primary) if primary else None
        accepted: list[bytes] = []
        if primary_bytes is not None:
            accepted.append(primary_bytes)
        if old:
            for chunk in old.split(","):
                chunk = chunk.strip()
                if chunk:
                    accepted.append(_hex_key(chunk))

        # Use the first 8 chars of the SHA-256 of the primary key as a
        # short identifier.  Lets logs distinguish key versions without
        # leaking the secret.
        key_id = ""
        if primary_bytes is not None:
            key_id = hashlib.sha256(primary_bytes).hexdigest()[:8]

        return cls(
            primary_key=primary_bytes,
            accepted_keys=tuple(accepted),
            required=required,
            max_skew_seconds=max_skew,
            primary_key_id=key_id,
        )


def compute_signature(key: bytes, body: bytes, timestamp: str, nonce: str) -> str:
    """Compute HMAC-SHA256 over ``timestamp || \\n || nonce || \\n || body``.

    Including the timestamp and nonce in the signed payload prevents an
    attacker from copying just the signature header onto a different body
    or extending the message's validity.
    """
    mac = hmac.new(key, digestmod=hashlib.sha256)
    mac.update(timestamp.encode("ascii"))
    mac.update(b"\n")
    mac.update(nonce.encode("ascii"))
    mac.update(b"\n")
    mac.update(body)
    return mac.hexdigest()


def _new_nonce() -> str:
    """Generate a 128-bit random nonce, hex-encoded."""
    return os.urandom(16).hex()


def _now_iso() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def sign_payload(config: SigningConfig, body: bytes) -> dict[str, str]:
    """Return the AMQP headers to attach to ``body``.

    Returns an empty dict when signing is disabled (``MQ_SIGNING_REQUIRED=false``
    and no key configured) so publishers can opt out cleanly during rollout.
    """
    if config.primary_key is None:
        if config.required:
            raise SigningError(
                "MQ_SIGNING_KEY is not configured but MQ_SIGNING_REQUIRED=true"
            )
        return {}

    timestamp = _now_iso()
    nonce = _new_nonce()
    signature = compute_signature(config.primary_key, body, timestamp, nonce)
    headers: dict[str, str] = {
        HEADER_SIGNATURE: signature,
        HEADER_TIMESTAMP: timestamp,
        HEADER_NONCE: nonce,
    }
    if config.primary_key_id:
        headers[HEADER_KEY_ID] = config.primary_key_id
    return headers


def _parse_timestamp(value: str) -> datetime:
    """Parse an RFC3339 timestamp, accepting both ``Z`` and ``+00:00`` suffixes."""
    if value.endswith("Z"):
        value = value[:-1] + "+00:00"
    return datetime.fromisoformat(value)


def verify_headers(
    config: SigningConfig,
    body: bytes,
    headers: Optional[dict[str, object]],
    *,
    now: Optional[datetime] = None,
) -> tuple[str, str]:
    """Validate the signature + timestamp on an incoming message.

    Returns ``(timestamp, nonce)`` on success so callers can record the
    nonce in a replay cache.

    Raises ``MissingSignatureError`` / ``InvalidSignatureError`` /
    ``StaleMessageError`` on any verification failure.  When
    ``MQ_SIGNING_REQUIRED`` is false the helper returns synthetic values
    instead of raising on missing signatures (still raises on *invalid*
    signatures — silent acceptance of forged signatures would be worse
    than no signing at all).
    """
    hdrs = headers or {}
    raw_sig = hdrs.get(HEADER_SIGNATURE)
    raw_ts = hdrs.get(HEADER_TIMESTAMP)
    raw_nonce = hdrs.get(HEADER_NONCE)

    if raw_sig is None or raw_ts is None or raw_nonce is None:
        if not config.required:
            return "", ""
        raise MissingSignatureError(
            f"Missing one of {HEADER_SIGNATURE}/{HEADER_TIMESTAMP}/{HEADER_NONCE}"
        )

    # aio-pika may surface header values as bytes — normalise to str.
    sig = raw_sig.decode() if isinstance(raw_sig, (bytes, bytearray)) else str(raw_sig)
    timestamp = (
        raw_ts.decode() if isinstance(raw_ts, (bytes, bytearray)) else str(raw_ts)
    )
    nonce = (
        raw_nonce.decode()
        if isinstance(raw_nonce, (bytes, bytearray))
        else str(raw_nonce)
    )

    if not config.accepted_keys:
        raise SigningError("No HMAC keys configured but message is signed")

    # Try every accepted key — constant-time across the whole set so an
    # attacker can't time-distinguish "old key" vs "no match".
    matched = False
    for candidate in config.accepted_keys:
        expected = compute_signature(candidate, body, timestamp, nonce)
        if hmac.compare_digest(expected, sig):
            matched = True
            # Don't break early; continue to keep timing flat.

    if not matched:
        raise InvalidSignatureError("HMAC mismatch")

    # Timestamp window check.  Reject anything older than max_skew or
    # more than 60 seconds in the future (clock skew tolerance).
    try:
        ts = _parse_timestamp(timestamp)
    except ValueError as exc:
        raise InvalidSignatureError(f"Malformed timestamp {timestamp!r}") from exc

    if ts.tzinfo is None:
        ts = ts.replace(tzinfo=timezone.utc)

    current = now or datetime.now(timezone.utc)
    age = (current - ts).total_seconds()
    if age > config.max_skew_seconds:
        raise StaleMessageError(
            f"Message age {age:.0f}s exceeds limit {config.max_skew_seconds}s"
        )
    if age < -60:
        raise StaleMessageError(f"Message timestamp {age:.0f}s in the future")

    return timestamp, nonce


class ReplayCache:
    """Redis-backed nonce store enforcing single-use semantics.

    Each verified nonce is recorded with TTL = ``max_skew_seconds`` so the
    cache size stays bounded even under high load.  ``check_and_record``
    uses ``SET NX EX`` for atomic test-and-set across multiple consumer
    replicas.
    """

    KEY_PREFIX = "mq:nonce:"

    def __init__(self, redis_client, ttl_seconds: int) -> None:
        self._redis = redis_client
        self._ttl = max(1, ttl_seconds)

    async def check_and_record(self, nonce: str) -> bool:
        """Return True if ``nonce`` is fresh (first sighting), False on replay."""
        if not nonce:
            # Signing disabled — caller checked already.
            return True
        key = f"{self.KEY_PREFIX}{nonce}"
        ok = await self._redis.set(key, "1", nx=True, ex=self._ttl)
        return bool(ok)
