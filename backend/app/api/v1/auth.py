from fastapi import APIRouter, Depends, Request, Response
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.database import get_db
from app.models import Customer, User, UserSession
from app.schemas.auth import (
    LoginRequest,
    PasswordChangeRequest,
    PasswordChangeResponse,
    SessionInfo,
    SessionUser,
)
from app.schemas.common import Message
from app.security import rate_limit
from app.security.dependencies import AuthContext, get_auth
from app.security.sessions import IssuedSession, idle_timeout_for
from app.services import auth as auth_service

router = APIRouter(prefix="/auth", tags=["Authentication"])


def _session_info(db: Session, user: User, sess: UserSession) -> SessionInfo:
    customer = db.scalar(select(Customer).where(Customer.user_id == user.id)) if user.role == "customer" else None
    return SessionInfo(
        user=SessionUser(
            id=user.id, email=user.email, role=user.role, display_name=user.display_name,
            customer_id=customer.id if customer else None,
            first_name=customer.first_name if customer else user.display_name.split(" ")[0],
            last_login_at=user.last_login_at,
        ),
        expires_at=sess.idle_expires_at,
        absolute_expires_at=sess.absolute_expires_at,
        idle_timeout_seconds=int(idle_timeout_for(sess.role).total_seconds()),
    )


def _set_cookies(response: Response, issued: IssuedSession) -> None:
    s = get_settings()
    response.set_cookie(
        s.session_cookie_name, issued.token, httponly=True, secure=s.cookie_secure, samesite="strict", path="/"
    )
    response.set_cookie(
        s.csrf_cookie_name, issued.csrf_token, httponly=False, secure=s.cookie_secure, samesite="strict", path="/"
    )


def _clear_cookies(response: Response) -> None:
    s = get_settings()
    response.delete_cookie(s.session_cookie_name, path="/", secure=s.cookie_secure, samesite="strict", httponly=True)
    response.delete_cookie(s.csrf_cookie_name, path="/", secure=s.cookie_secure, samesite="strict")


def _login(portal: str, body: LoginRequest, request: Request, response: Response, db: Session) -> SessionInfo:
    ip = request.client.host if request.client else "unknown"
    rate_limit.enforce("login", f"{portal}:{ip}")
    user, issued = auth_service.login(db, body.email, body.password, portal, request.headers.get("user-agent"))
    _set_cookies(response, issued)
    return _session_info(db, user, issued.session)


@router.post("/login", response_model=SessionInfo, summary="Customer sign-in")
def customer_login(body: LoginRequest, request: Request, response: Response, db: Session = Depends(get_db)):
    return _login("customer", body, request, response, db)


@router.post("/admin/login", response_model=SessionInfo, summary="Administrator sign-in")
def admin_login(body: LoginRequest, request: Request, response: Response, db: Session = Depends(get_db)):
    return _login("admin", body, request, response, db)


@router.post("/logout", response_model=Message)
def logout(response: Response, auth: AuthContext = Depends(get_auth), db: Session = Depends(get_db)):
    auth_service.logout(db, auth.session)
    _clear_cookies(response)
    return Message(message="Signed out.")


@router.get("/session", response_model=SessionInfo, summary="Current session")
def current_session(auth: AuthContext = Depends(get_auth), db: Session = Depends(get_db)):
    return _session_info(db, auth.user, auth.session)


@router.post("/password", response_model=PasswordChangeResponse)
def change_password(body: PasswordChangeRequest, request: Request, auth: AuthContext = Depends(get_auth),
                    db: Session = Depends(get_db)):
    rate_limit.enforce("login", f"password:{auth.user.id}")
    revoked = auth_service.change_password(db, auth.user, auth.session, body.current_password, body.new_password)
    return PasswordChangeResponse(message="Password updated.", other_sessions_signed_out=revoked)
