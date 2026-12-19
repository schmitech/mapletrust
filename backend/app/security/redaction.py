"""Helpers that keep sensitive values out of logs and telemetry."""

import re

_UUID = re.compile(r"[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}")
_LONG_NUMBER = re.compile(r"(?<=/)\d{3,}(?=/|$)")
_UNSAFE = re.compile(r"[^A-Za-z0-9/._~:{}\-]")
MAX_PATH_LENGTH = 120


def sanitize_path(raw_path: str) -> str:
    """Return a display-safe path: no query string, identifiers collapsed, bounded length."""
    path = raw_path.split("?", 1)[0].split("#", 1)[0] or "/"
    path = _UUID.sub("{id}", path)
    path = _LONG_NUMBER.sub("{n}", path)
    path = _UNSAFE.sub("_", path)
    if len(path) > MAX_PATH_LENGTH:
        path = path[: MAX_PATH_LENGTH - 1] + "…"
    return path


def module_for_path(sanitized: str) -> str:
    parts = [p for p in sanitized.split("/") if p]
    if len(parts) >= 3 and parts[0] == "api" and parts[1] == "v1":
        return parts[2][:24]
    if parts and parts[0] in {"docs", "openapi.json"}:
        return "docs"
    if parts and parts[0] == "health":
        return "health"
    return "other"


def mask_email(email: str | None) -> str | None:
    if not email:
        return None
    email = email.strip()[:254]
    if "@" not in email:
        return "***"
    local, _, domain = email.partition("@")
    return f"{local[:1]}***@{_UNSAFE.sub('_', domain)[:60]}"


SENSITIVE_KEYS = {"password", "current_password", "new_password", "token", "cookie", "authorization", "csrf"}


def scrub(attrs: dict) -> dict:
    """Drop keys that could carry secrets; stringify and bound values."""
    clean = {}
    for key, value in attrs.items():
        if any(s in key.lower() for s in SENSITIVE_KEYS):
            continue
        if isinstance(value, (int, float, bool)) or value is None:
            clean[key] = value
        else:
            clean[key] = str(value)[:200]
    return clean
