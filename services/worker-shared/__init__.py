# SPDX-License-Identifier: AGPL-3.0-only
"""Shared utilities for Python feature workers.

Submodules:
    base_worker  — abstract consumer loop with pydantic gate and signing
    config       — env-driven settings (per-service RabbitMQ credentials)
    db           — asyncpg pool factory
    events       — Pydantic models for inter-worker payloads
    health       — HTTP /healthz endpoint shared by every worker
    signing      — HMAC-SHA256 publish/verify + replay protection
    validation   — Pydantic validation with automatic dead-lettering
"""
