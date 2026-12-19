"""Runtime telemetry accuracy, presenter access control and sensitive-data redaction."""

import json
import logging

import pytest
from fastapi.testclient import TestClient

from app.api.observability import create_observability_app
from app.core.config import get_settings
from app.security.redaction import mask_email, module_for_path, sanitize_path
from app.services.telemetry import telemetry
from tests.conftest import CUSTOMER_A, login


@pytest.fixture
def obs():
    with TestClient(create_observability_app()) as c:
        yield c


@pytest.fixture
def presenter(obs):
    r = obs.post("/obs/api/login", json={"password": get_settings().observability_password.get_secret_value()})
    assert r.status_code == 200
    return obs


def test_metrics_reflect_actual_requests(client):
    telemetry.reset()
    for _ in range(3):
        assert client.get("/api/v1/public/faqs").status_code == 200
    assert client.get("/api/v1/accounts").status_code == 401
    assert client.get("/api/v1/does-not-exist").status_code == 404
    assert client.get("/api/v1/public/branches", params={"province": "invalid"}).status_code == 422
    m = telemetry.metrics()
    assert m["total_requests"] == 6
    assert m["successful_requests"] == 3
    assert m["client_errors"] == 3
    assert m["server_errors"] == 0
    assert m["status_distribution"] == {"200": 3, "401": 1, "404": 1, "422": 1}
    modules = {x["module"]: x["count"] for x in m["top_modules"]}
    assert modules["public"] == 4 and modules["accounts"] == 1
    assert m["avg_response_ms"] > 0 and m["p95_response_ms"] > 0
    assert sum(p["requests"] for p in telemetry.timeseries()) == 6
    recs = telemetry.requests_since(0)
    assert [r["status"] for r in recs] == [200, 200, 200, 401, 404, 422]
    assert all(r["correlation_id"] for r in recs)


def test_auth_metrics_and_events(make_client):
    telemetry.reset()
    c = make_client()
    c.post("/api/v1/auth/login", json={"email": "nobody@example.com", "password": "nope"})
    login(c, CUSTOMER_A)
    c.get("/api/v1/admin/overview")
    m = telemetry.metrics()
    assert m["auth_failures"] == 1 and m["auth_successes"] == 1 and m["authz_denials"] == 1
    types = [e["type"] for e in telemetry.events_since(0)]
    for expected in ("auth.login_failed", "auth.login_succeeded", "session.created", "authz.denied"):
        assert expected in types
    roles = {r["role"] for r in telemetry.requests_since(0)}
    assert "customer" in roles


def test_rate_limit_events_counted(client, monkeypatch):
    telemetry.reset()
    monkeypatch.setattr(get_settings(), "rate_limit_public_forms", "1/minute")
    body = {"name": "Test Person", "email": "test.person@example.com", "topic": "Feedback", "message": "A message of sufficient length."}
    assert client.post("/api/v1/public/contact", json=body).status_code == 201
    r = client.post("/api/v1/public/contact", json=body)
    assert r.status_code == 429 and "retry-after" in r.headers
    assert telemetry.metrics()["rate_limit_events"] == 1


def test_validation_failures_are_events(client):
    telemetry.reset()
    client.post("/api/v1/public/contact", json={"name": "x"})
    assert any(e["type"] == "validation.failed" for e in telemetry.events_since(0))


def test_exceptions_produce_safe_500(app, monkeypatch):
    telemetry.reset()
    from app.services import mortgage

    def boom(*a, **k):
        raise RuntimeError("database password=hunter2 leaked?")

    monkeypatch.setattr(mortgage, "calculate", boom)
    with TestClient(app, raise_server_exceptions=False) as c:
        r = c.get("/api/v1/public/mortgage-calculator", params={"price": 500000, "down_payment": 100000, "rate": 5})
    assert r.status_code == 500
    assert r.json()["error"]["code"] == "internal_error"
    assert "hunter2" not in r.text and "Traceback" not in r.text
    assert telemetry.metrics()["server_errors"] == 1
    evt = [e for e in telemetry.events_since(0) if e["type"] == "app.exception"][0]
    assert evt["attributes"]["exception_type"] == "RuntimeError"
    assert "hunter2" not in json.dumps(evt)


def test_observability_requires_presenter_login(obs):
    for path in ("/obs/api/snapshot", "/obs/api/session", "/obs/api/export", "/obs/api/stream"):
        assert obs.get(path).status_code == 401
    assert obs.post("/obs/api/login", json={"password": "wrong"}).status_code == 401


def test_observability_is_not_served_by_business_app(client):
    assert client.get("/obs/api/snapshot").status_code == 404


def test_snapshot_and_export(presenter, client):
    telemetry.reset()
    client.get("/api/v1/public/faqs")
    snap = presenter.get("/obs/api/snapshot").json()
    assert snap["metrics"]["total_requests"] == 1
    assert isinstance(snap["metrics"]["active_sessions"], int)
    assert snap["requests"][0]["path"] == "/api/v1/public/faqs"
    csv_export = presenter.get("/obs/api/export", params={"kind": "requests", "fmt": "csv"})
    assert csv_export.status_code == 200 and "attachment" in csv_export.headers["content-disposition"]
    assert "/api/v1/public/faqs" in csv_export.text
    events = presenter.get("/obs/api/export", params={"kind": "events", "fmt": "json"})
    assert isinstance(events.json(), list)


def test_secrets_never_reach_telemetry_or_logs(make_client, caplog):
    telemetry.reset()
    secret_password = "S3cret-Password-Never-Logged!"
    c = make_client()
    with caplog.at_level(logging.INFO):
        c.post("/api/v1/auth/login", json={"email": "victim@example.com", "password": secret_password})
        login(c, CUSTOMER_A)
        session_token = c.cookies.get(get_settings().session_cookie_name)
        csrf = c.cookies.get(get_settings().csrf_cookie_name)
        c.get("/api/v1/accounts", params={"token": "query-secret-value"})
        c.post("/api/v1/auth/password", json={"current_password": secret_password, "new_password": "Another-Secret-99"})
    dump = json.dumps({"r": telemetry.requests_since(0), "e": telemetry.events_since(0), "m": telemetry.metrics()})
    # Application loggers only (the test client's own httpx logger echoes request URLs).
    app_records = [r for r in caplog.records if not r.name.startswith("httpx")]
    logs = "\n".join(r.getMessage() + json.dumps(r.__dict__, default=str) for r in app_records)
    for secret in (secret_password, "Another-Secret-99", session_token, csrf, "query-secret-value", "victim@example.com"):
        assert secret not in dump, secret
        assert secret not in logs, secret
    assert "v***@example.com" in dump  # attempted account is masked


@pytest.mark.parametrize("raw, expected", [
    ("/api/v1/accounts/0b8f3f7e-1f0e-4a43-9b8b-1c2d3e4f5a6b/transactions?token=abc", "/api/v1/accounts/{id}/transactions"),
    ("/api/v1/support/tickets/12345", "/api/v1/support/tickets/{n}"),
    ("/api/v1/x/<script>alert(1)</script>", "/api/v1/x/_script_alert_1__/script_"),
    ("/" + "a" * 500, "/" + "a" * 118 + "…"),
])
def test_path_sanitisation(raw, expected):
    assert sanitize_path(raw) == expected


def test_module_and_email_helpers():
    assert module_for_path("/api/v1/transfers/{id}") == "transfers"
    assert module_for_path("/docs") == "docs"
    assert mask_email("alex.morgan@example.com") == "a***@example.com"
    assert mask_email("no-at-sign") == "***"
