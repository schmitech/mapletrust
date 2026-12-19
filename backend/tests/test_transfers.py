"""Transfer processing, transaction integrity and concurrent financial operations."""

from concurrent.futures import ThreadPoolExecutor
from decimal import Decimal

import pytest
from sqlalchemy import func, select, text

from app.core.database import SessionLocal
from app.core.errors import AppError
from app.models import Account, AuditLog, Customer, Notification, Transaction, Transfer
from app.services.transfers import create_transfer
from tests.conftest import accounts_of


def test_transfer_updates_balances_and_records_history(alex, db):
    before = accounts_of(alex)
    src, dst = before["chequing"], before["savings"]
    r = alex.post("/api/v1/transfers", json={"from_account_id": src["id"], "to_account_id": dst["id"],
                                             "amount": "125.50", "description": "Holiday fund"})
    assert r.status_code == 201, r.text
    receipt = r.json()
    assert receipt["reference"].startswith("TRF-") and receipt["amount"] == "125.50"
    after = accounts_of(alex)
    assert Decimal(after["chequing"]["balance"]) == Decimal(src["balance"]) - Decimal("125.50")
    assert Decimal(after["savings"]["balance"]) == Decimal(dst["balance"]) + Decimal("125.50")

    legs = db.scalars(select(Transaction).where(Transaction.transfer_id == receipt["id"])).all()
    assert sorted(t.amount for t in legs) == [Decimal("-125.50"), Decimal("125.50")]
    assert {str(t.account_id) for t in legs} == {src["id"], dst["id"]}
    assert db.scalar(select(AuditLog).where(AuditLog.action == "transfer.created", AuditLog.resource_id == receipt["id"]))
    assert alex.get(f"/api/v1/transfers/{receipt['id']}").json()["reference"] == receipt["reference"]
    history = alex.get(f"/api/v1/accounts/{src['id']}/transactions", params={"q": "Holiday fund"}).json()
    assert history["total"] >= 1


def test_credit_card_payment(alex):
    accts = accounts_of(alex)
    owing = -Decimal(accts["credit"]["balance"])
    if owing <= 0:
        pytest.skip("no balance owing")
    amount = min(owing, Decimal("50.00"))
    r = alex.post("/api/v1/transfers", json={"from_account_id": accts["chequing"]["id"], "to_account_id": accts["credit"]["id"], "amount": str(amount)})
    assert r.status_code == 201
    assert Decimal(accounts_of(alex)["credit"]["balance"]) == Decimal(accts["credit"]["balance"]) + amount


@pytest.mark.parametrize("amount, code", [("0", 422), ("-5.00", 422), ("10.001", 422), ("100000.01", 422), ("abc", 422)])
def test_transfer_amount_validation(alex, amount, code):
    accts = accounts_of(alex)
    r = alex.post("/api/v1/transfers", json={"from_account_id": accts["chequing"]["id"], "to_account_id": accts["savings"]["id"], "amount": amount})
    assert r.status_code == code
    assert r.json()["error"]["code"] == "validation_error"


def test_transfer_business_rules(alex):
    accts = accounts_of(alex)
    chq, sav, crd = accts["chequing"], accts["savings"], accts["credit"]
    same = alex.post("/api/v1/transfers", json={"from_account_id": chq["id"], "to_account_id": chq["id"], "amount": "1.00"})
    assert same.status_code == 400 and same.json()["error"]["code"] == "same_account"
    too_much = Decimal(sav["balance"]) + Decimal("1.00")
    r = alex.post("/api/v1/transfers", json={"from_account_id": sav["id"], "to_account_id": chq["id"], "amount": str(min(too_much, Decimal("100000")))})
    if too_much <= 100000:
        assert r.status_code == 422 and r.json()["error"]["code"] == "insufficient_funds"
    from_credit = alex.post("/api/v1/transfers", json={"from_account_id": crd["id"], "to_account_id": chq["id"], "amount": "1.00"})
    assert from_credit.status_code == 400
    overpay = -Decimal(crd["balance"]) + Decimal("1.00")
    r = alex.post("/api/v1/transfers", json={"from_account_id": chq["id"], "to_account_id": crd["id"], "amount": str(overpay)})
    assert r.status_code == 422 and r.json()["error"]["code"] == "exceeds_balance_owing"
    # Nothing moved.
    assert accounts_of(alex) == accts


