"""Test fixtures. Tests run against a dedicated PostgreSQL database
(mapletrust_test) that is recreated, migrated and seeded once per session."""

import os
from datetime import timedelta

os.environ.setdefault("DEMO_CUSTOMER_PASSWORD", "Customer-Test-Pass-1!")
os.environ.setdefault("DEMO_ADMIN_PASSWORD", "Admin-Test-Pass-1!")
os.environ.setdefault("OBSERVABILITY_PASSWORD", "Presenter-Test-Pass-1!")
os.environ["AUTO_SEED"] = "false"

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import create_engine, select, text, update  # noqa: E402
from sqlalchemy.engine import make_url  # noqa: E402

from app.core.config import get_settings  # noqa: E402

CUSTOMER_A = "alex.morgan@example.com"
CUSTOMER_B = "priya.shah@example.com"
ADMIN = "jordan.ellis@mapletrust.example"


def _ensure_test_database() -> None:
    url = make_url(get_settings().database_url)
    admin_url = os.environ.get("ADMIN_DATABASE_URL") or url.set(database="postgres").render_as_string(hide_password=False)
    engine = create_engine(admin_url, isolation_level="AUTOCOMMIT")
    with engine.connect() as conn:
        exists = conn.scalar(text("SELECT 1 FROM pg_database WHERE datname = :n"), {"n": url.database})
        if not exists:
            conn.execute(text(f'CREATE DATABASE "{url.database}"'))
    engine.dispose()


@pytest.fixture(scope="session", autouse=True)
def database():
    """Fresh schema via Alembic migrations, then the deterministic seed."""
    _ensure_test_database()
    from app.cli import reset

    reset()
    yield


@pytest.fixture(autouse=True)
def _fresh_limits():
    from app.security import rate_limit

    rate_limit.reset_all()
    yield
    rate_limit.reset_all()


@pytest.fixture
def db():
    from app.core.database import SessionLocal

    with SessionLocal() as session:
        yield session


@pytest.fixture
def app():
    from app.main import create_app

    return create_app()


@pytest.fixture
def client(app):
    with TestClient(app) as c:
        yield c


@pytest.fixture
def make_client(app):
    clients = []

    def factory() -> TestClient:
        c = TestClient(app)
        clients.append(c)
        return c

    yield factory
    for c in clients:
        c.close()


def login(client: TestClient, email: str, password: str | None = None, portal: str = "customer") -> TestClient:
    s = get_settings()
    if password is None:
        password = (s.demo_admin_password if portal == "admin" else s.demo_customer_password).get_secret_value()
    path = "/api/v1/auth/admin/login" if portal == "admin" else "/api/v1/auth/login"
    r = client.post(path, json={"email": email, "password": password})
    assert r.status_code == 200, r.text
    client.headers["X-CSRF-Token"] = client.cookies.get(s.csrf_cookie_name)
    return client


@pytest.fixture
def alex(make_client):
    return login(make_client(), CUSTOMER_A)


@pytest.fixture
def priya(make_client):
    return login(make_client(), CUSTOMER_B)


@pytest.fixture
def admin(make_client):
    return login(make_client(), ADMIN, portal="admin")


def accounts_of(client: TestClient) -> dict[str, dict]:
    r = client.get("/api/v1/accounts")
    assert r.status_code == 200
    return {a["account_type"]: a for a in r.json()}


@pytest.fixture
def unlock_users(db):
    yield
    from app.models import User

    db.execute(update(User).values(locked_until=None, failed_login_count=0))
    db.commit()


def expire_sessions_of(db, email: str, field: str = "idle_expires_at") -> None:
    from app.models import User, UserSession
    from app.models.base import utcnow

    user_id = db.scalar(select(User.id).where(User.email == email))
    db.execute(
        update(UserSession)
        .where(UserSession.user_id == user_id, UserSession.revoked_at.is_(None))
        .values({field: utcnow() - timedelta(minutes=1)})
    )
    db.commit()
