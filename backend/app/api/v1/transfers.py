import uuid

from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.serializers import transfer_out
from app.core.database import get_db
from app.models import Transfer
from app.schemas.banking import TransferOut, TransferRequest
from app.schemas.common import Page
from app.security.dependencies import AuthContext, require_customer
from app.services import transfers as svc
from app.services.accounts import paginate

router = APIRouter(prefix="/transfers", tags=["Transfers"])


@router.post("", response_model=TransferOut, status_code=201, summary="Transfer between the customer's own accounts")
def create_transfer(body: TransferRequest, auth: AuthContext = Depends(require_customer), db: Session = Depends(get_db)):
    t = svc.create_transfer(db, auth.customer, from_account_id=body.from_account_id, to_account_id=body.to_account_id,
                            amount=body.amount, description=body.description)
    return transfer_out(t)


@router.get("", response_model=Page[TransferOut])
def list_transfers(page: int = Query(1, ge=1), page_size: int = Query(20, ge=1, le=100),
                   auth: AuthContext = Depends(require_customer), db: Session = Depends(get_db)):
    stmt = select(Transfer).where(Transfer.customer_id == auth.customer.id)
    result = paginate(db, stmt, page, page_size, (Transfer.created_at.desc(),))
    result["items"] = [transfer_out(t) for t in result["items"]]
    return result


@router.get("/{transfer_id}", response_model=TransferOut, summary="Transfer receipt")
def get_transfer(transfer_id: uuid.UUID, auth: AuthContext = Depends(require_customer), db: Session = Depends(get_db)):
    return transfer_out(svc.get_transfer(db, auth.customer, transfer_id))
