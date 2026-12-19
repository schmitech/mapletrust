"""Map ORM objects to response schemas where computed fields are needed."""

from app.models import Account, CustomerPayee, Payment, Statement, Transfer
from app.schemas.banking import AccountOut, AccountSummary, CustomerPayeeOut, PaymentOut, StatementOut, TransferOut
from app.services.ledger import available_funds


def account_out(a: Account) -> AccountOut:
    return AccountOut(
        id=a.id, account_number=a.account_number, account_type=a.account_type, product_name=a.product_name,
        nickname=a.nickname, currency=a.currency, balance=a.balance, available_balance=available_funds(a),
        credit_limit=a.credit_limit, interest_rate=a.interest_rate, status=a.status, opened_on=a.opened_on,
    )


def account_summary(a: Account) -> AccountSummary:
    return AccountSummary.model_validate(a)


def payee_out(cp: CustomerPayee) -> CustomerPayeeOut:
    return CustomerPayeeOut(
        id=cp.id, nickname=cp.nickname, account_reference_masked=f"••••{cp.account_reference[-4:]}",
        payee=cp.payee, created_at=cp.created_at,
    )


def payment_out(p: Payment) -> PaymentOut:
    cp = p.customer_payee
    return PaymentOut(
        id=p.id, reference=p.reference, from_account=account_summary(p.from_account), payee_id=cp.id,
        payee_name=cp.payee.name, payee_nickname=cp.nickname, amount=p.amount, memo=p.memo,
        frequency=p.frequency, scheduled_date=p.scheduled_date, end_date=p.end_date, status=p.status,
        failure_reason=p.failure_reason, parent_payment_id=p.parent_payment_id, transaction_id=p.transaction_id,
        processed_at=p.processed_at, cancelled_at=p.cancelled_at, created_at=p.created_at,
    )


def transfer_out(t: Transfer) -> TransferOut:
    return TransferOut(
        id=t.id, reference=t.reference, from_account_id=t.from_account_id, to_account_id=t.to_account_id,
        from_account=account_summary(t.from_account), to_account=account_summary(t.to_account),
        amount=t.amount, description=t.description, status=t.status, created_at=t.created_at,
    )


def statement_out(s: Statement) -> StatementOut:
    return StatementOut(
        id=s.id, document_number=s.document_number, account=account_summary(s.account),
        period_start=s.period_start, period_end=s.period_end, opening_balance=s.opening_balance,
        closing_balance=s.closing_balance, total_credits=s.total_credits, total_debits=s.total_debits,
        transaction_count=s.transaction_count, generated_at=s.generated_at,
    )
