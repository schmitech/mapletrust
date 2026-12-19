"""Outermost ASGI middleware: correlation IDs, timing, telemetry, security
headers, global API rate limiting and a safe last-resort error response."""

import json
import logging
import re
import time
import uuid

from starlette.datastructures import Headers, MutableHeaders
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from app.core.context import client_ip_var, correlation_id_var
from app.security import rate_limit
from app.security.redaction import module_for_path, sanitize_path
from app.services.telemetry import TelemetryStore

access_log = logging.getLogger("mapletrust.access")
error_log = logging.getLogger("mapletrust.errors")

_VALID_CID = re.compile(r"^[A-Za-z0-9\-]{8,64}$")

SECURITY_HEADERS = {
    "x-content-type-options": "nosniff",
    "x-frame-options": "DENY",
    "referrer-policy": "no-referrer",
    "content-security-policy": "default-src 'none'; frame-ancestors 'none'",
    "permissions-policy": "camera=(), microphone=(), geolocation=(), payment=()",
    "cross-origin-opener-policy": "same-origin",
    "cross-origin-resource-policy": "same-origin",
}


def _json_error(status: int, code: str, message: str, cid: str) -> bytes:
    return json.dumps(
        {"error": {"code": code, "message": message}, "request_id": cid}
    ).encode()


class RequestContextMiddleware:
    def __init__(self, app: ASGIApp, store: TelemetryStore, rate_limit_api: bool = True):
        self.app = app
        self.store = store
        self.rate_limit_api = rate_limit_api

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        start = time.perf_counter()
        headers = Headers(scope=scope)
        incoming = headers.get("x-request-id", "")
        cid = incoming if _VALID_CID.match(incoming) else uuid.uuid4().hex
        client_ip = scope.get("client")[0] if scope.get("client") else None
        cid_token = correlation_id_var.set(cid)
        ip_token = client_ip_var.set(client_ip)
        raw_path = scope.get("path", "/")
        is_api = raw_path.startswith("/api/")
        state = {"status": 500, "started": False}

        async def send_wrapper(message: Message) -> None:
            if message["type"] == "http.response.start":
                state["status"] = message["status"]
                state["started"] = True
                h = MutableHeaders(scope=message)
                h["x-request-id"] = cid
                for name, value in SECURITY_HEADERS.items():
                    if name not in h:
                        h[name] = value
                if is_api and "cache-control" not in h:
                    h["cache-control"] = "no-store"
            await send(message)

        async def send_json(status: int, body: bytes, extra: dict[str, str] | None = None):
            hdrs = [(b"content-type", b"application/json")]
            for k, v in (extra or {}).items():
                hdrs.append((k.encode(), v.encode()))
            await send_wrapper({"type": "http.response.start", "status": status, "headers": hdrs})
            await send_wrapper({"type": "http.response.body", "body": body})

        try:
            limited = False
            if is_api and self.rate_limit_api and client_ip:
                allowed, retry_after = rate_limit.hit("api", client_ip)
                if not allowed:
                    limited = True
                    self.store.record_event(
                        "rate_limit.exceeded",
                        "Rate limit 'api' exceeded",
                        severity="warning",
                        limit="api",
                    )
                    await send_json(
                        429,
                        _json_error(429, "rate_limited", "Too many requests. Please wait before trying again.", cid),
                        {"retry-after": str(retry_after)},
                    )
            if not limited:
                await self.app(scope, receive, send_wrapper)
        except Exception as exc:  # last-resort handler: never leak internals
            error_log.error("Unhandled application exception", exc_info=exc)
            self.store.record_event(
                "app.exception",
                "Unhandled application exception",
                severity="error",
                exception_type=type(exc).__name__,
                path=sanitize_path(raw_path),
            )
            if not state["started"]:
                await send_json(500, _json_error(500, "internal_error", "An unexpected error occurred.", cid))
            state["status"] = 500
        finally:
            duration_ms = (time.perf_counter() - start) * 1000
            role = (scope.get("state") or {}).get("auth_role")
            path = sanitize_path(raw_path)
            method = scope.get("method", "GET")[:10]
            self.store.record_request(
                method=method,
                path=path,
                module=module_for_path(path),
                status=state["status"],
                duration_ms=duration_ms,
                correlation_id=cid,
                role=role,
            )
            access_log.info(
                "request",
                extra={
                    "method": method,
                    "path": path,
                    "status": state["status"],
                    "duration_ms": round(duration_ms, 2),
                    "role": role,
                    "client_ip": client_ip,
                },
            )
            correlation_id_var.reset(cid_token)
            client_ip_var.reset(ip_token)
