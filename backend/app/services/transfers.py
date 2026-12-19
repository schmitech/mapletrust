import uuid
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.errors import bad_request
from app.models import Customer, Transfer
from app.security.dependencies import ensure_owned
from app.services import ledger
from app.services.audit import record_audit
from app.services.notifications import notify
from app.services.telemetry import telemetry


def create_transfer(
    db: Session,
    customer: Customer,
    *,
    from_account_id: uuid.UUID,
    to_account_id: uuid.UUID,
    amount: Decimal,
    description: str | None,
) -> Transfer:
    if from_account_id == to_account_id:
        raise bad_request("Source and destination accounts must be different.", "same_account")

    accounts = ledger.lock_accounts(db, [from_account_id, to_account_id])
    src, dst = accounts.get(from_account_id), accounts.get(to_account_id)
    try:
        for acct in (src, dst):
            ensure_owned(acct, acct is not None and acct.customer_id == customer.id, "Account")
    except Exception:
        db.rollback()
        raise
    if src.account_type == "credit":
        db.rollback()
        raise bad_request("Transfers from credit card accounts are not supported.", "unsupported_source")

    try:
        ledger.check_debit(src, amount)
        ledger.check_credit(dst, amount)
    except Exception:
        db.rollback()
        raise

    transfer = Transfer(
        reference=ledger.new_reference("TRF"),
        customer_id=customer.id,
        from_account_id=src.id,
        to_account_id=dst.id,
        amount=amount,
        description=description,
        status="completed",
    )
    db.add(transfer)
    db.flush()
    label = description or "Internal transfer"
    category = "Credit Card Payment" if dst.account_type == "credit" else "Transfer"
    ledger.post(
        db, src, -amount, category=category, channel="transfer", transfer_id=transfer.id,
        description=f"Transfer to {ledger.mask_account(dst.account_number)} — {label}",
    )
    ledger.post(
        db, dst, amount, category=category, channel="transfer", transfer_id=transfer.id,
        description=f"Transfer from {ledger.mask_account(src.account_number)} — {label}",
    )
    record_audit(
        db, actor_user_id=customer.user_id, actor_role="customer", action="transfer.created",
        resource_type="transfer", resource_id=transfer.id,
        details={"reference": transfer.reference, "amount": str(amount)},
    )
    if (customer.security_preferences or {}).get("transfer_alerts", True):
        notify(
            db, customer.id, "transfer", "Transfer completed",
            f"${amount:,.2f} was transferred from {ledger.mask_account(src.account_number)} "
            f"to {ledger.mask_account(dst.account_number)}. Reference {transfer.reference}.",
        )
    db.commit()
    telemetry.record_event("business.transfer_completed", "Funds transfer completed", reference=transfer.reference)
    return transfer


def get_transfer(db: Session, customer: Customer, transfer_id: uuid.UUID) -> Transfer:
    t = db.scalar(select(Transfer).where(Transfer.id == transfer_id))
    return ensure_owned(t, t is not None and t.customer_id == customer.id, "Transfer")
