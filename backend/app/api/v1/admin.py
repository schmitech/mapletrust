import uuid
from datetime import date
from decimal import Decimal
from typing import Literal

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.api.serializers import account_out
from app.core.database import get_db
from app.core.errors import AppError
from app.models import (
    Account,
    AuditLog,
    AuthEvent,
    ContactMessage,
    Customer,
    SupportTicket,
    TicketMessage,
    Transaction,
    User,
)
from app.schemas.admin import (
    AccountStatusUpdate,
    ActivityOut,
    AdminAccountRow,
    AdminCustomerDetail,
    AdminCustomerRow,
    AdminTicketDetail,
    AdminTicketRow,
    AdminTransactionRow,
    AuditLogOut,
    AuthEventOut,
    ContactMessageOut,
    CustomerStatusUpdate,
    OverviewOut,
    StaffReply,
    TicketUpdate,
)
from app.schemas.banking import TicketMessageOut, TicketOut
from app.schemas.common import Page
from app.security.dependencies import AuthContext, require_admin
from app.services import admin as svc
from app.services import support
from app.services.accounts import paginate

router = APIRouter(prefix="/admin", tags=["Administration"])


def _page(db: Session, stmt, page: int, page_size: int, order) -> dict:
    total = db.scalar(select(func.count()).select_from(stmt.order_by(None).subquery())) or 0
    rows = db.execute(stmt.order_by(*order).offset((page - 1) * page_size).limit(page_size)).all()
    return {"rows": rows, "page": page, "page_size": page_size, "total": total, "pages": max(1, -(-total // page_size))}


@router.get("/overview", response_model=OverviewOut)
def overview(auth: AuthContext = Depends(require_admin), db: Session = Depends(get_db)):
    return svc.overview(db)


# ---------------------------------------------------------------- customers
@router.get("/customers", response_model=Page[AdminCustomerRow])
def customers(q: str | None = Query(None, max_length=80), status: Literal["active", "suspended"] | None = None,
              page: int = Query(1, ge=1), page_size: int = Query(25, ge=1, le=100),
              auth: AuthContext = Depends(require_admin), db: Session = Depends(get_db)):
    p = _page(db, svc.customer_rows_query(q, status), page, page_size, (Customer.last_name, Customer.first_name))
    return {**p, "items": [svc.customer_row(*r) for r in p.pop("rows")]}


@router.get("/customers/{customer_id}", response_model=AdminCustomerDetail)
def customer_detail(customer_id: uuid.UUID, auth: AuthContext = Depends(require_admin), db: Session = Depends(get_db)):
    c = svc.get_customer(db, customer_id)
    u = c.user
    accounts = list(db.scalars(select(Account).where(Account.customer_id == c.id).order_by(Account.account_type)))
    tickets = list(db.scalars(select(SupportTicket).where(SupportTicket.customer_id == c.id)
                              .order_by(SupportTicket.updated_at.desc())))
    events = list(db.scalars(select(AuthEvent).where(AuthEvent.user_id == u.id)
                             .order_by(AuthEvent.created_at.desc()).limit(15)))
    row = svc.customer_row(c, u, len(accounts), sum((a.balance for a in accounts if a.account_type != "credit"), Decimal(0)))
    svc.admin_action(db, auth.user, "admin.customer_viewed", "customer", c.id)
    db.commit()
    return AdminCustomerDetail(
        **row.model_dump(), first_name=c.first_name, last_name=c.last_name, phone=c.phone,
        date_of_birth=c.date_of_birth, address_line1=c.address_line1, address_line2=c.address_line2,
        postal_code=c.postal_code, failed_login_count=u.failed_login_count, locked_until=u.locked_until,
        accounts=[account_out(a) for a in accounts], tickets=[TicketOut.model_validate(t) for t in tickets],
        recent_auth_events=[AuthEventOut.model_validate(e) for e in events],
    )


@router.patch("/customers/{customer_id}/status", response_model=AdminCustomerRow)
def customer_status(customer_id: uuid.UUID, body: CustomerStatusUpdate, auth: AuthContext = Depends(require_admin),
                    db: Session = Depends(get_db)):
    c = svc.set_customer_status(db, auth.user, customer_id, body.status, body.reason)
    rows = db.execute(svc.customer_rows_query(None, None).where(Customer.id == c.id)).one()
    return svc.customer_row(*rows)


@router.post("/customers/{customer_id}/unlock", response_model=AdminCustomerRow)
def customer_unlock(customer_id: uuid.UUID, auth: AuthContext = Depends(require_admin), db: Session = Depends(get_db)):
    c = svc.unlock_customer(db, auth.user, customer_id)
    rows = db.execute(svc.customer_rows_query(None, None).where(Customer.id == c.id)).one()
    return svc.customer_row(*rows)


# ----------------------------------------------------------------- accounts
def _account_row(a: Account, c: Customer) -> AdminAccountRow:
    return AdminAccountRow(**account_out(a).model_dump(), customer_id=c.id, customer_name=c.full_name,
                           customer_number=c.customer_number)


@router.get("/accounts", response_model=Page[AdminAccountRow])
def accounts(q: str | None = Query(None, max_length=80),
             account_type: Literal["chequing", "savings", "credit"] | None = None,
             status: Literal["active", "frozen", "closed"] | None = None,
             page: int = Query(1, ge=1), page_size: int = Query(25, ge=1, le=100),
             auth: AuthContext = Depends(require_admin), db: Session = Depends(get_db)):
    stmt = select(Account, Customer).join(Customer, Customer.id == Account.customer_id)
    if q:
        like = f"%{q.strip()}%"
        stmt = stmt.where(or_(Account.account_number.ilike(like), Customer.last_name.ilike(like),
                              Customer.first_name.ilike(like), Customer.customer_number.ilike(like)))
    if account_type:
        stmt = stmt.where(Account.account_type == account_type)
    if status:
        stmt = stmt.where(Account.status == status)
    p = _page(db, stmt, page, page_size, (Customer.last_name, Account.account_type))
    return {**p, "items": [_account_row(a, c) for a, c in p.pop("rows")]}


@router.patch("/accounts/{account_id}/status", response_model=AdminAccountRow)
def account_status(account_id: uuid.UUID, body: AccountStatusUpdate, auth: AuthContext = Depends(require_admin),
                   db: Session = Depends(get_db)):
    a = svc.set_account_status(db, auth.user, account_id, body.status, body.reason)
    return _account_row(a, a.customer)


# ------------------------------------------------------------- transactions
@router.get("/transactions", response_model=Page[AdminTransactionRow], summary="Transaction monitoring")
def transactions(q: str | None = Query(None, max_length=80), min_amount: Decimal | None = Query(None, ge=0),
                 start_date: date | None = None, end_date: date | None = None,
                 category: str | None = Query(None, max_length=40), channel: str | None = Query(None, max_length=20),
                 page: int = Query(1, ge=1), page_size: int = Query(25, ge=1, le=100),
                 auth: AuthContext = Depends(require_admin), db: Session = Depends(get_db)):
    if start_date and end_date and start_date > end_date:
        raise AppError(400, "invalid_date_range", "Start date must be on or before end date.")
    stmt = svc.transactions_query(q, min_amount, start_date, end_date, category, channel)
    p = _page(db, stmt, page, page_size, (Transaction.posted_at.desc(), Transaction.sequence.desc()))
    return {**p, "items": [svc.transaction_row(*r) for r in p.pop("rows")]}


# ------------------------------------------------------------------ support
def _assigned_name(db: Session, user_id) -> str | None:
    return db.scalar(select(User.display_name).where(User.id == user_id)) if user_id else None


@router.get("/support/tickets", response_model=Page[AdminTicketRow])
def tickets(status: Literal["open", "in_progress", "awaiting_customer", "resolved", "closed"] | None = None,
            q: str | None = Query(None, max_length=80), page: int = Query(1, ge=1),
            page_size: int = Query(25, ge=1, le=100), auth: AuthContext = Depends(require_admin),
            db: Session = Depends(get_db)):
    msg_count = (select(func.count(TicketMessage.id)).where(TicketMessage.ticket_id == SupportTicket.id)
                 .correlate(SupportTicket).scalar_subquery())
    stmt = select(SupportTicket, Customer, msg_count).join(Customer, Customer.id == SupportTicket.customer_id)
    if status:
        stmt = stmt.where(SupportTicket.status == status)
    if q:
        like = f"%{q.strip()}%"
        stmt = stmt.where(or_(SupportTicket.subject.ilike(like), SupportTicket.reference.ilike(like),
                              Customer.last_name.ilike(like)))
    p = _page(db, stmt, page, page_size, (SupportTicket.updated_at.desc(),))
    items = [AdminTicketRow(**TicketOut.model_validate(t).model_dump(), customer_id=c.id, customer_name=c.full_name,
                            assigned_to=_assigned_name(db, t.assigned_admin_id), message_count=n)
             for t, c, n in p.pop("rows")]
    return {**p, "items": items}


def _ticket_detail(db: Session, t: SupportTicket) -> AdminTicketDetail:
    return AdminTicketDetail(
        **TicketOut.model_validate(t).model_dump(), messages=[TicketMessageOut.model_validate(m) for m in t.messages],
        customer_id=t.customer.id, customer_name=t.customer.full_name, customer_email=t.customer.user.email,
        assigned_to=_assigned_name(db, t.assigned_admin_id),
    )


@router.get("/support/tickets/{ticket_id}", response_model=AdminTicketDetail)
def ticket(ticket_id: uuid.UUID, auth: AuthContext = Depends(require_admin), db: Session = Depends(get_db)):
    t = db.get(SupportTicket, ticket_id)
    if t is None:
        raise AppError(404, "not_found", "Ticket not found.")
    return _ticket_detail(db, t)


@router.post("/support/tickets/{ticket_id}/messages", response_model=TicketMessageOut, status_code=201)
def ticket_reply(ticket_id: uuid.UUID, body: StaffReply, auth: AuthContext = Depends(require_admin),
                 db: Session = Depends(get_db)):
    return support.staff_reply(db, auth.user, ticket_id, body.body, body.status)


@router.patch("/support/tickets/{ticket_id}", response_model=AdminTicketDetail)
def ticket_update(ticket_id: uuid.UUID, body: TicketUpdate, auth: AuthContext = Depends(require_admin),
                  db: Session = Depends(get_db)):
    t = support.staff_update(db, auth.user, ticket_id, status=body.status, priority=body.priority,
                             assign_to_me=body.assign_to_me)
    return _ticket_detail(db, t)


# --------------------------------------------------------- activity & logs
@router.get("/activity", response_model=ActivityOut, summary="Application activity")
def activity(days: int = Query(14, ge=1, le=90), auth: AuthContext = Depends(require_admin),
             db: Session = Depends(get_db)):
    return svc.activity(db, days)


@router.get("/auth-events", response_model=Page[AuthEventOut], summary="Authentication history")
def auth_events(event_type: str | None = Query(None, max_length=40), success: bool | None = None,
                q: str | None = Query(None, max_length=80), page: int = Query(1, ge=1),
                page_size: int = Query(50, ge=1, le=200), auth: AuthContext = Depends(require_admin),
                db: Session = Depends(get_db)):
    stmt = select(AuthEvent)
    if event_type:
        stmt = stmt.where(AuthEvent.event_type == event_type)
    if success is not None:
        stmt = stmt.where(AuthEvent.success == success)
    if q:
        like = f"%{q.strip()}%"
        stmt = stmt.where(or_(AuthEvent.email.ilike(like), AuthEvent.ip_address.ilike(like),
                              AuthEvent.correlation_id.ilike(like)))
    return paginate(db, stmt, page, page_size, (AuthEvent.created_at.desc(),))


@router.get("/audit-logs", response_model=Page[AuditLogOut])
def audit_logs(action: str | None = Query(None, max_length=80), actor_role: Literal["customer", "admin"] | None = None,
               q: str | None = Query(None, max_length=80), page: int = Query(1, ge=1),
               page_size: int = Query(50, ge=1, le=200), auth: AuthContext = Depends(require_admin),
               db: Session = Depends(get_db)):
    stmt = select(AuditLog, User.email).outerjoin(User, User.id == AuditLog.actor_user_id)
    if action:
        stmt = stmt.where(AuditLog.action.ilike(f"%{action}%"))
    if actor_role:
        stmt = stmt.where(AuditLog.actor_role == actor_role)
    if q:
        like = f"%{q.strip()}%"
        stmt = stmt.where(or_(User.email.ilike(like), AuditLog.resource_id.ilike(like),
                              AuditLog.correlation_id.ilike(like)))
    p = _page(db, stmt, page, page_size, (AuditLog.created_at.desc(),))
    items = []
    for log, email in p.pop("rows"):
        out = AuditLogOut.model_validate(log)
        out.actor_email = email
        items.append(out)
    return {**p, "items": items}


@router.get("/contact-messages", response_model=Page[ContactMessageOut], summary="Public contact form submissions")
def contact_messages(page: int = Query(1, ge=1), page_size: int = Query(25, ge=1, le=100),
                     auth: AuthContext = Depends(require_admin), db: Session = Depends(get_db)):
    return paginate(db, select(ContactMessage), page, page_size, (ContactMessage.created_at.desc(),))
