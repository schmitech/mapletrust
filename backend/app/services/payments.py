"""Payee management and bill payments (one-time, scheduled and recurring).

All payments settle inside the sandbox ledger; there is no external clearing.
"""

import calendar
import logging
import uuid
from datetime import date, timedelta
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.errors import AppError, bad_request, conflict
from app.models import Account, Customer, CustomerPayee, Payee, Payment
from app.models.base import utcnow
from app.security.dependencies import ensure_owned
from app.services import ledger
from app.services.audit import record_audit
from app.services.notifications import notify
from app.services.telemetry import telemetry

log = logging.getLogger("mapletrust.payments")

FREQUENCIES = ("once", "weekly", "biweekly", "monthly")
MAX_SCHEDULE_DAYS = 365


def add_months(d: date, months: int) -> date:
    month = d.month - 1 + months
    year = d.year + month // 12
    month = month % 12 + 1
    return date(year, month, min(d.day, calendar.monthrange(year, month)[1]))


def next_date(d: date, frequency: str) -> date:
    if frequency == "weekly":
        return d + timedelta(days=7)
    if frequency == "biweekly":
        return d + timedelta(days=14)
    if frequency == "monthly":
        return add_months(d, 1)
    raise ValueError(frequency)


# ---------------------------------------------------------------- payees
def get_customer_payee(db: Session, customer: Customer, cp_id: uuid.UUID) -> CustomerPayee:
    cp = db.get(CustomerPayee, cp_id)
    if cp is not None and cp.status != "active":
        cp = None
    return ensure_owned(cp, cp is not None and cp.customer_id == customer.id, "Payee")


def add_payee(
    db: Session, customer: Customer, payee_id: uuid.UUID, account_reference: str, nickname: str | None
) -> CustomerPayee:
    payee = db.get(Payee, payee_id)
    if payee is None:
        raise AppError(404, "not_found", "Payee not found.")
    if not account_reference.isdigit() or len(account_reference) != payee.account_number_length:
        raise bad_request(
            f"{payee.name} account numbers are {payee.account_number_length} digits ({payee.account_number_hint}).",
            "invalid_account_reference",
        )
    existing = db.scalar(
        select(CustomerPayee).where(
            CustomerPayee.customer_id == customer.id,
            CustomerPayee.payee_id == payee_id,
            CustomerPayee.account_reference == account_reference,
        )
    )
    if existing is not None:
        if existing.status == "active":
            raise conflict("This payee is already in your list.", "payee_exists")
        existing.status = "active"
        existing.nickname = nickname
        cp = existing
    else:
        cp = CustomerPayee(
            customer_id=customer.id, payee_id=payee_id, account_reference=account_reference, nickname=nickname
        )
        db.add(cp)
    db.flush()
    record_audit(
        db, actor_user_id=customer.user_id, actor_role="customer", action="payee.added",
        resource_type="customer_payee", resource_id=cp.id, details={"payee": payee.name},
    )
    db.commit()
    return cp


def update_payee(db: Session, customer: Customer, cp_id: uuid.UUID, nickname: str | None) -> CustomerPayee:
    cp = get_customer_payee(db, customer, cp_id)
    cp.nickname = nickname
    record_audit(
        db, actor_user_id=customer.user_id, actor_role="customer", action="payee.updated",
        resource_type="customer_payee", resource_id=cp.id,
    )
    db.commit()
    return cp


def remove_payee(db: Session, customer: Customer, cp_id: uuid.UUID) -> None:
    cp = get_customer_payee(db, customer, cp_id)
    pending = db.scalar(
        select(Payment.id).where(Payment.customer_payee_id == cp.id, Payment.status == "scheduled").limit(1)
    )
    if pending is not None:
        raise conflict("Cancel the scheduled payments to this payee before removing it.", "payee_has_scheduled_payments")
    cp.status = "removed"
    record_audit(
        db, actor_user_id=customer.user_id, actor_role="customer", action="payee.removed",
        resource_type="customer_payee", resource_id=cp.id,
    )
    db.commit()


# -------------------------------------------------------------- payments
def _payee_label(cp: CustomerPayee) -> str:
    return cp.nickname or cp.payee.name


def _execute(db: Session, payment: Payment, account: Account, run_date: date, *, record: Payment) -> None:
    """Debit the account for one occurrence and mark `record` completed.

    Raises AppError if funds are insufficient or the account is not active.
    """
    ledger.check_debit(account, payment.amount)
    cp = payment.customer_payee
    txn = ledger.post(
        db, account, -payment.amount, category="Bills & Utilities", channel="bill_payment",
        merchant=cp.payee.name, payment_id=record.id,
        description=f"Bill payment — {cp.payee.name} ({ledger.mask_account(cp.account_reference)})",
    )
    db.flush()
    record.status = "completed"
    record.transaction_id = txn.id
    record.processed_at = utcnow()


