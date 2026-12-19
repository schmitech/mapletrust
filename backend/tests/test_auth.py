"""Authentication, session lifecycle and password management."""

from sqlalchemy import select

from app.core.config import get_settings
from app.models import AuthEvent, User, UserSession
from tests.conftest import ADMIN, CUSTOMER_A, CUSTOMER_B, expire_sessions_of, login


def test_customer_login_sets_secure_cookies(client):
    s = get_settings()
    r = client.post("/api/v1/auth/login", json={"email": CUSTOMER_A, "password": s.demo_customer_password.get_secret_value()})
    assert r.status_code == 200
    body = r.json()
    assert body["user"]["role"] == "customer" and body["user"]["first_name"] == "Alex"
    cookies = r.headers.get_list("set-cookie")
    session_cookie = next(c for c in cookies if c.startswith(f"{s.session_cookie_name}="))
    assert "HttpOnly" in session_cookie and "SameSite=strict" in session_cookie
    assert any(c.startswith(f"{s.csrf_cookie_name}=") for c in cookies)
    assert "password" not in r.text.lower()


def test_session_token_is_stored_hashed(client, db):
    login(client, CUSTOMER_A)
    token = client.cookies.get(get_settings().session_cookie_name)
    hashes = db.scalars(select(UserSession.token_hash)).all()
    assert token not in hashes and len(hashes) > 0


def test_invalid_credentials_are_generic(client, unlock_users):
    wrong = client.post("/api/v1/auth/login", json={"email": CUSTOMER_A, "password": "not-the-password"})
    unknown = client.post("/api/v1/auth/login", json={"email": "nobody@example.com", "password": "whatever"})
    assert wrong.status_code == unknown.status_code == 401
    assert wrong.json()["error"] == unknown.json()["error"]


def test_portal_separation(client):
    s = get_settings()
    r = client.post("/api/v1/auth/admin/login", json={"email": CUSTOMER_A, "password": s.demo_customer_password.get_secret_value()})
    assert r.status_code == 401
    r = client.post("/api/v1/auth/login", json={"email": ADMIN, "password": s.demo_admin_password.get_secret_value()})
    assert r.status_code == 401


def test_admin_login(make_client):
    c = login(make_client(), ADMIN, portal="admin")
    assert c.get("/api/v1/auth/session").json()["user"]["role"] == "admin"


def test_lockout_after_repeated_failures(client, db, unlock_users):
    s = get_settings()
    for _ in range(s.max_failed_logins):
        assert client.post("/api/v1/auth/login", json={"email": CUSTOMER_B, "password": "wrong-password"}).status_code == 401
    # Even the correct password is refused while locked.
    r = client.post("/api/v1/auth/login", json={"email": CUSTOMER_B, "password": s.demo_customer_password.get_secret_value()})
    assert r.status_code == 401
    user = db.scalar(select(User).where(User.email == CUSTOMER_B))
    assert user.locked_until is not None
    reasons = db.scalars(select(AuthEvent.reason).where(AuthEvent.user_id == user.id)).all()
    assert "account_locked" in reasons and "invalid_password" in reasons


def test_logout_revokes_session(alex):
    assert alex.get("/api/v1/auth/session").status_code == 200
    assert alex.post("/api/v1/auth/logout").status_code == 200
    r = alex.get("/api/v1/auth/session")
    assert r.status_code == 401


def test_idle_session_expiration(alex, db):
    assert alex.get("/api/v1/accounts").status_code == 200
    expire_sessions_of(db, CUSTOMER_A, "idle_expires_at")
    r = alex.get("/api/v1/accounts")
    assert r.status_code == 401 and r.json()["error"]["code"] == "session_expired"
    assert db.scalar(select(AuthEvent.id).where(AuthEvent.event_type == "session_expired")) is not None


def test_absolute_session_expiration(alex, db):
    expire_sessions_of(db, CUSTOMER_A, "absolute_expires_at")
    assert alex.get("/api/v1/accounts").json()["error"]["code"] == "session_expired"


def test_session_sweeper_expires_idle_sessions(alex, db):
    from app.security.sessions import sweep_expired_sessions

    expire_sessions_of(db, CUSTOMER_A, "idle_expires_at")
    assert sweep_expired_sessions(db) >= 1
    assert db.scalar(select(UserSession).where(UserSession.revoke_reason == "expired")) is not None


def test_activity_extends_idle_timeout(alex, db):
    from datetime import timedelta

    from app.models.base import utcnow

    user_id = db.scalar(select(User.id).where(User.email == CUSTOMER_A))
    sess = db.scalar(select(UserSession).where(UserSession.user_id == user_id, UserSession.revoked_at.is_(None)))
    sess.last_seen_at = utcnow() - timedelta(minutes=5)
    sess.idle_expires_at = utcnow() + timedelta(minutes=1)
    db.commit()
    assert alex.get("/api/v1/accounts").status_code == 200
    db.refresh(sess)
    assert sess.idle_expires_at > utcnow() + timedelta(minutes=10)


def test_password_change_policy_and_rotation(make_client, db):
    s = get_settings()
    original = s.demo_customer_password.get_secret_value()
    other = login(make_client(), CUSTOMER_A)
    c = login(make_client(), CUSTOMER_A)

    weak = c.post("/api/v1/auth/password", json={"current_password": original, "new_password": "short"})
    assert weak.status_code == 422 and weak.json()["error"]["code"] == "password_policy"
    bad_current = c.post("/api/v1/auth/password", json={"current_password": "wrong", "new_password": "Brand-New-Pass-42"})
    assert bad_current.status_code == 400

    ok = c.post("/api/v1/auth/password", json={"current_password": original, "new_password": "Brand-New-Pass-42"})
    assert ok.status_code == 200 and ok.json()["other_sessions_signed_out"] >= 1
    assert other.get("/api/v1/accounts").status_code == 401  # other session revoked
    assert c.get("/api/v1/accounts").status_code == 200  # current session kept
    login(make_client(), CUSTOMER_A, "Brand-New-Pass-42")

    restore = c.post("/api/v1/auth/password", json={"current_password": "Brand-New-Pass-42", "new_password": original})
    assert restore.status_code == 200


def test_login_rate_limit(client, monkeypatch):
    monkeypatch.setattr(get_settings(), "rate_limit_login", "3/minute")
    codes = [client.post("/api/v1/auth/login", json={"email": "nobody@example.com", "password": "x"}).status_code for _ in range(4)]
    assert codes[:3] == [401, 401, 401] and codes[3] == 429
