import uuid
from typing import Literal

from fastapi import APIRouter, Depends, Query, Response
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.serializers import payee_out, payment_out
from app.core.database import get_db
from app.models import CustomerPayee, Payee, Payment
from app.schemas.banking import (
    CustomerPayeeCreate,
    CustomerPayeeOut,
    CustomerPayeeUpdate,
    PayeeDirectoryOut,
    PaymentCreate,
    PaymentOut,
)
from app.schemas.common import Page
from app.security.dependencies import AuthContext, ensure_owned, require_customer
from app.services import payments as svc
from app.services.accounts import local_today, paginate

payees = APIRouter(prefix="/payees", tags=["Payees"])
payments = APIRouter(prefix="/payments", tags=["Payments"])


@payees.get("/directory", response_model=list[PayeeDirectoryOut], summary="Directory of available billers")
def directory(q: str | None = Query(None, max_length=60), auth: AuthContext = Depends(require_customer),
              db: Session = Depends(get_db)):
    stmt = select(Payee).order_by(Payee.name)
    if q:
        stmt = stmt.where(Payee.name.ilike(f"%{q}%"))
    return list(db.scalars(stmt))


@payees.get("", response_model=list[CustomerPayeeOut], summary="The customer's saved payees")
def my_payees(auth: AuthContext = Depends(require_customer), db: Session = Depends(get_db)):
    rows = db.scalars(
        select(CustomerPayee).where(CustomerPayee.customer_id == auth.customer.id, CustomerPayee.status == "active")
        .order_by(CustomerPayee.created_at)
    )
    return [payee_out(cp) for cp in rows]


@payees.post("", response_model=CustomerPayeeOut, status_code=201)
def add_payee(body: CustomerPayeeCreate, auth: AuthContext = Depends(require_customer), db: Session = Depends(get_db)):
    return payee_out(svc.add_payee(db, auth.customer, body.payee_id, body.account_reference, body.nickname))


@payees.patch("/{payee_id}", response_model=CustomerPayeeOut)
def update_payee(payee_id: uuid.UUID, body: CustomerPayeeUpdate, auth: AuthContext = Depends(require_customer),
                 db: Session = Depends(get_db)):
    return payee_out(svc.update_payee(db, auth.customer, payee_id, body.nickname))


@payees.delete("/{payee_id}", status_code=204)
def remove_payee(payee_id: uuid.UUID, auth: AuthContext = Depends(require_customer), db: Session = Depends(get_db)):
    svc.remove_payee(db, auth.customer, payee_id)
    return Response(status_code=204)


@payments.get("", response_model=Page[PaymentOut])
def list_payments(
    status: Literal["scheduled", "completed", "cancelled", "failed"] | None = None,
    recurring_only: bool = False,
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    auth: AuthContext = Depends(require_customer),
    db: Session = Depends(get_db),
):
    stmt = select(Payment).where(Payment.customer_id == auth.customer.id)
    if status:
        stmt = stmt.where(Payment.status == status)
    if recurring_only:
        stmt = stmt.where(Payment.frequency != "once")
    order = (Payment.scheduled_date.asc(),) if status == "scheduled" else (Payment.scheduled_date.desc(), Payment.created_at.desc())
    result = paginate(db, stmt, page, page_size, order)
    result["items"] = [payment_out(p) for p in result["items"]]
    return result


@payments.post("", response_model=PaymentOut, status_code=201, summary="Pay a bill now or schedule a payment")
def create_payment(body: PaymentCreate, auth: AuthContext = Depends(require_customer), db: Session = Depends(get_db)):
    p = svc.create_payment(
        db, auth.customer, from_account_id=body.from_account_id, customer_payee_id=body.payee_id, amount=body.amount,
        payment_date=body.payment_date, frequency=body.frequency, end_date=body.end_date, memo=body.memo,
        today=local_today(),
    )
    return payment_out(p)


@payments.get("/{payment_id}", response_model=PaymentOut)
def get_payment(payment_id: uuid.UUID, auth: AuthContext = Depends(require_customer), db: Session = Depends(get_db)):
    p = db.get(Payment, payment_id)
    return payment_out(ensure_owned(p, p is not None and p.customer_id == auth.customer.id, "Payment"))


@payments.post("/{payment_id}/cancel", response_model=PaymentOut)
def cancel_payment(payment_id: uuid.UUID, auth: AuthContext = Depends(require_customer), db: Session = Depends(get_db)):
    return payment_out(svc.cancel_payment(db, auth.customer, payment_id))
