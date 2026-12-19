import uuid
from datetime import date, datetime
from decimal import Decimal

from sqlalchemy import (
    BigInteger,
    CheckConstraint,
    Date,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    Sequence,
    String,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.models.base import Money, created_at_col, uuid_pk


class Account(Base):
    __tablename__ = "accounts"
    __table_args__ = (
        CheckConstraint("account_type IN ('chequing','savings','credit')", name="ck_account_type"),
    )

    id: Mapped[uuid.UUID] = uuid_pk()
    customer_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("customers.id"), index=True)
    account_number: Mapped[str] = mapped_column(String(20), unique=True)
    account_type: Mapped[str] = mapped_column(String(20))
    product_name: Mapped[str] = mapped_column(String(80))
    nickname: Mapped[str | None] = mapped_column(String(60))
    currency: Mapped[str] = mapped_column(String(3), default="CAD")
    # Signed balance. Credit card balances are negative when an amount is owed.
    balance: Mapped[Decimal] = mapped_column(Money)
    credit_limit: Mapped[Decimal | None] = mapped_column(Money)
    interest_rate: Mapped[Decimal | None] = mapped_column(Money)
    status: Mapped[str] = mapped_column(String(20), default="active")  # active | frozen | closed
    opened_on: Mapped[date] = mapped_column(Date)
    created_at: Mapped[datetime] = created_at_col()

    customer: Mapped["Customer"] = relationship(back_populates="accounts")  # noqa: F821


class Transaction(Base):
    __tablename__ = "transactions"
    __table_args__ = (Index("ix_transactions_account_posted", "account_id", "posted_at"),)

    id: Mapped[uuid.UUID] = uuid_pk()
    account_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("accounts.id"))
    posted_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    amount: Mapped[Decimal] = mapped_column(Money)  # positive = credit, negative = debit
    balance_after: Mapped[Decimal] = mapped_column(Money)
    category: Mapped[str] = mapped_column(String(40), index=True)
    description: Mapped[str] = mapped_column(String(140))
    merchant: Mapped[str | None] = mapped_column(String(80))
    reference: Mapped[str] = mapped_column(String(24), unique=True)
    channel: Mapped[str] = mapped_column(String(20))  # pos | online | transfer | bill_payment | deposit | fee | interest
    transfer_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("transfers.id"))
    payment_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("payments.id", use_alter=True))
    # Monotonic ordering key so transactions posted in the same instant keep a stable order.
    sequence: Mapped[int] = mapped_column(
        BigInteger, Sequence("transaction_sequence_seq"), index=True, unique=True
    )
    created_at: Mapped[datetime] = created_at_col()

    account: Mapped[Account] = relationship()


class Transfer(Base):
    __tablename__ = "transfers"
    __table_args__ = (CheckConstraint("amount > 0", name="ck_transfer_amount_positive"),)

    id: Mapped[uuid.UUID] = uuid_pk()
    reference: Mapped[str] = mapped_column(String(24), unique=True)
    customer_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("customers.id"), index=True)
    from_account_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("accounts.id"))
    to_account_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("accounts.id"))
    amount: Mapped[Decimal] = mapped_column(Money)
    description: Mapped[str | None] = mapped_column(String(140))
    status: Mapped[str] = mapped_column(String(20), default="completed")
    created_at: Mapped[datetime] = created_at_col()

    from_account: Mapped[Account] = relationship(foreign_keys=[from_account_id])
    to_account: Mapped[Account] = relationship(foreign_keys=[to_account_id])


class Payee(Base):
    """Directory of fictional billers available to all customers."""

    __tablename__ = "payees"

    id: Mapped[uuid.UUID] = uuid_pk()
    name: Mapped[str] = mapped_column(String(80), unique=True)
    category: Mapped[str] = mapped_column(String(40))
    account_number_hint: Mapped[str] = mapped_column(String(80))
    account_number_length: Mapped[int] = mapped_column(Integer)


class CustomerPayee(Base):
    __tablename__ = "customer_payees"
    __table_args__ = (
        UniqueConstraint("customer_id", "payee_id", "account_reference", name="uq_customer_payee"),
    )

    id: Mapped[uuid.UUID] = uuid_pk()
    customer_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("customers.id"), index=True)
    payee_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("payees.id"))
    nickname: Mapped[str | None] = mapped_column(String(60))
    account_reference: Mapped[str] = mapped_column(String(30))
    status: Mapped[str] = mapped_column(String(20), default="active")  # active | removed
    created_at: Mapped[datetime] = created_at_col()

    payee: Mapped[Payee] = relationship()


