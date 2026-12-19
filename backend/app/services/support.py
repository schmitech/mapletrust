import secrets
import uuid

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.errors import AppError, conflict
from app.models import Customer, SupportTicket, TicketMessage, User
from app.models.base import utcnow
from app.security.dependencies import ensure_owned
from app.services.audit import record_audit
from app.services.notifications import notify

TICKET_CATEGORIES = [
    "Account inquiry",
    "Transfers & payments",
    "Online banking access",
    "Cards",
    "Statements & documents",
    "Fraud & security",
    "Other",
]
STATUSES = ["open", "in_progress", "awaiting_customer", "resolved", "closed"]
PRIORITIES = ["low", "normal", "high"]


def new_ticket_reference() -> str:
    return f"MT-{secrets.randbelow(900000) + 100000}"


def get_customer_ticket(db: Session, customer: Customer, ticket_id: uuid.UUID) -> SupportTicket:
    t = db.get(SupportTicket, ticket_id)
    return ensure_owned(t, t is not None and t.customer_id == customer.id, "Ticket")


def create_ticket(db: Session, customer: Customer, subject: str, category: str, description: str) -> SupportTicket:
    if category not in TICKET_CATEGORIES:
        raise AppError(422, "invalid_category", "Unknown ticket category.")
    ticket = SupportTicket(
        reference=new_ticket_reference(), customer_id=customer.id, subject=subject,
        category=category, status="open", priority="normal",
    )
    db.add(ticket)
    db.flush()
    db.add(TicketMessage(ticket_id=ticket.id, author_user_id=customer.user_id, author_role="customer",
                         author_name=customer.full_name, body=description))
    record_audit(db, actor_user_id=customer.user_id, actor_role="customer", action="ticket.created",
                 resource_type="support_ticket", resource_id=ticket.id, details={"reference": ticket.reference})
    db.commit()
    return ticket


def customer_reply(db: Session, customer: Customer, ticket_id: uuid.UUID, body: str) -> TicketMessage:
    ticket = get_customer_ticket(db, customer, ticket_id)
    if ticket.status == "closed":
        raise conflict("This ticket is closed. Please open a new ticket.", "ticket_closed")
    msg = TicketMessage(ticket_id=ticket.id, author_user_id=customer.user_id, author_role="customer",
                        author_name=customer.full_name, body=body)
    db.add(msg)
    if ticket.status in ("awaiting_customer", "resolved"):
        ticket.status = "open"
    ticket.updated_at = utcnow()
    record_audit(db, actor_user_id=customer.user_id, actor_role="customer", action="ticket.replied",
                 resource_type="support_ticket", resource_id=ticket.id)
    db.commit()
    return msg


def customer_close(db: Session, customer: Customer, ticket_id: uuid.UUID) -> SupportTicket:
    ticket = get_customer_ticket(db, customer, ticket_id)
    if ticket.status == "closed":
        raise conflict("This ticket is already closed.", "ticket_closed")
    ticket.status = "closed"
    ticket.updated_at = utcnow()
    record_audit(db, actor_user_id=customer.user_id, actor_role="customer", action="ticket.closed",
                 resource_type="support_ticket", resource_id=ticket.id)
    db.commit()
    return ticket


def staff_reply(db: Session, admin: User, ticket_id: uuid.UUID, body: str, status: str | None) -> TicketMessage:
    ticket = db.get(SupportTicket, ticket_id)
    if ticket is None:
        raise AppError(404, "not_found", "Ticket not found.")
    msg = TicketMessage(ticket_id=ticket.id, author_user_id=admin.id, author_role="admin",
                        author_name=admin.display_name, body=body)
    db.add(msg)
    ticket.status = status or "awaiting_customer"
    ticket.assigned_admin_id = ticket.assigned_admin_id or admin.id
    ticket.updated_at = utcnow()
    notify(db, ticket.customer_id, "support", f"New reply on ticket {ticket.reference}",
           f"MapleTrust Support replied to “{ticket.subject}”.")
    record_audit(db, actor_user_id=admin.id, actor_role="admin", action="admin.ticket_replied",
                 resource_type="support_ticket", resource_id=ticket.id, details={"status": ticket.status})
    db.commit()
    return msg


def staff_update(db: Session, admin: User, ticket_id: uuid.UUID, *, status: str | None, priority: str | None,
                 assign_to_me: bool | None) -> SupportTicket:
    ticket = db.get(SupportTicket, ticket_id)
    if ticket is None:
        raise AppError(404, "not_found", "Ticket not found.")
    changes = {}
    if status and status != ticket.status:
        changes["status"] = [ticket.status, status]
        ticket.status = status
        if status in ("resolved", "closed"):
            notify(db, ticket.customer_id, "support", f"Ticket {ticket.reference} {status}",
                   f"Your support request “{ticket.subject}” was marked {status}.")
    if priority and priority != ticket.priority:
        changes["priority"] = [ticket.priority, priority]
        ticket.priority = priority
    if assign_to_me:
        changes["assigned_to"] = admin.display_name
        ticket.assigned_admin_id = admin.id
    ticket.updated_at = utcnow()
    record_audit(db, actor_user_id=admin.id, actor_role="admin", action="admin.ticket_updated",
                 resource_type="support_ticket", resource_id=ticket.id, details=changes)
    db.commit()
    return ticket


def ticket_counts(db: Session) -> dict[str, int]:
    return dict(db.execute(select(SupportTicket.status, func.count()).group_by(SupportTicket.status)).all())
