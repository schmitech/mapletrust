import uuid

from sqlalchemy.orm import Session

from app.models import Notification


def notify(db: Session, customer_id: uuid.UUID, category: str, title: str, body: str) -> Notification:
    n = Notification(customer_id=customer_id, category=category, title=title[:120], body=body[:500])
    db.add(n)
    return n
