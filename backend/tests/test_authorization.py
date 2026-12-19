"""Role-based access control, CSRF and resource ownership."""

import pytest
from sqlalchemy import select

from app.models import Customer, Notification, Payment, Statement, SupportTicket, Transaction, Transfer, User
from app.services.telemetry import telemetry
from tests.conftest import CUSTOMER_B, accounts_of

CUSTOMER_ENDPOINTS = ["/api/v1/accounts", "/api/v1/customers/me/dashboard", "/api/v1/transfers", "/api/v1/payments",
                      "/api/v1/documents", "/api/v1/profile", "/api/v1/support/tickets", "/api/v1/notifications"]
ADMIN_ENDPOINTS = ["/api/v1/admin/overview", "/api/v1/admin/customers", "/api/v1/admin/accounts",
                   "/api/v1/admin/transactions", "/api/v1/admin/support/tickets", "/api/v1/admin/activity",
                   "/api/v1/admin/auth-events", "/api/v1/admin/audit-logs", "/api/v1/admin/contact-messages"]


@pytest.mark.parametrize("path", CUSTOMER_ENDPOINTS + ADMIN_ENDPOINTS)
def test_unauthenticated_requests_are_rejected(client, path):
    r = client.get(path)
    assert r.status_code == 401
    assert r.json()["error"]["code"] == "not_authenticated"


@pytest.mark.parametrize("path", ADMIN_ENDPOINTS)
def test_customer_cannot_access_administration(alex, path):
    assert alex.get(path).status_code == 403


@pytest.mark.parametrize("path", CUSTOMER_ENDPOINTS)
def test_admin_cannot_use_customer_endpoints(admin, path):
    assert admin.get(path).status_code == 403


def test_customer_cannot_perform_admin_mutations(alex, db):
    cid = db.scalar(select(Customer.id).join(User).where(User.email == CUSTOMER_B))
    r = alex.patch(f"/api/v1/admin/customers/{cid}/status", json={"status": "suspended", "reason": "test"})
    assert r.status_code == 403
    assert db.get(Customer, cid).status == "active"


def test_state_change_requires_csrf_token(alex):
    accts = accounts_of(alex)
    body = {"from_account_id": accts["chequing"]["id"], "to_account_id": accts["savings"]["id"], "amount": "1.00"}
    token = alex.headers.pop("X-CSRF-Token")
    assert alex.post("/api/v1/transfers", json=body).status_code == 403
    alex.headers["X-CSRF-Token"] = "forged-token"
    assert alex.post("/api/v1/transfers", json=body).status_code == 403
    alex.headers["X-CSRF-Token"] = token


def _priya(db) -> Customer:
    return db.scalar(select(Customer).join(User).where(User.email == CUSTOMER_B))


def test_foreign_accounts_are_not_visible(alex, db):
    priya = _priya(db)
    acct = priya.accounts[0]
    before = telemetry.authz_denials
    for path in (f"/api/v1/accounts/{acct.id}", f"/api/v1/accounts/{acct.id}/transactions",
                 f"/api/v1/accounts/{acct.id}/transactions/export", f"/api/v1/transactions?account_id={acct.id}"):
        r = alex.get(path)
        assert r.status_code == 404, path
    assert telemetry.authz_denials >= before + 4
    own_ids = {a["id"] for a in alex.get("/api/v1/accounts").json()}
    assert str(acct.id) not in own_ids


def test_foreign_resources_return_not_found(alex, db):
    priya = _priya(db)
    acct_ids = [a.id for a in priya.accounts]
    txn = db.scalar(select(Transaction).where(Transaction.account_id.in_(acct_ids)).limit(1))
    transfer = db.scalar(select(Transfer).where(Transfer.customer_id == priya.id).limit(1))
    payment = db.scalar(select(Payment).where(Payment.customer_id == priya.id).limit(1))
    statement = db.scalar(select(Statement).where(Statement.account_id.in_(acct_ids)).limit(1))
    ticket = db.scalar(select(SupportTicket).where(SupportTicket.customer_id == priya.id).limit(1))
    notification = db.scalar(select(Notification).where(Notification.customer_id == priya.id).limit(1))
    for path in (f"/api/v1/transactions/{txn.id}", f"/api/v1/transfers/{transfer.id}", f"/api/v1/payments/{payment.id}",
                 f"/api/v1/documents/{statement.id}", f"/api/v1/documents/{statement.id}/download",
                 f"/api/v1/documents/{statement.id}/preview", f"/api/v1/support/tickets/{ticket.id}"):
        assert alex.get(path).status_code == 404, path
    assert alex.post(f"/api/v1/notifications/{notification.id}/read").status_code == 404
    assert alex.post(f"/api/v1/support/tickets/{ticket.id}/messages", json={"body": "hi"}).status_code == 404
    assert alex.post(f"/api/v1/payments/{payment.id}/cancel").status_code == 404


def test_cannot_move_money_from_foreign_account(alex, db):
    priya = _priya(db)
    foreign = next(a for a in priya.accounts if a.account_type == "chequing")
    balance = foreign.balance
    own = accounts_of(alex)
    r = alex.post("/api/v1/transfers", json={"from_account_id": str(foreign.id), "to_account_id": own["chequing"]["id"], "amount": "5.00"})
    assert r.status_code == 404
    db.refresh(foreign)
    assert foreign.balance == balance


def test_unknown_identifiers_are_not_counted_as_denials(alex):
    before = telemetry.authz_denials
    assert alex.get("/api/v1/accounts/00000000-0000-4000-8000-000000000000").status_code == 404
    assert telemetry.authz_denials == before


def test_malformed_identifier_is_validation_error(alex):
    r = alex.get("/api/v1/accounts/not-a-uuid")
    assert r.status_code == 422 and r.json()["error"]["code"] == "validation_error"
