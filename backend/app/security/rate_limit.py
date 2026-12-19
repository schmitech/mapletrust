"""Rate limiting built on the `limits` library (moving-window strategy)."""

from limits import RateLimitItem, parse
from limits.storage import MemoryStorage
from limits.strategies import MovingWindowRateLimiter

from app.core.config import get_settings
from app.core.errors import AppError
from app.services.telemetry import telemetry

_storage = MemoryStorage()
_limiter = MovingWindowRateLimiter(_storage)


def _item(name: str) -> RateLimitItem:
    s = get_settings()
    return parse(getattr(s, f"rate_limit_{name}"))


def hit(name: str, key: str) -> tuple[bool, int]:
    """Consume one unit of the named limit. Returns (allowed, retry_after_seconds)."""
    if not get_settings().rate_limit_enabled:
        return True, 0
    item = _item(name)
    if _limiter.hit(item, name, key):
        return True, 0
    reset_at, _ = _limiter.get_window_stats(item, name, key)
    import time

    return False, max(1, int(reset_at - time.time()))


def enforce(name: str, key: str) -> None:
    allowed, retry_after = hit(name, key)
    if not allowed:
        telemetry.record_event(
            "rate_limit.exceeded", f"Rate limit '{name}' exceeded", severity="warning", limit=name
        )
        raise AppError(
            429,
            "rate_limited",
            "Too many requests. Please wait before trying again.",
            headers={"Retry-After": str(retry_after)},
        )


def reset_all() -> None:
    _storage.reset()
