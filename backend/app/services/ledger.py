"""Double-entry style posting helpers. Callers must hold row locks on accounts."""

import secrets
import uuid
from datetime import datetime
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.errors import AppError, unprocessable
from app.models import Account, Transaction
from app.models.base import utcnow

CENT = Decimal("0.01")


def new_reference(prefix: str) -> str:
    return f"{prefix}-{secrets.token_hex(5).upper()}"


def lock_accounts(db: Session, account_ids: list[uuid.UUID]) -> dict[uuid.UUID, Account]:
    """Lock accounts FOR UPDATE in a deterministic order to avoid deadlocks."""
    rows = db.scalars(
        select(Account).where(Account.id.in_(account_ids)).order_by(Account.id).with_for_update()
    ).all()
    return {a.id: a for a in rows}


def ensure_active(account: Account) -> None:
    if account.status != "active":
        raise AppError(422, "account_not_active", f"Account {mask_account(account.account_number)} is {account.status}.")


def mask_account(number: str) -> str:
    return f"••••{number[-4:]}"


def available_funds(account: Account) -> Decimal:
    if account.account_type == "credit":
        return (account.credit_limit or Decimal("0")) + account.balance
    return account.balance


def check_debit(account: Account, amount: Decimal) -> None:
    ensure_active(account)
    if amount > available_funds(account):
        raise unprocessable("Insufficient funds in the source account.", "insufficient_funds")


def check_credit(account: Account, amount: Decimal) -> None:
    ensure_active(account)
    if account.account_type == "credit" and account.balance + amount > 0:
        raise unprocessable(
            "Payment exceeds the credit card balance owing.", "exceeds_balance_owing"
        )


def post(
    db: Session,
    account: Account,
    amount: Decimal,
    *,
    category: str,
    description: str,
    channel: str,
    merchant: str | None = None,
    posted_at: datetime | None = None,
    transfer_id: uuid.UUID | None = None,
    payment_id: uuid.UUID | None = None,
) -> Transaction:
    amount = amount.quantize(CENT)
    account.balance = (account.balance + amount).quantize(CENT)
    txn = Transaction(
        account_id=account.id,
        posted_at=posted_at or utcnow(),
        amount=amount,
        balance_after=account.balance,
        category=category,
        description=description[:140],
        merchant=merchant,
        reference=new_reference("TXN"),
        channel=channel,
        transfer_id=transfer_id,
        payment_id=payment_id,
    )
    db.add(txn)
    return txn
