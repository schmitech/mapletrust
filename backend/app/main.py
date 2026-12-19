"""MapleTrust Financial business API application factory."""

from fastapi import APIRouter, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import HTMLResponse, JSONResponse
from sqlalchemy import text

from app.api.errors import register_exception_handlers
from app.api.v1 import accounts, admin, auth, documents, notifications, payments, profile, public, support, transfers
from app.core.config import get_settings
from app.core.database import engine
from app.middleware.request_context import RequestContextMiddleware
from app.services.telemetry import telemetry

API_VERSION = "1.0.0"

DOCS_HTML = """<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>MapleTrust Financial API</title>
<meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="stylesheet" href="/docs-assets/swagger-ui.css"></head>
<body><div id="swagger-ui"></div>
<script src="/docs-assets/swagger-ui-bundle.js"></script>
<script src="/docs-assets/init.js"></script></body></html>"""

DOCS_CSP = (
    "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; "
    "script-src 'self'; connect-src 'self'; frame-ancestors 'none'"
)

DESCRIPTION = """
REST API for the MapleTrust Financial demonstration sandbox. All data is synthetic.

**Authentication** — sign in with `POST /api/v1/auth/login` (customers) or
`POST /api/v1/auth/admin/login` (administrators). The server sets an HttpOnly
session cookie and a `mt_csrf` cookie. State-changing requests made with a
session must echo the `mt_csrf` cookie value in the `X-CSRF-Token` header.

**Conventions** — JSON bodies; monetary amounts are decimal strings in CAD;
lists are paginated as `{items, page, page_size, total, pages}`; errors use
`{"error": {"code", "message", "details"}, "request_id"}`. Every response
carries an `X-Request-ID` correlation header.
"""


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(
        title="MapleTrust Financial API",
        version=API_VERSION,
        description=DESCRIPTION,
        docs_url=None,
        redoc_url=None,
        openapi_url="/openapi.json",
    )
    register_exception_handlers(app)

    v1 = APIRouter(prefix="/api/v1")
    for r in (
        auth.router,
        public.router,
        accounts.customers,
        accounts.router,
        accounts.transactions,
        transfers.router,
        payments.payees,
        payments.payments,
        documents.router,
        profile.router,
        notifications.router,
        support.router,
        admin.router,
    ):
        v1.include_router(r)
    app.include_router(v1)

    @app.get("/docs", include_in_schema=False)
    def docs():
        return HTMLResponse(DOCS_HTML, headers={"Content-Security-Policy": DOCS_CSP})

    @app.get("/health", tags=["Health"], summary="Service health")
    def health():
        try:
            with engine.connect() as conn:
                conn.execute(text("SELECT 1"))
            db_status = "ok"
        except Exception:
            db_status = "unavailable"
        status = "ok" if db_status == "ok" else "degraded"
        return JSONResponse(
            {"status": status, "database": db_status, "version": API_VERSION},
            status_code=200 if status == "ok" else 503,
        )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
        allow_headers=["Content-Type", "X-CSRF-Token", "X-Request-ID"],
        expose_headers=["X-Request-ID", "Content-Disposition"],
        max_age=600,
    )
    app.add_middleware(RequestContextMiddleware, store=telemetry)
    return app