def create_payment(
    db: Session,
    customer: Customer,
    *,
    from_account_id: uuid.UUID,
    customer_payee_id: uuid.UUID,
    amount: Decimal,
    payment_date: date,
    frequency: str,
    end_date: date | None,
    memo: str | None,
    today: date,
) -> Payment:
    if frequency not in FREQUENCIES:
        raise bad_request("Unsupported payment frequency.", "invalid_frequency")
    if payment_date < today:
        raise bad_request("Payment date cannot be in the past.", "invalid_payment_date")
    if payment_date > today + timedelta(days=MAX_SCHEDULE_DAYS):
        raise bad_request("Payments can be scheduled up to one year in advance.", "invalid_payment_date")
    if end_date is not None and (frequency == "once" or end_date < payment_date):
        raise bad_request("End date must follow the first payment date of a recurring payment.", "invalid_end_date")

    cp = get_customer_payee(db, customer, customer_payee_id)
    accounts = ledger.lock_accounts(db, [from_account_id])
    account = accounts.get(from_account_id)
    try:
        ensure_owned(account, account is not None and account.customer_id == customer.id, "Account")
        if account.account_type == "credit":
            raise bad_request("Bill payments must be made from a chequing or savings account.", "unsupported_source")
        ledger.ensure_active(account)
    except AppError:
        db.rollback()
        raise

    payment = Payment(
        reference=ledger.new_reference("PAY"),
        customer_id=customer.id,
        from_account_id=account.id,
        customer_payee_id=cp.id,
        amount=amount,
        memo=memo,
        frequency=frequency,
        scheduled_date=payment_date,
        end_date=end_date,
        status="scheduled",
    )
    db.add(payment)
    db.flush()

    if payment_date == today:
        try:
            if frequency == "once":
                _execute(db, payment, account, today, record=payment)
            else:
                child = _new_occurrence(db, payment, today)
                _execute(db, payment, account, today, record=child)
                _advance(payment)
        except AppError:
            db.rollback()
            raise

    record_audit(
        db, actor_user_id=customer.user_id, actor_role="customer",
        action="payment.completed" if payment.status == "completed" else "payment.scheduled",
        resource_type="payment", resource_id=payment.id,
        details={"reference": payment.reference, "amount": str(amount), "frequency": frequency},
    )
    if payment.status == "completed" or frequency != "once" and payment_date == today:
        notify(db, customer.id, "payment", "Bill payment sent",
               f"${amount:,.2f} was paid to {_payee_label(cp)}. Reference {payment.reference}.")
    else:
        notify(db, customer.id, "payment", "Bill payment scheduled",
               f"${amount:,.2f} to {_payee_label(cp)} is scheduled for {payment_date:%B %-d, %Y}.")
    db.commit()
    telemetry.record_event("business.payment_created", "Bill payment created", reference=payment.reference, status=payment.status)
    return payment


def _new_occurrence(db: Session, parent: Payment, run_date: date) -> Payment:
    child = Payment(
        reference=ledger.new_reference("PAY"),
        customer_id=parent.customer_id,
        from_account_id=parent.from_account_id,
        customer_payee_id=parent.customer_payee_id,
        amount=parent.amount,
        memo=parent.memo,
        frequency="once",
        scheduled_date=run_date,
        status="scheduled",
        parent_payment_id=parent.id,
    )
    db.add(child)
    db.flush()
    return child


def _advance(parent: Payment) -> None:
    nxt = next_date(parent.scheduled_date, parent.frequency)
    if parent.end_date is not None and nxt > parent.end_date:
        parent.status = "completed"
        parent.processed_at = utcnow()
    else:
        parent.scheduled_date = nxt


def cancel_payment(db: Session, customer: Customer, payment_id: uuid.UUID) -> Payment:
    payment = db.scalar(select(Payment).where(Payment.id == payment_id).with_for_update())
    ensure_owned(payment, payment is not None and payment.customer_id == customer.id, "Payment")
    if payment.status != "scheduled":
        db.rollback()
        raise conflict(f"Only scheduled payments can be cancelled (this payment is {payment.status}).", "payment_not_cancellable")
    payment.status = "cancelled"
    payment.cancelled_at = utcnow()
    record_audit(
        db, actor_user_id=customer.user_id, actor_role="customer", action="payment.cancelled",
        resource_type="payment", resource_id=payment.id, details={"reference": payment.reference},
    )
    notify(db, customer.id, "payment", "Scheduled payment cancelled",
           f"Payment {payment.reference} to {_payee_label(payment.customer_payee)} was cancelled.")
    db.commit()
    return payment


def process_due_payments(db: Session, today: date) -> dict[str, int]:
    """Execute scheduled payments due on or before `today`. Safe to run concurrently."""
    results = {"completed": 0, "failed": 0}
    while True:
        payment = db.scalar(
            select(Payment)
            .where(Payment.status == "scheduled", Payment.scheduled_date <= today, Payment.parent_payment_id.is_(None))
            .order_by(Payment.scheduled_date, Payment.id)
            .limit(1)
            .with_for_update(skip_locked=True)
        )
        if payment is None:
            break
        account = ledger.lock_accounts(db, [payment.from_account_id])[payment.from_account_id]
        run_date = payment.scheduled_date
        record = payment if payment.frequency == "once" else _new_occurrence(db, payment, run_date)
        label = _payee_label(payment.customer_payee)
        try:
            with db.begin_nested():
                _execute(db, payment, account, run_date, record=record)
            results["completed"] += 1
            notify(db, payment.customer_id, "payment", "Scheduled payment sent",
                   f"${payment.amount:,.2f} was paid to {label}. Reference {record.reference}.")
        except AppError as exc:
            record.status = "failed"
            record.failure_reason = exc.message[:140]
            record.processed_at = utcnow()
            results["failed"] += 1
            notify(db, payment.customer_id, "payment", "Scheduled payment failed",
                   f"Your ${payment.amount:,.2f} payment to {label} could not be processed: {exc.message}")
        if payment.frequency != "once":
            _advance(payment)
        db.commit()
    if results["completed"] or results["failed"]:
        log.info("Processed scheduled payments", extra=results)
        telemetry.record_event("business.payments_processed", "Scheduled payments processed", **results)
    return results
