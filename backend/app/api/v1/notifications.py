import uuid

from fastapi import APIRouter, Depends, Query
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.models import Notification
from app.models.base import utcnow
from app.schemas.banking import NotificationOut
from app.schemas.common import Message, Page
from app.security.dependencies import AuthContext, ensure_owned, require_customer
from app.services.accounts import paginate

router = APIRouter(prefix="/notifications", tags=["Notifications"])


@router.get("", response_model=Page[NotificationOut])
def list_notifications(unread_only: bool = False, page: int = Query(1, ge=1), page_size: int = Query(20, ge=1, le=100),
                       auth: AuthContext = Depends(require_customer), db: Session = Depends(get_db)):
    stmt = select(Notification).where(Notification.customer_id == auth.customer.id)
    if unread_only:
        stmt = stmt.where(Notification.read_at.is_(None))
    return paginate(db, stmt, page, page_size, (Notification.created_at.desc(),))


@router.post("/{notification_id}/read", response_model=NotificationOut)
def mark_read(notification_id: uuid.UUID, auth: AuthContext = Depends(require_customer), db: Session = Depends(get_db)):
    n = db.get(Notification, notification_id)
    ensure_owned(n, n is not None and n.customer_id == auth.customer.id, "Notification")
    if n.read_at is None:
        n.read_at = utcnow()
        db.commit()
    return n


@router.post("/read-all", response_model=Message)
def mark_all_read(auth: AuthContext = Depends(require_customer), db: Session = Depends(get_db)):
    result = db.execute(
        update(Notification)
        .where(Notification.customer_id == auth.customer.id, Notification.read_at.is_(None))
        .values(read_at=utcnow())
    )
    db.commit()
    return Message(message=f"{result.rowcount} notifications marked as read.")
