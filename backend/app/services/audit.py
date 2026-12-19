"""Persistent audit and authentication event records."""

import uuid

from sqlalchemy.orm import Session

from app.core.context import client_ip_var, correlation_id_var
from app.models import AuditLog, AuthEvent


def record_audit(
    db: Session,
    *,
    actor_user_id: uuid.UUID | None,
    actor_role: str | None,
    action: str,
    resource_type: str,
    resource_id: str | uuid.UUID | None = None,
    details: dict | None = None,
) -> AuditLog:
    entry = AuditLog(
        actor_user_id=actor_user_id,
        actor_role=actor_role,
        action=action,
        resource_type=resource_type,
        resource_id=str(resource_id) if resource_id is not None else None,
        details=details or {},
        ip_address=client_ip_var.get(),
        correlation_id=correlation_id_var.get(),
    )
    db.add(entry)
    return entry


def record_auth_event(
    db: Session,
    *,
    event_type: str,
    success: bool,
    user_id: uuid.UUID | None = None,
    email: str | None = None,
    reason: str | None = None,
    user_agent: str | None = None,
) -> AuthEvent:
    entry = AuthEvent(
        event_type=event_type,
        success=success,
        user_id=user_id,
        email=(email or "")[:254] or None,
        reason=reason,
        ip_address=client_ip_var.get(),
        user_agent=(user_agent or "")[:255] or None,
        correlation_id=correlation_id_var.get(),
    )
    db.add(entry)
    return entry
