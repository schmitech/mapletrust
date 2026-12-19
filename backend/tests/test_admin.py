"""Administrative permissions and actions, with audit trail."""

from decimal import Decimal

from sqlalchemy import select

from app.models import AuditLog, Customer, User, UserSession
from tests.conftest import CUSTOMER_A, CUSTOMER_B, accounts_of, login


def _customer_id(db, email):
    return db.scalar(select(Customer.id).join(User).where(User.email == email))


def test_admin_overview_and_lists(admin):
    ov = admin.get("/api/v1/admin/overview").json()
    assert ov["customers_total"] == 50 and ov["accounts_by_type"]["chequing"] == 50
    page = admin.get("/api/v1/admin/customers", params={"q": "Morgan"}).json()
    assert page["total"] == 1 and page["items"][0]["email"] == CUSTOMER_A
    assert admin.get("/api/v1/admin/accounts", params={"account_type": "credit"}).json()["total"] == 30
    big = admin.get("/api/v1/admin/transactions", params={"min_amount": "1000"}).json()
    assert all(abs(Decimal(t["amount"])) >= 1000 for t in big["items"])
    assert admin.get("/api/v1/admin/support/tickets", params={"status": "open"}).status_code == 200
    assert admin.get("/api/v1/admin/activity").json()["daily"]


def test_suspension_revokes_sessions_and_blocks_login(admin, make_client, db):
    customer = login(make_client(), CUSTOMER_B)
    cid = _customer_id(db, CUSTOMER_B)
    r = admin.patch(f"/api/v1/admin/customers/{cid}/status", json={"status": "suspended", "reason": "Fraud review"})
    assert r.status_code == 200 and r.json()["status"] == "suspended"
    assert customer.get("/api/v1/accounts").status_code == 401
    from app.core.config import get_settings

    pw = get_settings().demo_customer_password.get_secret_value()
    assert make_client().post("/api/v1/auth/login", json={"email": CUSTOMER_B, "password": pw}).status_code == 401
    audit = db.scalar(select(AuditLog).where(AuditLog.action == "admin.customer_status_changed", AuditLog.resource_id == str(cid)))
    assert audit.details["reason"] == "Fraud review" and audit.details["sessions_revoked"] >= 1

    assert admin.patch(f"/api/v1/admin/customers/{cid}/status", json={"status": "active", "reason": "Review cleared"}).status_code == 200
    login(make_client(), CUSTOMER_B)


def test_frozen_account_blocks_transfers(admin, alex, db):
    accts = accounts_of(alex)
    chq = accts["chequing"]
    r = admin.patch(f"/api/v1/admin/accounts/{chq['id']}/status", json={"status": "frozen", "reason": "Investigation"})
    assert r.status_code == 200 and r.json()["status"] == "frozen"
    t = alex.post("/api/v1/transfers", json={"from_account_id": chq["id"], "to_account_id": accts["savings"]["id"], "amount": "1.00"})
    assert t.status_code == 422 and t.json()["error"]["code"] == "account_not_active"
    admin.patch(f"/api/v1/admin/accounts/{chq['id']}/status", json={"status": "active", "reason": "Cleared"})
    t = alex.post("/api/v1/transfers", json={"from_account_id": chq["id"], "to_account_id": accts["savings"]["id"], "amount": "1.00"})
    assert t.status_code == 201


def test_unlock_customer(admin, make_client, db, unlock_users):
    c = make_client()
    for _ in range(5):
        c.post("/api/v1/auth/login", json={"email": CUSTOMER_B, "password": "wrong"})
    cid = _customer_id(db, CUSTOMER_B)
    assert admin.get(f"/api/v1/admin/customers/{cid}").json()["locked"] is True
    assert admin.post(f"/api/v1/admin/customers/{cid}/unlock").json()["locked"] is False
    login(make_client(), CUSTOMER_B)


def test_admin_views_are_audited(admin, db):
    cid = _customer_id(db, CUSTOMER_A)
    admin.get(f"/api/v1/admin/customers/{cid}")
    assert db.scalar(select(AuditLog).where(AuditLog.action == "admin.customer_viewed", AuditLog.resource_id == str(cid)))
    logs = admin.get("/api/v1/admin/audit-logs", params={"actor_role": "admin"}).json()
    assert logs["total"] >= 1 and logs["items"][0]["actor_email"]


def test_auth_history_records_real_events(admin):
    events = admin.get("/api/v1/admin/auth-events", params={"event_type": "login_success"}).json()
    assert events["total"] >= 1
    assert all(e["event_type"] == "login_success" for e in events["items"])


def test_customer_sessions_listed_in_activity(admin, alex, db):
    active = admin.get("/api/v1/admin/activity").json()["active_sessions"]
    assert any(s["email"] == CUSTOMER_A for s in active)
    assert db.scalar(select(UserSession.id).where(UserSession.revoked_at.is_(None))) is not None


def test_admin_input_validation(admin, db):
    cid = _customer_id(db, CUSTOMER_A)
    r = admin.patch(f"/api/v1/admin/customers/{cid}/status", json={"status": "deleted", "reason": "x"})
    assert r.status_code == 422
