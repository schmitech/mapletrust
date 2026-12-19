"""Database initialization, seed integrity and deterministic generation."""

import hashlib
import json
from datetime import date

from sqlalchemy import func, select, text

from app.models import (
    Account,
    AuditLog,
    AuthEvent,
    Customer,
    CustomerPayee,
    Notification,
    Payee,
    Payment,
    Statement,
    SupportTicket,
    Transaction,
    User,
)
from app.services.documents import build_statement


def test_migrations_applied(db):
    version = db.scalar(text("SELECT version_num FROM alembic_version"))
    assert version == "0001_initial"


def test_seed_volumes(db):
    """Counts of the seeded dataset (rows created later by other tests are excluded)."""
    from datetime import datetime, time

    from app.services.accounts import LOCAL_TZ, local_today

    seeded = datetime.combine(local_today(), time(0), LOCAL_TZ)
    count = lambda m: db.scalar(select(func.count()).select_from(m).where(m.created_at <= seeded))  # noqa: E731
    assert count(Customer) == 50
    assert count(Account) == 120
    assert 1800 <= count(Transaction) <= 2600
    assert 95 <= db.scalar(select(func.count(Statement.id))) <= 120
    assert count(SupportTicket) == 30
    assert db.scalar(select(func.count(Payee.id))) == 25
    assert db.scalar(select(func.count(Payment.id)).where(Payment.status == "scheduled", Payment.created_at <= seeded)) == 50
    assert count(Notification) == 100
    assert db.scalar(select(func.count(User.id)).where(User.role == "admin")) == 2
    assert db.scalar(select(func.count(Transaction.id)).where(Transaction.posted_at > seeded)) >= 0


def test_no_security_history_is_seeded(db):
    # Authentication history and audit logs must only come from real activity.
    assert db.scalar(select(func.count(AuthEvent.id)).where(AuthEvent.created_at < func.now() - text("interval '1 hour'"))) == 0
    assert db.scalar(select(func.count(AuditLog.id)).where(AuditLog.created_at < func.now() - text("interval '1 hour'"))) == 0


def test_synthetic_identities_use_reserved_domains(db):
    emails = db.scalars(select(User.email)).all()
    assert all(e.endswith("@example.com") or e.endswith("@mapletrust.example") for e in emails)
    phones = db.scalars(select(Customer.phone)).all()
    assert all("555-01" in p for p in phones)


def test_transaction_history_reconciles_with_balances(db):
    mismatched = db.execute(text("""
        SELECT a.id FROM accounts a
        WHERE a.balance <> COALESCE((SELECT SUM(amount) FROM transactions t WHERE t.account_id = a.id), 0)
    """)).all()
    assert mismatched == []
    breaks = db.scalar(text("""
        SELECT COUNT(*) FROM (
          SELECT balance_after, amount,
                 LAG(balance_after) OVER (PARTITION BY account_id ORDER BY posted_at, sequence) AS prev
          FROM transactions) x
        WHERE prev IS NOT NULL AND prev + amount <> balance_after
    """))
    assert breaks == 0


def test_deposit_accounts_never_overdrawn_and_credit_within_limit(db):
    assert db.scalar(text("""SELECT COUNT(*) FROM transactions t JOIN accounts a ON a.id = t.account_id
                             WHERE a.account_type <> 'credit' AND t.balance_after < 0""")) == 0
    assert db.scalar(text("""SELECT COUNT(*) FROM transactions t JOIN accounts a ON a.id = t.account_id
                             WHERE a.account_type = 'credit' AND (-t.balance_after > a.credit_limit)""")) == 0


def test_statements_match_transaction_records(db):
    for st in db.scalars(select(Statement)).all():
        expected = build_statement(db, st.account, st.period_start, st.period_end, "check")
        assert (expected.opening_balance, expected.closing_balance) == (st.opening_balance, st.closing_balance)
        assert (expected.total_credits, expected.total_debits) == (st.total_credits, st.total_debits)
        assert expected.transaction_count == st.transaction_count
        assert st.opening_balance + st.total_credits - st.total_debits == st.closing_balance


