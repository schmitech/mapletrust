import uuid
from datetime import date

from fastapi import APIRouter, Depends, Query
from fastapi.responses import Response
from sqlalchemy.orm import Session

from app.api.serializers import account_out
from app.core.database import get_db
from app.schemas.banking import AccountOut, DashboardOut, TransactionDetail, TransactionOut
from app.schemas.common import Page
from app.security.dependencies import AuthContext, require_customer
from app.services import accounts as svc
from app.api.serializers import payment_out
from app.services.audit import record_audit

router = APIRouter(tags=["Accounts"])
customers = APIRouter(prefix="/customers", tags=["Customers"])
transactions = APIRouter(prefix="/transactions", tags=["Transactions"])


class TxnFilters:
    def __init__(
        self,
        start_date: date | None = Query(None, description="Inclusive, local (America/Toronto) date"),
        end_date: date | None = Query(None, description="Inclusive, local date"),
        q: str | None = Query(None, max_length=80, description="Search description, merchant or reference"),
        category: str | None = Query(None, max_length=40),
        direction: str | None = Query(None, pattern="^(credit|debit)$"),
        page: int = Query(1, ge=1, le=10000),
        page_size: int = Query(25, ge=1, le=100),
    ):
        self.start_date, self.end_date, self.q = start_date, end_date, q
        self.category, self.direction, self.page, self.page_size = category, direction, page, page_size

    def query(self, account_ids):
        return svc.transaction_query(account_ids, start=self.start_date, end=self.end_date, q=self.q,
                                     category=self.category, direction=self.direction)


@customers.get("/me/dashboard", response_model=DashboardOut, summary="Customer dashboard summary")
def dashboard(auth: AuthContext = Depends(require_customer), db: Session = Depends(get_db)):
    d = svc.dashboard(db, auth.customer)
    return DashboardOut(
        greeting_name=auth.customer.first_name,
        customer_since=auth.customer.customer_since,
        total_available=d["total_available"],
        credit_balance_owing=d["credit_balance_owing"],
        accounts=[account_out(a) for a in d["accounts"]],
        recent_transactions=d["recent_transactions"],
        monthly_spending=d["monthly_spending"],
        scheduled_payments=[payment_out(p) for p in d["scheduled_payments"]],
        notifications=d["notifications"],
        unread_notifications=d["unread_notifications"],
    )


@router.get("/accounts", response_model=list[AccountOut])
def list_accounts(auth: AuthContext = Depends(require_customer), db: Session = Depends(get_db)):
    return [account_out(a) for a in svc.list_accounts(db, auth.customer)]


@router.get("/accounts/{account_id}", response_model=AccountOut)
def get_account(account_id: uuid.UUID, auth: AuthContext = Depends(require_customer), db: Session = Depends(get_db)):
    return account_out(svc.get_owned_account(db, auth.customer, account_id))


@router.get("/accounts/{account_id}/transactions", response_model=Page[TransactionOut])
def account_transactions(account_id: uuid.UUID, f: TxnFilters = Depends(), auth: AuthContext = Depends(require_customer),
                         db: Session = Depends(get_db)):
    acct = svc.get_owned_account(db, auth.customer, account_id)
    return svc.paginate(db, f.query([acct.id]), f.page, f.page_size, svc.TXN_ORDER)


@router.get("/accounts/{account_id}/transactions/export", summary="Export transactions as CSV",
            response_class=Response, responses={200: {"content": {"text/csv": {}}}})
def export_transactions(account_id: uuid.UUID, f: TxnFilters = Depends(), auth: AuthContext = Depends(require_customer),
                        db: Session = Depends(get_db)):
    acct = svc.get_owned_account(db, auth.customer, account_id)
    body = svc.export_csv(db, acct, f.query([acct.id]))
    record_audit(db, actor_user_id=auth.user.id, actor_role="customer", action="transactions.exported",
                 resource_type="account", resource_id=acct.id)
    db.commit()
    filename = f"mapletrust-{acct.account_type}-{acct.account_number[-4:]}-transactions.csv"
    return Response(body, media_type="text/csv; charset=utf-8",
                    headers={"Content-Disposition": f'attachment; filename="{filename}"'})


@transactions.get("", response_model=Page[TransactionOut], summary="Transactions across all of the customer's accounts")
def all_transactions(account_id: uuid.UUID | None = None, f: TxnFilters = Depends(),
                     auth: AuthContext = Depends(require_customer), db: Session = Depends(get_db)):
    if account_id:
        ids = [svc.get_owned_account(db, auth.customer, account_id).id]
    else:
        ids = [a.id for a in svc.list_accounts(db, auth.customer)]
    return svc.paginate(db, f.query(ids), f.page, f.page_size, svc.TXN_ORDER)


@transactions.get("/categories", response_model=list[str])
def categories(auth: AuthContext = Depends(require_customer)):
    return svc.CATEGORIES


@transactions.get("/spending", summary="Monthly spending by category")
def spending(months: int = Query(6, ge=1, le=12), auth: AuthContext = Depends(require_customer),
             db: Session = Depends(get_db)):
    from app.schemas.banking import SpendingMonth

    return [SpendingMonth(**m) for m in svc.monthly_spending(db, auth.customer, months)]


@transactions.get("/{transaction_id}", response_model=TransactionDetail)
def get_transaction(transaction_id: uuid.UUID, auth: AuthContext = Depends(require_customer),
                    db: Session = Depends(get_db)):
    return svc.get_owned_transaction(db, auth.customer, transaction_id)
