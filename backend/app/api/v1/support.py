import uuid

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.models import SupportTicket
from app.schemas.banking import TicketCreate, TicketDetail, TicketMessageOut, TicketOut, TicketReply
from app.security.dependencies import AuthContext, require_customer
from app.services import support as svc

router = APIRouter(prefix="/support", tags=["Support"])


@router.get("/categories", response_model=list[str])
def categories(auth: AuthContext = Depends(require_customer)):
    return svc.TICKET_CATEGORIES


@router.get("/tickets", response_model=list[TicketOut])
def list_tickets(auth: AuthContext = Depends(require_customer), db: Session = Depends(get_db)):
    return list(db.scalars(select(SupportTicket).where(SupportTicket.customer_id == auth.customer.id)
                           .order_by(SupportTicket.updated_at.desc())))


@router.post("/tickets", response_model=TicketDetail, status_code=201)
def create_ticket(body: TicketCreate, auth: AuthContext = Depends(require_customer), db: Session = Depends(get_db)):
    return svc.create_ticket(db, auth.customer, body.subject, body.category, body.description)


@router.get("/tickets/{ticket_id}", response_model=TicketDetail)
def get_ticket(ticket_id: uuid.UUID, auth: AuthContext = Depends(require_customer), db: Session = Depends(get_db)):
    return svc.get_customer_ticket(db, auth.customer, ticket_id)


@router.post("/tickets/{ticket_id}/messages", response_model=TicketMessageOut, status_code=201)
def reply(ticket_id: uuid.UUID, body: TicketReply, auth: AuthContext = Depends(require_customer),
          db: Session = Depends(get_db)):
    return svc.customer_reply(db, auth.customer, ticket_id, body.body)


@router.post("/tickets/{ticket_id}/close", response_model=TicketOut)
def close(ticket_id: uuid.UUID, auth: AuthContext = Depends(require_customer), db: Session = Depends(get_db)):
    return svc.customer_close(db, auth.customer, ticket_id)
