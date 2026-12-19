import uuid
from datetime import date, datetime
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, Field, field_validator

from app.schemas.common import ORM, PositiveAmount, StrictInput


class AccountOut(ORM):
    id: uuid.UUID
    account_number: str
    account_type: str
    product_name: str
    nickname: str | None
    currency: str
    balance: Decimal
    available_balance: Decimal
    credit_limit: Decimal | None
    interest_rate: Decimal | None
    status: str
    opened_on: date


class TransactionOut(ORM):
    id: uuid.UUID
    account_id: uuid.UUID
    posted_at: datetime
    amount: Decimal
    balance_after: Decimal
    category: str
    description: str
    merchant: str | None
    reference: str
    channel: str
    transfer_id: uuid.UUID | None
    payment_id: uuid.UUID | None


class AccountSummary(ORM):
    id: uuid.UUID
    account_number: str
    account_type: str
    product_name: str
    nickname: str | None


class TransactionDetail(TransactionOut):
    account: AccountSummary


class TransferRequest(StrictInput):
    from_account_id: uuid.UUID
    to_account_id: uuid.UUID
    amount: PositiveAmount
    description: str | None = Field(default=None, max_length=140)


class TransferOut(ORM):
    id: uuid.UUID
    reference: str
    from_account_id: uuid.UUID
    to_account_id: uuid.UUID
    from_account: AccountSummary
    to_account: AccountSummary
    amount: Decimal
    description: str | None
    status: str
    created_at: datetime


class PayeeDirectoryOut(ORM):
    id: uuid.UUID
    name: str
    category: str
    account_number_hint: str
    account_number_length: int


class CustomerPayeeOut(ORM):
    id: uuid.UUID
    nickname: str | None
    account_reference_masked: str
    payee: PayeeDirectoryOut
    created_at: datetime


class CustomerPayeeCreate(StrictInput):
    payee_id: uuid.UUID
    account_reference: str = Field(min_length=4, max_length=30)
    nickname: str | None = Field(default=None, max_length=60)


class CustomerPayeeUpdate(StrictInput):
    nickname: str | None = Field(default=None, max_length=60)


class PaymentCreate(StrictInput):
    from_account_id: uuid.UUID
    payee_id: uuid.UUID = Field(description="Identifier of one of the customer's saved payees")
    amount: PositiveAmount
    payment_date: date
    frequency: Literal["once", "weekly", "biweekly", "monthly"] = "once"
    end_date: date | None = None
    memo: str | None = Field(default=None, max_length=140)


class PaymentOut(ORM):
    id: uuid.UUID
    reference: str
    from_account: AccountSummary
    payee_id: uuid.UUID
    payee_name: str
    payee_nickname: str | None
    amount: Decimal
    memo: str | None
    frequency: str
    scheduled_date: date
    end_date: date | None
    status: str
    failure_reason: str | None
    parent_payment_id: uuid.UUID | None
    transaction_id: uuid.UUID | None
    processed_at: datetime | None
    cancelled_at: datetime | None
    created_at: datetime


class StatementOut(ORM):
    id: uuid.UUID
    document_number: str
    account: AccountSummary
    period_start: date
    period_end: date
    opening_balance: Decimal
    closing_balance: Decimal
    total_credits: Decimal
    total_debits: Decimal
    transaction_count: int
    generated_at: datetime


class NotificationOut(ORM):
    id: uuid.UUID
    category: str
    title: str
    body: str
    read_at: datetime | None
    created_at: datetime


class SpendingMonth(BaseModel):
    month: str
    total: Decimal
    categories: dict[str, Decimal]


class DashboardOut(BaseModel):
    greeting_name: str
    customer_since: date
    total_available: Decimal
    credit_balance_owing: Decimal
    accounts: list[AccountOut]
    recent_transactions: list[TransactionOut]
    monthly_spending: list[SpendingMonth]
    scheduled_payments: list[PaymentOut]
    notifications: list[NotificationOut]
    unread_notifications: int


class TicketMessageOut(ORM):
    id: uuid.UUID
    author_role: str
    author_name: str
    body: str
    created_at: datetime


class TicketOut(ORM):
    id: uuid.UUID
    reference: str
    subject: str
    category: str
    status: str
    priority: str
    created_at: datetime
    updated_at: datetime


class TicketDetail(TicketOut):
    messages: list[TicketMessageOut]


class TicketCreate(StrictInput):
    subject: str = Field(min_length=4, max_length=140)
    category: str = Field(max_length=40)
    description: str = Field(min_length=10, max_length=4000)


class TicketReply(StrictInput):
    body: str = Field(min_length=1, max_length=4000)


class ProfileOut(BaseModel):
    customer_number: str
    first_name: str
    last_name: str
    email: str
    phone: str
    date_of_birth: date
    address_line1: str
    address_line2: str | None
    city: str
    province: str
    postal_code: str
    customer_since: date
    communication_preferences: dict
    security_preferences: dict
    last_login_at: datetime | None
    password_changed_at: datetime | None


PROVINCES = Literal["AB", "BC", "MB", "NB", "NL", "NS", "NT", "NU", "ON", "PE", "QC", "SK", "YT"]


class ProfileUpdate(StrictInput):
    phone: str | None = Field(default=None, pattern=r"^\+?1?[ -]?\(?\d{3}\)?[ -]?\d{3}[ -]?\d{4}$")
    email: str | None = Field(default=None, max_length=254)
    address_line1: str | None = Field(default=None, min_length=3, max_length=120)
    address_line2: str | None = Field(default=None, max_length=120)
    city: str | None = Field(default=None, min_length=2, max_length=60)
    province: PROVINCES | None = None
    postal_code: str | None = Field(default=None, pattern=r"^[A-Za-z]\d[A-Za-z][ -]?\d[A-Za-z]\d$")
    current_password: str | None = Field(default=None, max_length=128, description="Required to change email")

    @field_validator("email")
    @classmethod
    def _email(cls, v):
        if v is None:
            return v
        from email_validator import EmailNotValidError, validate_email

        try:
            return validate_email(v, check_deliverability=False).normalized.lower()
        except EmailNotValidError as exc:
            raise ValueError("Enter a valid email address.") from exc

    @field_validator("postal_code")
    @classmethod
    def _postal(cls, v):
        if v is None:
            return v
        v = v.upper().replace("-", "").replace(" ", "")
        return f"{v[:3]} {v[3:]}"


class CommunicationPreferences(StrictInput):
    email_notifications: bool
    sms_notifications: bool
    paper_statements: bool
    marketing_messages: bool


class SecurityPreferences(StrictInput):
    login_alerts: bool
    transfer_alerts: bool
    large_transaction_alerts: bool
