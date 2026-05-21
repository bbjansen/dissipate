# SPDX-License-Identifier: AGPL-3.0-only
"""Lightweight HTTP health check server for Python workers.

Runs alongside the main aio-pika consumer loop to expose liveness
and readiness probes for container orchestration and monitoring.

Routes:
    GET /health/live   -- 200 if the process is alive
    GET /health/ready  -- 200 if AMQP + DB are connected, 503 otherwise

Port defaults to 8080, configurable via HEALTH_PORT env var.
"""
from __future__ import annotations

import asyncio
import logging
import os
from typing import Any, Callable, Optional

from aiohttp import web

logger = logging.getLogger("health")

DEFAULT_PORT = 8080


def _get_health_port() -> int:
    return int(os.environ.get("HEALTH_PORT", str(DEFAULT_PORT)))


class HealthServer:
    """Minimal aiohttp server exposing /health/live and /health/ready."""

    def __init__(
        self,
        worker_name: str,
        *,
        amqp_check: Optional[Callable[[], bool]] = None,
        db_check: Optional[Callable[[], bool]] = None,
        extra_checks: Optional[dict[str, Callable[[], bool]]] = None,
    ) -> None:
        self._worker_name = worker_name
        self._amqp_check = amqp_check
        self._db_check = db_check
        self._extra_checks = extra_checks or {}
        self._runner: Optional[web.AppRunner] = None

    async def _handle_live(self, request: web.Request) -> web.Response:
        return web.json_response(
            {"status": "alive", "worker": self._worker_name},
            status=200,
        )

    async def _handle_ready(self, request: web.Request) -> web.Response:
        checks: dict[str, Any] = {}

        if self._amqp_check is not None:
            checks["amqp"] = self._amqp_check()
        if self._db_check is not None:
            checks["db"] = self._db_check()
        for name, check_fn in self._extra_checks.items():
            checks[name] = check_fn()

        all_ok = all(checks.values()) if checks else True
        checks["status"] = "healthy" if all_ok else "degraded"
        checks["worker"] = self._worker_name

        status_code = 200 if all_ok else 503
        return web.json_response(checks, status=status_code)

    async def start(self) -> None:
        port = _get_health_port()
        app = web.Application()
        app.router.add_get("/health/live", self._handle_live)
        app.router.add_get("/health/ready", self._handle_ready)

        self._runner = web.AppRunner(app, access_log=None)
        await self._runner.setup()

        site = web.TCPSite(self._runner, "0.0.0.0", port)
        await site.start()
        logger.info("Health server listening on port %d for worker %s", port, self._worker_name)

    async def stop(self) -> None:
        if self._runner is not None:
            await self._runner.cleanup()
            self._runner = None


def start_health_server(
    worker_name: str,
    *,
    amqp_check: Optional[Callable[[], bool]] = None,
    db_check: Optional[Callable[[], bool]] = None,
    extra_checks: Optional[dict[str, Callable[[], bool]]] = None,
) -> tuple[HealthServer, asyncio.Task]:
    """Create and start a HealthServer as a background task.

    Returns the server instance and the task so callers can cancel/stop
    during shutdown.
    """
    server = HealthServer(
        worker_name,
        amqp_check=amqp_check,
        db_check=db_check,
        extra_checks=extra_checks,
    )
    task = asyncio.create_task(server.start())
    return server, task
