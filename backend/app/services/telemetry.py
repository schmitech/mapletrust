"""In-process runtime telemetry backing the presenter observability dashboard.

Everything recorded here originates from real request handling or real
application events. Nothing is generated, sampled synthetically or inferred.
Records never contain request bodies, query strings, headers, cookies or tokens.
"""

import logging
import math
import threading
import time
from collections import Counter, deque
from dataclasses import dataclass, field
from datetime import UTC, datetime

from app.core.config import get_settings
from app.core.context import correlation_id_var
from app.security.redaction import scrub

log = logging.getLogger("mapletrust.events")

WINDOW_SECONDS = 600


@dataclass
class _Bucket:
    count: int = 0
    s2xx: int = 0
    s3xx: int = 0
    s4xx: int = 0
    s5xx: int = 0
    durations: list[float] = field(default_factory=list)


def _p95(values: list[float]) -> float:
    if not values:
        return 0.0
    ordered = sorted(values)
    idx = max(0, math.ceil(0.95 * len(ordered)) - 1)
    return ordered[idx]


class TelemetryStore:
    def __init__(self, buffer_size: int = 2000):
        self._lock = threading.Lock()
        self._buffer_size = buffer_size
        self.reset()

    def reset(self) -> None:
        with getattr(self, "_lock", threading.Lock()):
            self.started_at = time.time()
            self._req_seq = 0
            self._evt_seq = 0
            self.requests: deque[dict] = deque(maxlen=self._buffer_size)
            self.events: deque[dict] = deque(maxlen=self._buffer_size)
            self.total = 0
            self.successful = 0
            self.client_errors = 0
            self.server_errors = 0
            self.duration_sum_ms = 0.0
            self.status_counts: Counter[int] = Counter()
            self.module_counts: Counter[str] = Counter()
            self.event_counts: Counter[str] = Counter()
            self.auth_successes = 0
            self.auth_failures = 0
            self.authz_denials = 0
            self.rate_limit_events = 0
            self._buckets: dict[int, _Bucket] = {}
            self._event_buckets: dict[int, Counter[str]] = {}

    # ------------------------------------------------------------------ writes
    def record_request(
        self,
        *,
        method: str,
        path: str,
        module: str,
        status: int,
        duration_ms: float,
        correlation_id: str | None,
        role: str | None,
    ) -> None:
        now = time.time()
        with self._lock:
            self._req_seq += 1
            self.requests.append(
                {
                    "seq": self._req_seq,
                    "timestamp": datetime.fromtimestamp(now, UTC).isoformat(),
                    "method": method,
                    "path": path,
                    "module": module,
                    "status": status,
                    "duration_ms": round(duration_ms, 2),
                    "correlation_id": correlation_id,
                    "role": role,
                }
            )
            self.total += 1
            self.duration_sum_ms += duration_ms
            self.status_counts[status] += 1
            self.module_counts[module] += 1
            if status < 400:
                self.successful += 1
            elif status < 500:
                self.client_errors += 1
            else:
                self.server_errors += 1
            sec = int(now)
            bucket = self._buckets.setdefault(sec, _Bucket())
            bucket.count += 1
            bucket.durations.append(duration_ms)
            klass = status // 100
            if klass == 2:
                bucket.s2xx += 1
            elif klass == 3:
                bucket.s3xx += 1
            elif klass == 4:
                bucket.s4xx += 1
            elif klass == 5:
                bucket.s5xx += 1
            self._prune(sec)

    def record_event(self, event_type: str, message: str, severity: str = "info", **attrs) -> None:
        now = time.time()
        clean = scrub(attrs)
        cid = correlation_id_var.get()
        with self._lock:
            self._evt_seq += 1
            self.events.append(
                {
                    "seq": self._evt_seq,
                    "timestamp": datetime.fromtimestamp(now, UTC).isoformat(),
                    "type": event_type,
                    "severity": severity,
                    "message": message[:200],
                    "correlation_id": cid,
                    "attributes": clean,
                }
            )
            self.event_counts[event_type] += 1
            if event_type == "auth.login_succeeded":
                self.auth_successes += 1
            elif event_type == "auth.login_failed":
                self.auth_failures += 1
            elif event_type == "authz.denied":
                self.authz_denials += 1
            elif event_type == "rate_limit.exceeded":
                self.rate_limit_events += 1
            self._event_buckets.setdefault(int(now), Counter())[event_type] += 1
            self._prune(int(now))
        log.info(message, extra={"event_type": event_type, "severity": severity, **clean})

    def _prune(self, now_sec: int) -> None:
        cutoff = now_sec - WINDOW_SECONDS
        for store in (self._buckets, self._event_buckets):
            if len(store) > WINDOW_SECONDS + 10:
                for key in [k for k in store if k < cutoff]:
                    del store[key]

    # ------------------------------------------------------------------- reads
    def metrics(self, active_sessions: int | None = None) -> dict:
        now = int(time.time())
        with self._lock:
            last10 = sum(self._buckets[s].count for s in range(now - 10, now) if s in self._buckets)
            recent = [
                d
                for s, b in self._buckets.items()
                if s >= now - 300
                for d in b.durations
            ]
            return {
                "uptime_seconds": int(time.time() - self.started_at),
                "total_requests": self.total,
                "requests_per_second": round(last10 / 10, 2),
                "successful_requests": self.successful,
                "client_errors": self.client_errors,
                "server_errors": self.server_errors,
                "avg_response_ms": round(self.duration_sum_ms / self.total, 2) if self.total else 0.0,
                "p95_response_ms": round(_p95(recent), 2),
                "active_sessions": active_sessions,
                "auth_successes": self.auth_successes,
                "auth_failures": self.auth_failures,
                "authz_denials": self.authz_denials,
                "rate_limit_events": self.rate_limit_events,
                "status_distribution": {str(k): v for k, v in sorted(self.status_counts.items())},
                "top_modules": [
                    {"module": m, "count": c} for m, c in self.module_counts.most_common(8)
                ],
                "event_counts": dict(self.event_counts),
            }

    def timeseries(self, window: int = 300, step: int = 5) -> list[dict]:
        now = int(time.time())
        start = now - window
        start -= start % step
        points = []
        with self._lock:
            for t in range(start, now + 1, step):
                agg = _Bucket()
                events = 0
                for s in range(t, t + step):
                    b = self._buckets.get(s)
                    if b:
                        agg.count += b.count
                        agg.s2xx += b.s2xx
                        agg.s3xx += b.s3xx
                        agg.s4xx += b.s4xx
                        agg.s5xx += b.s5xx
                        agg.durations.extend(b.durations)
                    eb = self._event_buckets.get(s)
                    if eb:
                        events += sum(eb.values())
                points.append(
                    {
                        "t": datetime.fromtimestamp(t, UTC).isoformat(),
                        "requests": agg.count,
                        "s2xx": agg.s2xx,
                        "s3xx": agg.s3xx,
                        "s4xx": agg.s4xx,
                        "s5xx": agg.s5xx,
                        "events": events,
                        "avg_ms": round(sum(agg.durations) / len(agg.durations), 2) if agg.durations else 0,
                        "p95_ms": round(_p95(agg.durations), 2),
                    }
                )
        return points

    def requests_since(self, seq: int, limit: int = 500) -> list[dict]:
        with self._lock:
            items = [r for r in self.requests if r["seq"] > seq]
        return items[-limit:]

    def events_since(self, seq: int, limit: int = 500) -> list[dict]:
        with self._lock:
            items = [e for e in self.events if e["seq"] > seq]
        return items[-limit:]


telemetry = TelemetryStore(get_settings().observability_buffer_size)
