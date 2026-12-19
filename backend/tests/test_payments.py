"""Payees and bill payments: immediate, scheduled, recurring, cancellation and processing."""

from datetime import timedelta
from decimal import Decimal

from sqlalchemy import select

from app.core.database import SessionLocal
from app.models import Account, Payment
from app.services.accounts import local_today
from app.services.payments import add_months, process_due_payments
from tests.conftest import accounts_of


def _payee(client) -> dict:
    return client.get("/api/v1/payees").json()[0]


def test_pay_bill_now_debits_account(alex, db):
    accts = accounts_of(alex)
    payee = _payee(alex)
    r = alex.post("/api/v1/payments", json={"from_account_id": accts["chequing"]["id"], "payee_id": payee["id"],
                                            "amount": "42.10", "payment_date": local_today().isoformat()})
    assert r.status_code == 201, r.text
    p = r.json()
    assert p["status"] == "completed" and p["transaction_id"]
    assert Decimal(accounts_of(alex)["chequing"]["balance"]) == Decimal(accts["chequing"]["balance"]) - Decimal("42.10")
    hist = alex.get("/api/v1/payments", params={"status": "completed"}).json()
    assert any(x["id"] == p["id"] for x in hist["items"])


def test_schedule_and_cancel_payment(alex):
    accts = accounts_of(alex)
    payee = _payee(alex)
    when = (local_today() + timedelta(days=10)).isoformat()
    r = alex.post("/api/v1/payments", json={"from_account_id": accts["chequing"]["id"], "payee_id": payee["id"],
                                            "amount": "15.00", "payment_date": when, "memo": "Test"})
    assert r.status_code == 201 and r.json()["status"] == "scheduled"
    assert accounts_of(alex)["chequing"]["balance"] == accts["chequing"]["balance"]
    pid = r.json()["id"]
    c = alex.post(f"/api/v1/payments/{pid}/cancel")
    assert c.status_code == 200 and c.json()["status"] == "cancelled"
    again = alex.post(f"/api/v1/payments/{pid}/cancel")
    assert again.status_code == 409


def test_payment_validation(alex):
    accts = accounts_of(alex)
    payee = _payee(alex)
    base = {"from_account_id": accts["chequing"]["id"], "payee_id": payee["id"], "amount": "10.00"}
    past = alex.post("/api/v1/payments", json={**base, "payment_date": (local_today() - timedelta(days=1)).isoformat()})
    assert past.status_code == 400
    far = alex.post("/api/v1/payments", json={**base, "payment_date": (local_today() + timedelta(days=400)).isoformat()})
    assert far.status_code == 400
    from_credit = alex.post("/api/v1/payments", json={**base, "from_account_id": accts["credit"]["id"], "payment_date": local_today().isoformat()})
    assert from_credit.status_code == 400
    too_much = alex.post("/api/v1/payments", json={**base, "amount": "99999.00", "payment_date": local_today().isoformat()})
    assert too_much.status_code == 422 and too_much.json()["error"]["code"] == "insufficient_funds"


def test_payee_management(alex):
    directory = alex.get("/api/v1/payees/directory").json()
    assert len(directory) == 25
    mine = {p["payee"]["id"] for p in alex.get("/api/v1/payees").json()}
    target = next(p for p in directory if p["id"] not in mine)
    bad = alex.post("/api/v1/payees", json={"payee_id": target["id"], "account_reference": "123"})
    assert bad.status_code in (400, 422)
    ref = "7" * target["account_number_length"]
    added = alex.post("/api/v1/payees", json={"payee_id": target["id"], "account_reference": ref, "nickname": "Test payee"})
    assert added.status_code == 201
    cp = added.json()
    assert cp["account_reference_masked"].endswith(ref[-4:])
    assert alex.post("/api/v1/payees", json={"payee_id": target["id"], "account_reference": ref}).status_code == 409
    renamed = alex.patch(f"/api/v1/payees/{cp['id']}", json={"nickname": "Renamed"})
    assert renamed.json()["nickname"] == "Renamed"
    assert alex.delete(f"/api/v1/payees/{cp['id']}").status_code == 204
    assert cp["id"] not in {p["id"] for p in alex.get("/api/v1/payees").json()}


def test_payee_with_scheduled_payments_cannot_be_removed(alex):
    scheduled = alex.get("/api/v1/payments", params={"status": "scheduled"}).json()["items"]
    r = alex.delete(f"/api/v1/payees/{scheduled[0]['payee_id']}")
    assert r.status_code == 409


def test_scheduled_payment_processing(alex, db):
    """Due one-time and recurring payments execute; insufficient funds fail cleanly."""
    accts = accounts_of(alex)
    payee = _payee(alex)
    future = local_today() + timedelta(days=3)
    once = alex.post("/api/v1/payments", json={"from_account_id": accts["chequing"]["id"], "payee_id": payee["id"], "amount": "20.00", "payment_date": future.isoformat()}).json()
    monthly = alex.post("/api/v1/payments", json={"from_account_id": accts["chequing"]["id"], "payee_id": payee["id"], "amount": "30.00", "payment_date": future.isoformat(), "frequency": "monthly"}).json()
    broke = alex.post("/api/v1/payments", json={"from_account_id": accts["savings"]["id"], "payee_id": payee["id"], "amount": "99999.00", "payment_date": future.isoformat()}).json()
    chq_id = once["from_account"]["id"]
    chq_before = db.get(Account, chq_id).balance
    from app.models.base import utcnow

    started = utcnow()

    with SessionLocal() as s:
        result = process_due_payments(s, future)
    assert result["completed"] >= 2 and result["failed"] >= 1

    db.expire_all()
    assert db.get(Payment, once["id"]).status == "completed"
    parent = db.get(Payment, monthly["id"])
    assert parent.status == "scheduled" and parent.scheduled_date == add_months(future, 1)
    child = db.scalar(select(Payment).where(Payment.parent_payment_id == parent.id))
    assert child.status == "completed" and child.transaction_id is not None
    failed = db.get(Payment, broke["id"])
    assert failed.status == "failed" and "Insufficient" in failed.failure_reason
    chq_after = db.get(Account, chq_id).balance
    processed = db.scalars(select(Payment.amount).where(Payment.from_account_id == chq_id, Payment.status == "completed",
                                                        Payment.processed_at >= started)).all()
    assert Decimal("50.00") <= sum(processed) == chq_before - chq_after
    alex.post(f"/api/v1/payments/{monthly['id']}/cancel")
