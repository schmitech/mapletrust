import uuid
from datetime import date, datetime, time, timedelta
from decimal import Decimal

from sqlalchemy import case, func, or_, select
from sqlalchemy.orm import Session

from app.core.errors import AppError
from app.models import (
    Account,
    AuthEvent,
    Customer,
    Payment,
    SupportTicket,
    Transaction,
    Transfer,
    User,
    UserSession,
)
from app.models.base import utcnow
from app.schemas.admin import AdminCustomerRow, AdminTransactionRow
from app.security.sessions import revoke_user_sessions
from app.services.accounts import LOCAL_TZ, local_today
from app.services.audit import record_audit
from app.services.ledger import available_funds
from app.services.notifications import notify
from app.services.telemetry import telemetry


def admin_action(db: Session, admin: User, action: str, resource_type: str, resource_id, details: dict | None = None):
    record_audit(db, actor_user_id=admin.id, actor_role="admin", action=action, resource_type=resource_type,
                 resource_id=resource_id, details=details)
    telemetry.record_event("admin.action", f"Administrative action: {action}", action=action, resource=resource_type)


def _deposit_total_expr():
    return func.coalesce(func.sum(case((Account.account_type != "credit", Account.balance), else_=0)), 0)


def customer_rows_query(q: str | None, status: str | None):
    stmt = (
        select(Customer, User, func.count(Account.id), _deposit_total_expr())
        .join(User, User.id == Customer.user_id)
        .outerjoin(Account, Account.customer_id == Customer.id)
        .group_by(Customer.id, User.id)
    )
    if q:
        like = f"%{q.strip()}%"
        stmt = stmt.where(or_(Customer.first_name.ilike(like), Customer.last_name.ilike(like), User.email.ilike(like),
                              Customer.customer_number.ilike(like),
                              (Customer.first_name + " " + Customer.last_name).ilike(like)))
    if status:
        stmt = stmt.where(Customer.status == status)
    return stmt


def customer_row(c: Customer, u: User, count: int, deposits) -> AdminCustomerRow:
    return AdminCustomerRow(
        id=c.id, customer_number=c.customer_number, full_name=c.full_name, email=u.email, city=c.city,
        province=c.province, status=c.status, locked=bool(u.locked_until and u.locked_until > utcnow()),
        account_count=count, total_deposits=Decimal(deposits or 0), last_login_at=u.last_login_at,
        customer_since=c.customer_since,
    )


def get_customer(db: Session, customer_id: uuid.UUID) -> Customer:
    c = db.get(Customer, customer_id)
    if c is None:
        raise AppError(404, "not_found", "Customer not found.")
    return c


def set_customer_status(db: Session, admin: User, customer_id: uuid.UUID, status: str, reason: str) -> Customer:
    c = get_customer(db, customer_id)
    previous = c.status
    c.status = status
    c.user.status = status
    revoked = 0
    if status == "suspended":
        revoked = revoke_user_sessions(db, c.user_id, "suspended")
    else:
        c.user.locked_until = None
        c.user.failed_login_count = 0
    admin_action(db, admin, "admin.customer_status_changed", "customer", c.id,
                 {"from": previous, "to": status, "reason": reason, "sessions_revoked": revoked})
    db.commit()
    return c


def unlock_customer(db: Session, admin: User, customer_id: uuid.UUID) -> Customer:
    c = get_customer(db, customer_id)
    c.user.locked_until = None
    c.user.failed_login_count = 0
    admin_action(db, admin, "admin.customer_unlocked", "customer", c.id)
    db.commit()
    return c


def set_account_status(db: Session, admin: User, account_id: uuid.UUID, status: str, reason: str) -> Account:
    acct = db.scalar(select(Account).where(Account.id == account_id).with_for_update())
    if acct is None:
        raise AppError(404, "not_found", "Account not found.")
    if acct.status == "closed":
        raise AppError(409, "account_closed", "Closed accounts cannot be changed.")
    previous = acct.status
    acct.status = status
    admin_action(db, admin, "admin.account_status_changed", "account", acct.id,
                 {"from": previous, "to": status, "reason": reason})
    if previous != status:
        notify(db, acct.customer_id, "account",
               "Account frozen" if status == "frozen" else "Account reactivated",
               f"Your {acct.product_name} ••••{acct.account_number[-4:]} is now {status}. "
               "Contact MapleTrust support for details.")
    db.commit()
    return acct


def transaction_row(t: Transaction, a: Account, c: Customer) -> AdminTransactionRow:
    return AdminTransactionRow(
        id=t.id, account_id=t.account_id, posted_at=t.posted_at, amount=t.amount, balance_after=t.balance_after,
        category=t.category, description=t.description, merchant=t.merchant, reference=t.reference,
        channel=t.channel, transfer_id=t.transfer_id, payment_id=t.payment_id, account_number=a.account_number,
        account_type=a.account_type, customer_id=c.id, customer_name=c.full_name,
    )


