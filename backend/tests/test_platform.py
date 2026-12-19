"""HTTP conventions: security headers, CORS, correlation IDs, error envelope, public API."""

from decimal import Decimal

from sqlalchemy import select

from app.models import ContactMessage


def test_security_headers_and_correlation_id(client):
    r = client.get("/api/v1/public/faqs")
    h = r.headers
    assert h["x-content-type-options"] == "nosniff"
    assert h["x-frame-options"] == "DENY"
    assert "default-src 'none'" in h["content-security-policy"]
    assert h["referrer-policy"] == "no-referrer"
    assert h["cache-control"] == "no-store"
    assert len(h["x-request-id"]) >= 16
    assert "server" not in {k.lower() for k in h.keys()} or "uvicorn" not in h.get("server", "")


def test_incoming_correlation_id_propagates(client):
    r = client.get("/health", headers={"X-Request-ID": "demo-request-0001"})
    assert r.headers["x-request-id"] == "demo-request-0001"
    bad = client.get("/health", headers={"X-Request-ID": "bad id with spaces"})
    assert bad.headers["x-request-id"] != "bad id with spaces"


def test_cors_is_restricted(client):
    allowed = client.options("/api/v1/auth/login", headers={"Origin": "http://localhost:8080", "Access-Control-Request-Method": "POST"})
    assert allowed.headers.get("access-control-allow-origin") == "http://localhost:8080"
    denied = client.options("/api/v1/auth/login", headers={"Origin": "https://evil.example", "Access-Control-Request-Method": "POST"})
    assert "access-control-allow-origin" not in denied.headers


def test_error_envelope(client):
    r = client.get("/api/v1/nope")
    body = r.json()
    assert r.status_code == 404 and set(body) == {"error", "request_id"}
    assert body["request_id"] == r.headers["x-request-id"]


def test_health_and_docs(client):
    assert client.get("/health").json()["status"] == "ok"
    assert client.get("/openapi.json").json()["info"]["title"] == "MapleTrust Financial API"
    docs = client.get("/docs")
    assert "swagger-ui-bundle.js" in docs.text and "script-src 'self'" in docs.headers["content-security-policy"]


def test_public_content(client):
    assert len(client.get("/api/v1/public/branches").json()) >= 15
    assert all(b["province"] == "ON" for b in client.get("/api/v1/public/branches", params={"province": "ON"}).json())
    assert client.get("/api/v1/public/branches", params={"q": "Halifax"}).json()[0]["city"] == "Halifax"
    assert {p["category"] for p in client.get("/api/v1/public/products").json()} >= {"chequing", "savings", "credit", "mortgage"}
    assert len(client.get("/api/v1/public/faqs").json()) >= 10


def test_contact_form_persists(client, db):
    r = client.post("/api/v1/public/contact", json={"name": "Jamie Doe", "email": "jamie.doe@example.com", "topic": "Mortgages",
                                                     "message": "Please call me about mortgage pre-approval."})
    assert r.status_code == 201
    ref = r.json()["reference"]
    assert db.scalar(select(ContactMessage).where(ContactMessage.reference == ref)).email == "jamie.doe@example.com"
    bad = client.post("/api/v1/public/contact", json={"name": "J", "email": "not-an-email", "topic": "Other", "message": "short"})
    assert bad.status_code == 422


def test_mortgage_calculator_canadian_compounding(client):
    r = client.get("/api/v1/public/mortgage-calculator", params={"price": 500000, "down_payment": 100000, "rate": 5, "amortization_years": 25}).json()
    assert r["errors"] == []
    assert abs(Decimal(r["payment"]) - Decimal("2326.42")) < Decimal("0.10")
    assert Decimal(r["insurance_premium"]) == 0
    insured = client.get("/api/v1/public/mortgage-calculator", params={"price": 500000, "down_payment": 25000, "rate": 5}).json()
    assert Decimal(insured["insurance_premium"]) == Decimal("19000.00")
    too_low = client.get("/api/v1/public/mortgage-calculator", params={"price": 800000, "down_payment": 40000, "rate": 5}).json()
    assert too_low["errors"]


def test_profile_update_and_email_requires_password(alex):
    r = alex.patch("/api/v1/profile", json={"city": "Kingston", "province": "ON", "postal_code": "k7l3n6"})
    assert r.status_code == 200 and r.json()["postal_code"] == "K7L 3N6"
    r = alex.patch("/api/v1/profile", json={"email": "alex.new@example.com"})
    assert r.status_code == 400
    bad = alex.patch("/api/v1/profile", json={"postal_code": "12345"})
    assert bad.status_code == 422
    prefs = alex.put("/api/v1/profile/communication-preferences", json={"email_notifications": True, "sms_notifications": True, "paper_statements": False, "marketing_messages": False})
    assert prefs.json()["communication_preferences"]["sms_notifications"] is True


def test_notifications(alex):
    page = alex.get("/api/v1/notifications", params={"unread_only": True}).json()
    if page["items"]:
        nid = page["items"][0]["id"]
        assert alex.post(f"/api/v1/notifications/{nid}/read").json()["read_at"]
    alex.post("/api/v1/notifications/read-all")
    assert alex.get("/api/v1/notifications", params={"unread_only": True}).json()["total"] == 0


def test_transactions_filtering_and_pagination(alex):
    acct = alex.get("/api/v1/accounts").json()[0]
    page = alex.get(f"/api/v1/accounts/{acct['id']}/transactions", params={"page_size": 10}).json()
    assert len(page["items"]) == 10 and page["pages"] >= 2
    dates = [t["posted_at"] for t in page["items"]]
    assert dates == sorted(dates, reverse=True)
    credits = alex.get("/api/v1/transactions", params={"direction": "credit", "page_size": 50}).json()
    assert all(Decimal(t["amount"]) > 0 for t in credits["items"])
    ranged = alex.get("/api/v1/transactions", params={"start_date": "2099-01-01"}).json()
    assert ranged["total"] == 0
    bad = alex.get("/api/v1/transactions", params={"start_date": "2026-05-01", "end_date": "2026-04-01"})
    assert bad.status_code == 400
    assert alex.get("/api/v1/transactions", params={"page_size": 1000}).status_code == 422
