import csv
import io
import uuid
from datetime import date, datetime, time, timedelta
from decimal import Decimal
from zoneinfo import ZoneInfo

from sqlalchemy import Select, and_, func, or_, select
from sqlalchemy.orm import Session

from app.core.errors import bad_request
from app.models import Account, Customer, Notification, Payment, Transaction
from app.security.dependencies import ensure_owned
from app.services.ledger import available_funds

LOCAL_TZ = ZoneInfo("America/Toronto")

CATEGORIES = [
    "Groceries",
    "Dining",
    "Transportation",
    "Shopping",
    "Entertainment",
    "Bills & Utilities",
    "Health",
    "Travel",
    "Housing",
    "Income",
    "Transfer",
    "Credit Card Payment",
    "Fees & Interest",
    "Cash",
    "Opening Balance",
]
SPENDING_EXCLUDED = {"Income", "Transfer", "Credit Card Payment", "Opening Balance"}


def local_today() -> date:
    return datetime.now(LOCAL_TZ).date()


def list_accounts(db: Session, customer: Customer) -> list[Account]:
    return list(
        db.scalars(
            select(Account)
            .where(Account.customer_id == customer.id, Account.status != "closed")
            .order_by(Account.account_type, Account.opened_on)
        )
    )


def get_owned_account(db: Session, customer: Customer, account_id: uuid.UUID) -> Account:
    acct = db.get(Account, account_id)
    return ensure_owned(acct, acct is not None and acct.customer_id == customer.id, "Account")


def _local_bounds(start: date | None, end: date | None) -> tuple[datetime | None, datetime | None]:
    if start and end and start > end:
        raise bad_request("Start date must be on or before end date.", "invalid_date_range")
    lo = datetime.combine(start, time.min, LOCAL_TZ) if start else None
    hi = datetime.combine(end + timedelta(days=1), time.min, LOCAL_TZ) if end else None
    return lo, hi


def transaction_query(
    account_ids: list[uuid.UUID],
    *,
    start: date | None = None,
    end: date | None = None,
    q: str | None = None,
    category: str | None = None,
    direction: str | None = None,
) -> Select:
    stmt = select(Transaction).where(Transaction.account_id.in_(account_ids))
    lo, hi = _local_bounds(start, end)
    if lo:
        stmt = stmt.where(Transaction.posted_at >= lo)
    if hi:
        stmt = stmt.where(Transaction.posted_at < hi)
    if q:
        like = f"%{q.strip()}%"
        stmt = stmt.where(
            or_(
                Transaction.description.ilike(like),
                Transaction.merchant.ilike(like),
                Transaction.reference.ilike(like),
            )
        )
    if category:
        stmt = stmt.where(Transaction.category == category)
    if direction == "credit":
        stmt = stmt.where(Transaction.amount > 0)
    elif direction == "debit":
        stmt = stmt.where(Transaction.amount < 0)
    return stmt


def paginate(db: Session, stmt: Select, page: int, page_size: int, order_by) -> dict:
    total = db.scalar(select(func.count()).select_from(stmt.order_by(None).subquery())) or 0
    items = list(db.scalars(stmt.order_by(*order_by).offset((page - 1) * page_size).limit(page_size)))
    return {
        "items": items,
        "page": page,
        "page_size": page_size,
        "total": total,
        "pages": max(1, -(-total // page_size)),
    }


TXN_ORDER = (Transaction.posted_at.desc(), Transaction.sequence.desc())


def get_owned_transaction(db: Session, customer: Customer, txn_id: uuid.UUID) -> Transaction:
    txn = db.get(Transaction, txn_id)
    owned = txn is not None and txn.account.customer_id == customer.id
    return ensure_owned(txn, owned, "Transaction")


def export_csv(db: Session, account: Account, stmt: Select) -> str:
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(["Date", "Reference", "Description", "Category", "Amount (CAD)", "Balance (CAD)"])
    for t in db.scalars(stmt.order_by(Transaction.posted_at, Transaction.sequence)):
        writer.writerow(
            [
                t.posted_at.astimezone(LOCAL_TZ).strftime("%Y-%m-%d %H:%M"),
                t.reference,
                _csv_safe(t.description),
                t.category,
                f"{t.amount:.2f}",
                f"{t.balance_after:.2f}",
            ]
        )
    return buf.getvalue()


def _csv_safe(value: str) -> str:
    """Neutralise spreadsheet formula injection in exported text fields."""
    if value and value[0] in "=+-@\t\r":
        return "'" + value
    return value


def monthly_spending(db: Session, customer: Customer, months: int = 6) -> list[dict]:
    today = local_today()
    first = date(today.year, today.month, 1)
    start = first
    for _ in range(months - 1):
        start = (start - timedelta(days=1)).replace(day=1)
    lo = datetime.combine(start, time.min, LOCAL_TZ)
    month_expr = func.date_trunc("month", func.timezone("America/Toronto", Transaction.posted_at))
    rows = db.execute(
        select(month_expr.label("m"), Transaction.category, func.sum(Transaction.amount))
        .join(Account, Account.id == Transaction.account_id)
        .where(
            Account.customer_id == customer.id,
            Transaction.posted_at >= lo,
            Transaction.amount < 0,
            Transaction.category.not_in(SPENDING_EXCLUDED),
        )
        .group_by("m", Transaction.category)
    ).all()
    buckets: dict[str, dict] = {}
    d = start
    while d <= first:
        key = d.strftime("%Y-%m")
        buckets[key] = {"month": key, "total": Decimal("0.00"), "categories": {}}
        d = (d + timedelta(days=32)).replace(day=1)
    for m, category, total in rows:
        key = m.strftime("%Y-%m")
        if key in buckets:
            amt = -total
            buckets[key]["total"] += amt
            buckets[key]["categories"][category] = buckets[key]["categories"].get(category, Decimal("0")) + amt
    return list(buckets.values())


def dashboard(db: Session, customer: Customer) -> dict:
    accounts = list_accounts(db, customer)
    deposit = [a for a in accounts if a.account_type != "credit"]
    ids = [a.id for a in accounts]
    recent = (
        list(db.scalars(select(Transaction).where(Transaction.account_id.in_(ids)).order_by(*TXN_ORDER).limit(8)))
        if ids
        else []
    )
    scheduled = list(
        db.scalars(
            select(Payment)
            .where(Payment.customer_id == customer.id, Payment.status == "scheduled")
            .order_by(Payment.scheduled_date)
            .limit(5)
        )
    )
    notifications = list(
        db.scalars(
            select(Notification)
            .where(Notification.customer_id == customer.id)
            .order_by(Notification.created_at.desc())
            .limit(5)
        )
    )
    unread = db.scalar(
        select(func.count(Notification.id)).where(
            and_(Notification.customer_id == customer.id, Notification.read_at.is_(None))
        )
    )
    credit = [a for a in accounts if a.account_type == "credit"]
    return {
        "customer": customer,
        "total_available": sum((available_funds(a) for a in deposit), Decimal("0.00")),
        "accounts": accounts,
        "credit_balance_owing": sum((-a.balance for a in credit), Decimal("0.00")),
        "recent_transactions": recent,
        "monthly_spending": monthly_spending(db, customer),
        "scheduled_payments": scheduled,
        "notifications": notifications,
        "unread_notifications": unread or 0,
    }