def transactions_query(q, min_amount, start: date | None, end: date | None, category, channel):
    stmt = (
        select(Transaction, Account, Customer)
        .join(Account, Account.id == Transaction.account_id)
        .join(Customer, Customer.id == Account.customer_id)
    )
    if q:
        like = f"%{q.strip()}%"
        stmt = stmt.where(or_(Transaction.description.ilike(like), Transaction.reference.ilike(like),
                              Account.account_number.ilike(like), Customer.last_name.ilike(like),
                              Customer.first_name.ilike(like)))
    if min_amount is not None:
        stmt = stmt.where(func.abs(Transaction.amount) >= min_amount)
    if start:
        stmt = stmt.where(Transaction.posted_at >= datetime.combine(start, time.min, LOCAL_TZ))
    if end:
        stmt = stmt.where(Transaction.posted_at < datetime.combine(end + timedelta(days=1), time.min, LOCAL_TZ))
    if category:
        stmt = stmt.where(Transaction.category == category)
    if channel:
        stmt = stmt.where(Transaction.channel == channel)
    return stmt


def overview(db: Session) -> dict:
    now = utcnow()
    day_ago = now - timedelta(hours=24)
    status_counts = dict(db.execute(select(Customer.status, func.count()).group_by(Customer.status)).all())
    by_type = dict(db.execute(select(Account.account_type, func.count()).group_by(Account.account_type)).all())
    accounts = list(db.scalars(select(Account)))
    tickets = dict(db.execute(select(SupportTicket.status, func.count()).group_by(SupportTicket.status)).all())
    auth = dict(db.execute(
        select(AuthEvent.event_type, func.count()).where(AuthEvent.created_at >= day_ago).group_by(AuthEvent.event_type)
    ).all())
    from app.security.sessions import count_active_sessions

    recent = db.execute(transactions_query(None, None, None, None, None, None)
                        .order_by(Transaction.posted_at.desc(), Transaction.sequence.desc()).limit(10)).all()
    return {
        "customers_total": sum(status_counts.values()),
        "customers_active": status_counts.get("active", 0),
        "customers_suspended": status_counts.get("suspended", 0),
        "accounts_by_type": by_type,
        "accounts_frozen": sum(1 for a in accounts if a.status == "frozen"),
        "total_deposits": sum((available_funds(a) for a in accounts if a.account_type != "credit"), Decimal("0.00")),
        "total_credit_owing": sum((-a.balance for a in accounts if a.account_type == "credit"), Decimal("0.00")),
        "transactions_24h": db.scalar(select(func.count(Transaction.id)).where(Transaction.posted_at >= day_ago)) or 0,
        "transfers_24h": db.scalar(select(func.count(Transfer.id)).where(Transfer.created_at >= day_ago)) or 0,
        "transfer_volume_24h": db.scalar(select(func.coalesce(func.sum(Transfer.amount), 0)).where(Transfer.created_at >= day_ago)),
        "scheduled_payments": db.scalar(select(func.count(Payment.id)).where(Payment.status == "scheduled")) or 0,
        "open_tickets": sum(v for k, v in tickets.items() if k in ("open", "in_progress", "awaiting_customer")),
        "tickets_by_status": tickets,
        "logins_24h": auth.get("login_success", 0),
        "failed_logins_24h": auth.get("login_failure", 0),
        "active_sessions": count_active_sessions(db),
        "recent_transactions": [transaction_row(t, a, c) for t, a, c in recent],
    }


def activity(db: Session, days: int = 14) -> dict:
    now = utcnow()
    sessions = db.execute(
        select(UserSession, User.email)
        .join(User, User.id == UserSession.user_id)
        .where(UserSession.revoked_at.is_(None), UserSession.idle_expires_at > now,
               UserSession.absolute_expires_at > now)
        .order_by(UserSession.last_seen_at.desc())
    ).all()
    start = local_today() - timedelta(days=days - 1)
    lo = datetime.combine(start, time.min, LOCAL_TZ)

    def daily(col, *where):
        day = func.date(func.timezone("America/Toronto", col))
        return dict(db.execute(select(day, func.count()).where(col >= lo, *where).group_by(day)).all())

    logins = daily(AuthEvent.created_at, AuthEvent.event_type == "login_success")
    failed = daily(AuthEvent.created_at, AuthEvent.event_type == "login_failure")
    transfers = daily(Transfer.created_at)
    payments = daily(Payment.created_at)
    tickets = daily(SupportTicket.created_at)
    out = []
    for i in range(days):
        d = start + timedelta(days=i)
        out.append({"date": d, "logins": logins.get(d, 0), "failed_logins": failed.get(d, 0),
                    "transfers": transfers.get(d, 0), "payments": payments.get(d, 0), "tickets": tickets.get(d, 0)})
    return {
        "active_sessions": [
            {"id": s.id, "email": email, "role": s.role, "created_at": s.created_at, "last_seen_at": s.last_seen_at,
             "idle_expires_at": s.idle_expires_at, "ip_address": s.ip_address}
            for s, email in sessions
        ],
        "daily": out,
    }
