import uuid
from datetime import date, datetime
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, Field

from app.schemas.banking import AccountOut, TicketDetail, TicketOut, TransactionOut
from app.schemas.common import ORM, StrictInput


class AdminCustomerRow(BaseModel):
    id: uuid.UUID
    customer_number: str
    full_name: str
    email: str
    city: str
    province: str
    status: str
    locked: bool
    account_count: int
    total_deposits: Decimal
    last_login_at: datetime | None
    customer_since: date


class AuthEventOut(ORM):
    id: uuid.UUID
    user_id: uuid.UUID | None
    email: str | None
    event_type: str
    success: bool
    reason: str | None
    ip_address: str | None
    user_agent: str | None
    correlation_id: str | None
    created_at: datetime


class AdminCustomerDetail(AdminCustomerRow):
    first_name: str
    last_name: str
    phone: str
    date_of_birth: date
    address_line1: str
    address_line2: str | None
    postal_code: str
    failed_login_count: int
    locked_until: datetime | None
    accounts: list[AccountOut]
    tickets: list[TicketOut]
    recent_auth_events: list[AuthEventOut]


class CustomerStatusUpdate(StrictInput):
    status: Literal["active", "suspended"]
    reason: str = Field(min_length=3, max_length=200)


class AccountStatusUpdate(StrictInput):
    status: Literal["active", "frozen"]
    reason: str = Field(min_length=3, max_length=200)


class AdminAccountRow(AccountOut):
    customer_id: uuid.UUID
    customer_name: str
    customer_number: str


class AdminTransactionRow(TransactionOut):
    account_number: str
    account_type: str
    customer_id: uuid.UUID
    customer_name: str


class AdminTicketRow(TicketOut):
    customer_id: uuid.UUID
    customer_name: str
    assigned_to: str | None
    message_count: int


class AdminTicketDetail(TicketDetail):
    customer_id: uuid.UUID
    customer_name: str
    customer_email: str
    assigned_to: str | None


class StaffReply(StrictInput):
    body: str = Field(min_length=1, max_length=4000)
    status: Literal["open", "in_progress", "awaiting_customer", "resolved", "closed"] | None = None


class TicketUpdate(StrictInput):
    status: Literal["open", "in_progress", "awaiting_customer", "resolved", "closed"] | None = None
    priority: Literal["low", "normal", "high"] | None = None
    assign_to_me: bool | None = None


class AuditLogOut(ORM):
    id: uuid.UUID
    actor_user_id: uuid.UUID | None
    actor_email: str | None = None
    actor_role: str | None
    action: str
    resource_type: str
    resource_id: str | None
    details: dict
    ip_address: str | None
    correlation_id: str | None
    created_at: datetime


class ActiveSessionOut(BaseModel):
    id: uuid.UUID
    email: str
    role: str
    created_at: datetime
    last_seen_at: datetime
    idle_expires_at: datetime
    ip_address: str | None


class DailyActivity(BaseModel):
    date: date
    logins: int
    failed_logins: int
    transfers: int
    payments: int
    tickets: int


class ActivityOut(BaseModel):
    active_sessions: list[ActiveSessionOut]
    daily: list[DailyActivity]


class ContactMessageOut(ORM):
    id: uuid.UUID
    reference: str
    name: str
    email: str
    phone: str | None
    topic: str
    message: str
    status: str
    created_at: datetime


class OverviewOut(BaseModel):
    customers_total: int
    customers_active: int
    customers_suspended: int
    accounts_by_type: dict[str, int]
    accounts_frozen: int
    total_deposits: Decimal
    total_credit_owing: Decimal
    transactions_24h: int
    transfers_24h: int
    transfer_volume_24h: Decimal
    scheduled_payments: int
    open_tickets: int
    tickets_by_status: dict[str, int]
    logins_24h: int
    failed_logins_24h: int
    active_sessions: int
    recent_transactions: list[AdminTransactionRow]
