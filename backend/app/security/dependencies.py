"""FastAPI dependencies enforcing authentication, CSRF and role-based access."""

from dataclasses import dataclass

from fastapi import Depends, Request
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.database import get_db
from app.core.errors import AppError
from app.models import Customer, User, UserSession
from app.security.sessions import SessionInvalid, resolve_session
from app.security.tokens import constant_time_equals, token_digest
from app.services.telemetry import telemetry

SAFE_METHODS = {"GET", "HEAD", "OPTIONS"}


@dataclass
class AuthContext:
    user: User
    session: UserSession
    customer: Customer | None = None

    @property
    def role(self) -> str:
        return self.session.role


def deny(reason: str, *, status: int = 403, role: str | None = None, resource: str | None = None):
    telemetry.record_event(
        "authz.denied",
        f"Authorization denied: {reason}",
        severity="warning",
        reason=reason,
        role=role,
        resource=resource,
    )
    if status == 404:
        return AppError(404, "not_found", f"{resource or 'Resource'} not found.")
    return AppError(403, "forbidden", "You do not have permission to perform this action.")


def get_auth(request: Request, db: Session = Depends(get_db)) -> AuthContext:
    settings = get_settings()
    token = request.cookies.get(settings.session_cookie_name)
    if not token:
        raise AppError(401, "not_authenticated", "Authentication is required.")
    try:
        sess = resolve_session(db, token)
    except SessionInvalid as exc:
        if exc.reason == "expired":
            raise AppError(401, "session_expired", "Your session has expired. Please sign in again.")
        raise AppError(401, "not_authenticated", "Authentication is required.")

    request.state.auth_role = sess.role
    if request.method not in SAFE_METHODS:
        header = request.headers.get("x-csrf-token", "")
        cookie = request.cookies.get(settings.csrf_cookie_name, "")
        if not header or not constant_time_equals(header, cookie) or not constant_time_equals(
            token_digest(header), sess.csrf_hash
        ):
            raise deny("csrf_token_invalid", role=sess.role)
    return AuthContext(user=sess.user, session=sess)


def require_customer(
    auth: AuthContext = Depends(get_auth), db: Session = Depends(get_db)
) -> AuthContext:
    if auth.role != "customer":
        raise deny("customer_role_required", role=auth.role)
    customer = db.scalar(select(Customer).where(Customer.user_id == auth.user.id))
    if customer is None or customer.status != "active":
        raise deny("customer_profile_inactive", role=auth.role)
    auth.customer = customer
    return auth


def require_admin(auth: AuthContext = Depends(get_auth)) -> AuthContext:
    if auth.role != "admin" or auth.user.role != "admin":
        raise deny("admin_role_required", role=auth.role)
    return auth


def ensure_owned(obj, owned: bool, resource: str):
    """Return obj if it exists and belongs to the caller.

    Missing and foreign resources both produce 404 so identifiers cannot be
    enumerated; only foreign-resource access is recorded as a denial.
    """
    if obj is None:
        raise AppError(404, "not_found", f"{resource} not found.")
    if not owned:
        raise deny(f"{resource.lower().replace(' ', '_')}_not_owned", status=404, role="customer", resource=resource)
    return obj