def test_unknown_fields_rejected(alex):
    accts = accounts_of(alex)
    r = alex.post("/api/v1/transfers", json={"from_account_id": accts["chequing"]["id"], "to_account_id": accts["savings"]["id"],
                                             "amount": "1.00", "customer_id": "00000000-0000-4000-8000-000000000000"})
    assert r.status_code == 422


def _customer_with_savings(db, index: int) -> Customer:
    rows = db.scalars(
        select(Customer).join(Account, Account.customer_id == Customer.id)
        .where(Account.account_type == "savings").order_by(Customer.customer_number)
    ).unique().all()
    return rows[index]


def test_concurrent_transfers_preserve_consistency(db):
    """Many simultaneous withdrawals from one account can never overdraw it."""
    customer = _customer_with_savings(db, 10)
    accts = {a.account_type: a for a in customer.accounts}
    src, dst = accts["chequing"], accts["savings"]
    start_src, start_dst = src.balance, dst.balance
    amount = (start_src / 4 + Decimal("0.01")).quantize(Decimal("0.01"))
    cid, src_id, dst_id = customer.id, src.id, dst.id

    def attempt(_):
        with SessionLocal() as s:
            cust = s.get(Customer, cid)
            try:
                create_transfer(s, cust, from_account_id=src_id, to_account_id=dst_id, amount=amount, description="concurrency")
                return "ok"
            except AppError as exc:
                return exc.code

    with ThreadPoolExecutor(max_workers=8) as pool:
        results = list(pool.map(attempt, range(8)))

    assert results.count("ok") == 3
    assert results.count("insufficient_funds") == 5
    db.expire_all()
    src, dst = db.get(Account, src_id), db.get(Account, dst_id)
    assert src.balance == start_src - 3 * amount >= 0
    assert dst.balance == start_dst + 3 * amount
    assert src.balance == db.scalar(select(func.sum(Transaction.amount)).where(Transaction.account_id == src_id))
    breaks = db.scalar(text("""
        SELECT COUNT(*) FROM (SELECT balance_after, amount,
          LAG(balance_after) OVER (ORDER BY posted_at, sequence) prev FROM transactions WHERE account_id = :a) x
        WHERE prev IS NOT NULL AND prev + amount <> balance_after"""), {"a": src_id})
    assert breaks == 0


def test_concurrent_opposing_transfers_do_not_deadlock(db):
    customer = _customer_with_savings(db, 11)
    accts = {a.account_type: a for a in customer.accounts}
    a, b = accts["chequing"].id, accts["savings"].id
    total_before = accts["chequing"].balance + accts["savings"].balance
    cid = customer.id

    def move(i):
        with SessionLocal() as s:
            src, dst = (a, b) if i % 2 else (b, a)
            create_transfer(s, s.get(Customer, cid), from_account_id=src, to_account_id=dst, amount=Decimal("1.00"), description=None)

    with ThreadPoolExecutor(max_workers=10) as pool:
        list(pool.map(move, range(20)))
    db.expire_all()
    assert db.get(Account, a).balance + db.get(Account, b).balance == total_before
    assert db.scalar(select(func.count(Transfer.id)).where(Transfer.customer_id == cid, Transfer.amount == Decimal("1.00"))) >= 20


def test_transfer_notification_respects_preference(alex, db):
    alex.put("/api/v1/profile/security-preferences", json={"login_alerts": True, "transfer_alerts": False, "large_transaction_alerts": True})
    accts = accounts_of(alex)
    cust_id = alex.get("/api/v1/auth/session").json()["user"]["customer_id"]
    count = lambda: db.scalar(select(func.count(Notification.id)).where(Notification.customer_id == cust_id, Notification.title == "Transfer completed"))  # noqa: E731
    before = count()
    alex.post("/api/v1/transfers", json={"from_account_id": accts["chequing"]["id"], "to_account_id": accts["savings"]["id"], "amount": "1.00"})
    assert count() == before
    alex.put("/api/v1/profile/security-preferences", json={"login_alerts": True, "transfer_alerts": True, "large_transaction_alerts": True})