def test_relationships_are_consistent(db):
    # Transfers only between accounts of the same customer; payments only to the payer's own payees.
    assert db.scalar(text("""SELECT COUNT(*) FROM transfers tr JOIN accounts f ON f.id = tr.from_account_id
                             JOIN accounts t ON t.id = tr.to_account_id
                             WHERE f.customer_id <> tr.customer_id OR t.customer_id <> tr.customer_id""")) == 0
    assert db.scalar(text("""SELECT COUNT(*) FROM payments p JOIN customer_payees cp ON cp.id = p.customer_payee_id
                             JOIN accounts a ON a.id = p.from_account_id
                             WHERE cp.customer_id <> p.customer_id OR a.customer_id <> p.customer_id""")) == 0
    assert db.scalar(select(func.count(CustomerPayee.id))) > 0


def test_activity_spans_twelve_months(db):
    first, last = db.execute(select(func.min(Transaction.posted_at), func.max(Transaction.posted_at))).one()
    assert (last - first).days >= 330
    months = db.scalar(text("SELECT COUNT(DISTINCT date_trunc('month', posted_at)) FROM transactions"))
    assert months >= 12


def dataset_fingerprint(db) -> str:
    """Hash of business data (password hashes excluded: they are salted)."""
    h = hashlib.sha256()
    queries = {
        "customers": "SELECT id, customer_number, first_name, last_name, city, postal_code FROM customers ORDER BY id",
        "accounts": "SELECT id, account_number, account_type, balance FROM accounts ORDER BY id",
        "transactions": "SELECT id, account_id, posted_at, amount, balance_after, reference FROM transactions ORDER BY id",
        "statements": "SELECT id, account_id, period_start, closing_balance FROM statements ORDER BY id",
        "payments": "SELECT id, amount, scheduled_date, status FROM payments ORDER BY id",
        "tickets": "SELECT id, reference, subject, status FROM support_tickets ORDER BY id",
        "notifications": "SELECT id, title, body FROM notifications ORDER BY id",
        "users": "SELECT id, email, role FROM users ORDER BY id",
    }
    for name, q in queries.items():
        rows = db.execute(text(q)).all()
        h.update(name.encode())
        h.update(json.dumps([list(map(str, r)) for r in rows]).encode())
    return h.hexdigest()


def test_environment_reset_restores_identical_dataset(db, make_client):
    """Mutate data, run the reset procedure and confirm the original dataset returns."""
    from app.cli import reset
    from app.core.database import SessionLocal
    from tests.conftest import CUSTOMER_A, login

    db.close()
    reset()
    before = dataset_fingerprint(db)
    alex = login(make_client(), CUSTOMER_A)
    accts = {a["account_type"]: a for a in alex.get("/api/v1/accounts").json()}
    r = alex.post("/api/v1/transfers", json={"from_account_id": accts["chequing"]["id"],
                                             "to_account_id": accts["savings"]["id"], "amount": "10.00"})
    assert r.status_code == 201
    db.rollback()
    assert dataset_fingerprint(db) != before
    db.close()

    reset()
    with SessionLocal() as fresh:
        assert dataset_fingerprint(fresh) == before


def test_same_seed_same_dataset_different_seed_differs(db):
    """Seeding into an empty schema twice with the same seed and anchor yields identical data."""
    from seed.generate import seed_database

    from app.cli import migrate
    from app.core.database import SessionLocal, engine

    anchor = date(2026, 6, 30)

    def fresh(seed: int) -> str:
        with engine.begin() as conn:
            conn.execute(text("DROP SCHEMA public CASCADE"))
            conn.execute(text("CREATE SCHEMA public"))
        engine.dispose()
        migrate()
        with SessionLocal() as s:
            seed_database(s, seed=seed, anchor=anchor)
            return dataset_fingerprint(s)

    db.close()
    first, second, other = fresh(42), fresh(42), fresh(43)
    assert first == second
    assert first != other

    # Restore the standard dataset for the remaining tests.
    from app.cli import reset

    reset()
