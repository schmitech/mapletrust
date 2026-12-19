from decimal import Decimal
from typing import Literal

from fastapi import APIRouter, Depends, Query, Request
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.errors import AppError
from app.models import Branch, ContactMessage, Faq, Product
from app.schemas.common import ORM, StrictInput
from app.security import rate_limit
from app.services import mortgage
from app.services.support import new_ticket_reference
from app.services.telemetry import telemetry

router = APIRouter(prefix="/public", tags=["Public"])


class BranchOut(ORM):
    transit_number: str
    name: str
    address: str
    city: str
    province: str
    postal_code: str
    phone: str
    hours: dict
    services: list[str]


class ProductOut(ORM):
    slug: str
    category: str
    name: str
    summary: str
    features: list[str]
    monthly_fee: Decimal | None
    rate: Decimal | None
    rate_label: str | None


class FaqOut(ORM):
    topic: str
    question: str
    answer: str


class ContactIn(StrictInput):
    name: str = Field(min_length=2, max_length=120)
    email: str = Field(max_length=254)
    phone: str | None = Field(default=None, max_length=20, pattern=r"^[0-9+()\- ]{7,20}$")
    topic: Literal["General inquiry", "Personal banking", "Mortgages", "Credit cards", "Online banking", "Feedback"]
    message: str = Field(min_length=10, max_length=2000)

    @field_validator("email")
    @classmethod
    def _email(cls, v):
        from email_validator import EmailNotValidError, validate_email

        try:
            return validate_email(v, check_deliverability=False).normalized
        except EmailNotValidError as exc:
            raise ValueError("Enter a valid email address.") from exc


class ContactOut(BaseModel):
    reference: str
    message: str


class MortgageOut(BaseModel):
    errors: list[str]
    mortgage_amount: Decimal | None = None
    insurance_premium: Decimal | None = None
    total_principal: Decimal | None = None
    payment: Decimal | None = None
    payments_per_year: int | None = None
    total_interest: Decimal | None = None
    total_cost: Decimal | None = None
    payoff_years: float | None = None
    schedule: list[dict] = []


@router.get("/branches", response_model=list[BranchOut])
def branches(q: str | None = Query(None, max_length=60), province: str | None = Query(None, pattern="^[A-Z]{2}$"),
             db: Session = Depends(get_db)):
    stmt = select(Branch).order_by(Branch.province, Branch.city, Branch.name)
    if q:
        like = f"%{q.strip()}%"
        stmt = stmt.where(or_(Branch.name.ilike(like), Branch.city.ilike(like), Branch.address.ilike(like),
                              Branch.postal_code.ilike(like)))
    if province:
        stmt = stmt.where(Branch.province == province)
    return list(db.scalars(stmt))


@router.get("/products", response_model=list[ProductOut])
def products(category: str | None = Query(None, max_length=30), db: Session = Depends(get_db)):
    stmt = select(Product).order_by(Product.sort_order)
    if category:
        stmt = stmt.where(Product.category == category)
    return list(db.scalars(stmt))


@router.get("/faqs", response_model=list[FaqOut])
def faqs(db: Session = Depends(get_db)):
    return list(db.scalars(select(Faq).order_by(Faq.sort_order)))


@router.post("/contact", response_model=ContactOut, status_code=201)
def contact(body: ContactIn, request: Request, db: Session = Depends(get_db)):
    rate_limit.enforce("public_forms", f"contact:{request.client.host if request.client else 'unknown'}")
    msg = ContactMessage(reference=new_ticket_reference().replace("MT-", "CM-"), **body.model_dump())
    db.add(msg)
    db.commit()
    telemetry.record_event("business.contact_received", "Contact form submitted", topic=body.topic)
    return ContactOut(reference=msg.reference,
                      message="Thank you. A MapleTrust representative will respond within two business days.")


@router.get("/mortgage-calculator", response_model=MortgageOut, summary="Estimate mortgage payments")
def mortgage_calculator(
    price: float = Query(..., gt=10_000, le=20_000_000),
    down_payment: float = Query(..., ge=0),
    rate: float = Query(..., gt=0, le=25, description="Annual interest rate in percent"),
    amortization_years: int = Query(25, ge=5, le=30),
    frequency: Literal["monthly", "semi_monthly", "biweekly", "weekly", "accelerated_biweekly", "accelerated_weekly"] = "monthly",
):
    if down_payment > price:
        raise AppError(422, "invalid_down_payment", "Down payment cannot exceed the purchase price.")
    return mortgage.calculate(price, down_payment, rate, amortization_years, frequency)
