"""Login, logout and password change flows."""

from datetime import timedelta

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.errors import AppError
from app.models import Customer, User, UserSession
from app.models.base import utcnow
from app.security import passwords
from app.security.redaction import mask_email
from app.security.sessions import IssuedSession, create_session, revoke_session, revoke_user_sessions
from app.services.audit import record_audit, record_auth_event
from app.services.notifications import notify
from app.services.telemetry import telemetry

INVALID = AppError(401, "invalid_credentials", "The email or password is incorrect.")


def _fail(db: Session, email: str, user: User | None, reason: str, portal: str, user_agent: str | None):
    record_auth_event(
        db, event_type="login_failure", success=False, user_id=user.id if user else None,
        email=email, reason=reason, user_agent=user_agent,
    )
    db.commit()
    telemetry.record_event(
        "auth.login_failed", "Login attempt failed", severity="warning",
        portal=portal, reason=reason, account=mask_email(email),
    )
    raise AppError(INVALID.status_code, INVALID.code, INVALID.message)


def login(db: Session, email: str, password: str, portal: str, user_agent: str | None) -> tuple[User, IssuedSession]:
    """portal is 'customer' or 'admin'; a user may only sign in through their own portal."""
    settings = get_settings()
    email = email.strip().lower()
    user = db.scalar(select(User).where(func.lower(User.email) == email).with_for_update())
    telemetry.record_event("auth.login_attempt", "Login attempt", portal=portal, account=mask_email(email))

    if user is None:
        passwords.verify_password(None, password)  # equalise timing
        _fail(db, email, None, "unknown_account", portal, user_agent)
    now = utcnow()
    if user.locked_until and user.locked_until > now:
        passwords.verify_password(None, password)
        _fail(db, email, user, "account_locked", portal, user_agent)
    if not passwords.verify_password(user.password_hash, password):
        user.failed_login_count += 1
        if user.failed_login_count >= settings.max_failed_logins:
            user.locked_until = now + timedelta(minutes=settings.lockout_minutes)
            user.failed_login_count = 0
            record_auth_event(db, event_type="account_locked", success=False, user_id=user.id, email=email,
                              reason="too_many_failures", user_agent=user_agent)
            telemetry.record_event("auth.account_locked", "Account temporarily locked after repeated failures",
                                   severity="warning", account=mask_email(email))
        _fail(db, email, user, "invalid_password", portal, user_agent)
    if user.role != portal:
        _fail(db, email, user, "wrong_portal", portal, user_agent)
    if user.status != "active":
        _fail(db, email, user, "account_suspended", portal, user_agent)
    if user.role == "customer":
        customer = db.scalar(select(Customer).where(Customer.user_id == user.id))
        if customer is None or customer.status != "active":
            _fail(db, email, user, "customer_inactive", portal, user_agent)

    if passwords.needs_rehash(user.password_hash):
        user.password_hash = passwords.hash_password(password)
    user.failed_login_count = 0
    user.locked_until = None
    user.last_login_at = now
    issued = create_session(db, user, user_agent)
    record_auth_event(db, event_type="login_success", success=True, user_id=user.id, email=email, user_agent=user_agent)
    if user.role == "customer":
        customer = db.scalar(select(Customer).where(Customer.user_id == user.id))
        if (customer.security_preferences or {}).get("login_alerts", True):
            notify(db, customer.id, "security", "New sign-in to online banking",
                   f"A sign-in to your account occurred on {now:%B %-d, %Y at %H:%M} UTC. "
                   "If this wasn't you, change your password and contact us.")
    else:
        record_audit(db, actor_user_id=user.id, actor_role="admin", action="admin.login",
                     resource_type="session", resource_id=issued.session.id)
    db.commit()
    telemetry.record_event("auth.login_succeeded", "Login succeeded", portal=portal, role=user.role,
                           account=mask_email(email))
    return user, issued


def logout(db: Session, sess: UserSession) -> None:
    revoke_session(db, sess, "logout")
    record_auth_event(db, event_type="logout", success=True, user_id=sess.user_id)
    db.commit()
    telemetry.record_event("auth.logout", "User signed out", role=sess.role)


def change_password(db: Session, user: User, sess: UserSession, current: str, new: str) -> int:
    if not passwords.verify_password(user.password_hash, current):
        record_auth_event(db, event_type="password_change", success=False, user_id=user.id, reason="invalid_current")
        db.commit()
        telemetry.record_event("auth.password_change_failed", "Password change rejected", severity="warning",
                               reason="invalid_current_password")
        raise AppError(400, "invalid_current_password", "The current password is incorrect.")
    errors = passwords.password_policy_errors(new, user.email)
    if passwords.verify_password(user.password_hash, new):
        errors.append("New password must be different from the current password.")
    if errors:
        raise AppError(422, "password_policy", "The new password does not meet the password policy.",
                       [{"field": "new_password", "message": e} for e in errors])
    user.password_hash = passwords.hash_password(new)
    user.password_changed_at = utcnow()
    revoked = revoke_user_sessions(db, user.id, "password_changed", except_session_id=sess.id)
    record_auth_event(db, event_type="password_change", success=True, user_id=user.id)
    record_audit(db, actor_user_id=user.id, actor_role=user.role, action="password.changed",
                 resource_type="user", resource_id=user.id, details={"other_sessions_revoked": revoked})
    if user.role == "customer":
        customer = db.scalar(select(Customer).where(Customer.user_id == user.id))
        notify(db, customer.id, "security", "Your password was changed",
               "Your online banking password was changed. Other signed-in sessions were signed out.")
    db.commit()
    telemetry.record_event("auth.password_changed", "Password changed", role=user.role, sessions_revoked=revoked)
    return revoked
