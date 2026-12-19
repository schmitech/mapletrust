"""Server-side session lifecycle: creation, validation, expiry and revocation."""

import uuid
from dataclasses import dataclass
from datetime import datetime, timedelta

from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.context import client_ip_var
from app.models import User, UserSession
from app.models.base import utcnow
from app.security.tokens import new_token, token_digest
from app.services.audit import record_auth_event
from app.services.telemetry import telemetry

TOUCH_INTERVAL = timedelta(seconds=15)


def idle_timeout_for(role: str) -> timedelta:
    s = get_settings()
    minutes = s.admin_idle_timeout_minutes if role == "admin" else s.customer_idle_timeout_minutes
    return timedelta(minutes=minutes)


@dataclass
class IssuedSession:
    session: UserSession
    token: str
    csrf_token: str


def create_session(db: Session, user: User, user_agent: str | None) -> IssuedSession:
    now = utcnow()
    token, csrf = new_token(), new_token()
    absolute = now + timedelta(minutes=get_settings().session_absolute_timeout_minutes)
    sess = UserSession(
        user_id=user.id,
        token_hash=token_digest(token),
        csrf_hash=token_digest(csrf),
        role=user.role,
        created_at=now,
        last_seen_at=now,
        idle_expires_at=min(now + idle_timeout_for(user.role), absolute),
        absolute_expires_at=absolute,
        ip_address=client_ip_var.get(),
        user_agent=(user_agent or "")[:255] or None,
    )
    db.add(sess)
    db.flush()
    telemetry.record_event(
        "session.created", "Session created", role=user.role, session=str(sess.id)[:8]
    )
    return IssuedSession(sess, token, csrf)


class SessionInvalid(Exception):
    def __init__(self, reason: str):
        self.reason = reason


def _expire(db: Session, sess: UserSession, now: datetime) -> None:
    sess.revoked_at = now
    sess.revoke_reason = "expired"
    record_auth_event(db, event_type="session_expired", success=True, user_id=sess.user_id)
    telemetry.record_event(
        "session.expired", "Session expired", role=sess.role, session=str(sess.id)[:8]
    )


def resolve_session(db: Session, token: str) -> UserSession:
    """Return the active session for a token or raise SessionInvalid."""
    sess = db.scalar(select(UserSession).where(UserSession.token_hash == token_digest(token)))
    if sess is None:
        raise SessionInvalid("unknown")
    if sess.revoked_at is not None:
        raise SessionInvalid("expired" if sess.revoke_reason == "expired" else "revoked")
    now = utcnow()
    if now >= sess.idle_expires_at or now >= sess.absolute_expires_at:
        _expire(db, sess, now)
        db.commit()
        raise SessionInvalid("expired")
    if sess.user.status != "active":
        sess.revoked_at = now
        sess.revoke_reason = "user_inactive"
        db.commit()
        raise SessionInvalid("revoked")
    if now - sess.last_seen_at >= TOUCH_INTERVAL:
        sess.last_seen_at = now
        sess.idle_expires_at = min(now + idle_timeout_for(sess.role), sess.absolute_expires_at)
        db.commit()
    return sess


def revoke_session(db: Session, sess: UserSession, reason: str) -> None:
    sess.revoked_at = utcnow()
    sess.revoke_reason = reason


def revoke_user_sessions(
    db: Session, user_id: uuid.UUID, reason: str, except_session_id: uuid.UUID | None = None
) -> int:
    stmt = (
        update(UserSession)
        .where(UserSession.user_id == user_id, UserSession.revoked_at.is_(None))
        .values(revoked_at=utcnow(), revoke_reason=reason)
    )
    if except_session_id is not None:
        stmt = stmt.where(UserSession.id != except_session_id)
    return db.execute(stmt).rowcount or 0


def sweep_expired_sessions(db: Session) -> int:
    """Mark idle/absolute-expired sessions as expired. Returns count expired."""
    now = utcnow()
    expired = db.scalars(
        select(UserSession).where(
            UserSession.revoked_at.is_(None),
            (UserSession.idle_expires_at <= now) | (UserSession.absolute_expires_at <= now),
        )
    ).all()
    for sess in expired:
        _expire(db, sess, now)
    db.commit()
    return len(expired)


def count_active_sessions(db: Session) -> int:
    from sqlalchemy import func

    now = utcnow()
    return db.scalar(
        select(func.count(UserSession.id)).where(
            UserSession.revoked_at.is_(None),
            UserSession.idle_expires_at > now,
            UserSession.absolute_expires_at > now,
        )
    ) or 0