class Payment(Base):
    """A bill payment instruction.

    One-time payments are completed when processed. Recurring payments remain
    scheduled; each execution creates a child payment row (parent_payment_id).
    """

    __tablename__ = "payments"
    __table_args__ = (CheckConstraint("amount > 0", name="ck_payment_amount_positive"),)

    id: Mapped[uuid.UUID] = uuid_pk()
    reference: Mapped[str] = mapped_column(String(24), unique=True)
    customer_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("customers.id"), index=True)
    from_account_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("accounts.id"))
    customer_payee_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("customer_payees.id"))
    amount: Mapped[Decimal] = mapped_column(Money)
    memo: Mapped[str | None] = mapped_column(String(140))
    frequency: Mapped[str] = mapped_column(String(20), default="once")  # once | weekly | biweekly | monthly
    scheduled_date: Mapped[date] = mapped_column(Date, index=True)
    end_date: Mapped[date | None] = mapped_column(Date)
    status: Mapped[str] = mapped_column(String(20), index=True)  # scheduled | completed | cancelled | failed
    failure_reason: Mapped[str | None] = mapped_column(String(140))
    parent_payment_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("payments.id"))
    transaction_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("transactions.id"))
    processed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    cancelled_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = created_at_col()

    from_account: Mapped[Account] = relationship()
    customer_payee: Mapped[CustomerPayee] = relationship()


class Statement(Base):
    __tablename__ = "statements"
    __table_args__ = (UniqueConstraint("account_id", "period_start", name="uq_statement_period"),)

    id: Mapped[uuid.UUID] = uuid_pk()
    document_number: Mapped[str] = mapped_column(String(24), unique=True)
    account_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("accounts.id"), index=True)
    period_start: Mapped[date] = mapped_column(Date)
    period_end: Mapped[date] = mapped_column(Date)
    opening_balance: Mapped[Decimal] = mapped_column(Money)
    closing_balance: Mapped[Decimal] = mapped_column(Money)
    total_credits: Mapped[Decimal] = mapped_column(Money)
    total_debits: Mapped[Decimal] = mapped_column(Money)
    transaction_count: Mapped[int] = mapped_column(Integer)
    generated_at: Mapped[datetime] = created_at_col()

    account: Mapped[Account] = relationship()


class Notification(Base):
    __tablename__ = "notifications"

    id: Mapped[uuid.UUID] = uuid_pk()
    customer_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("customers.id"), index=True)
    category: Mapped[str] = mapped_column(String(30))  # account | security | payment | transfer | support | service
    title: Mapped[str] = mapped_column(String(120))
    body: Mapped[str] = mapped_column(String(500))
    read_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = created_at_col()


class SupportTicket(Base):
    __tablename__ = "support_tickets"

    id: Mapped[uuid.UUID] = uuid_pk()
    reference: Mapped[str] = mapped_column(String(16), unique=True)
    customer_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("customers.id"), index=True)
    subject: Mapped[str] = mapped_column(String(140))
    category: Mapped[str] = mapped_column(String(40))
    status: Mapped[str] = mapped_column(String(20), index=True)
    priority: Mapped[str] = mapped_column(String(10), default="normal")  # low | normal | high
    assigned_admin_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id"))
    created_at: Mapped[datetime] = created_at_col()
    updated_at: Mapped[datetime] = created_at_col()

    customer: Mapped["Customer"] = relationship()  # noqa: F821
    messages: Mapped[list["TicketMessage"]] = relationship(
        back_populates="ticket", order_by="TicketMessage.created_at"
    )


class TicketMessage(Base):
    __tablename__ = "ticket_messages"

    id: Mapped[uuid.UUID] = uuid_pk()
    ticket_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("support_tickets.id"), index=True)
    author_user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id"))
    author_role: Mapped[str] = mapped_column(String(20))
    author_name: Mapped[str] = mapped_column(String(120))
    body: Mapped[str] = mapped_column(String(4000))
    created_at: Mapped[datetime] = created_at_col()

    ticket: Mapped[SupportTicket] = relationship(back_populates="messages")
