"""Exception handlers producing the standard error envelope:

    {"error": {"code": str, "message": str, "details": ...}, "request_id": str}
"""

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from app.core.context import correlation_id_var
from app.core.errors import AppError
from app.security.redaction import sanitize_path
from app.services.telemetry import telemetry


def error_response(status: int, code: str, message: str, details=None, headers=None) -> JSONResponse:
    body: dict = {"error": {"code": code, "message": message}, "request_id": correlation_id_var.get()}
    if details is not None:
        body["error"]["details"] = details
    return JSONResponse(status_code=status, content=body, headers=headers)


_HTTP_CODES = {
    400: "bad_request",
    401: "not_authenticated",
    403: "forbidden",
    404: "not_found",
    405: "method_not_allowed",
    413: "payload_too_large",
    415: "unsupported_media_type",
}


def register_exception_handlers(app: FastAPI) -> None:
    @app.exception_handler(AppError)
    async def _app_error(request: Request, exc: AppError):
        return error_response(exc.status_code, exc.code, exc.message, exc.details, exc.headers)

    @app.exception_handler(RequestValidationError)
    async def _validation(request: Request, exc: RequestValidationError):
        details = []
        for err in exc.errors():
            loc = [str(p) for p in err.get("loc", ())]
            details.append({"field": ".".join(loc), "message": err.get("msg", "Invalid value"), "type": err.get("type")})
        telemetry.record_event(
            "validation.failed",
            "Request validation failed",
            severity="info",
            path=sanitize_path(request.url.path),
            fields=",".join(d["field"] for d in details)[:200],
        )
        return error_response(422, "validation_error", "The request contains invalid data.", details)

    @app.exception_handler(StarletteHTTPException)
    async def _http(request: Request, exc: StarletteHTTPException):
        code = _HTTP_CODES.get(exc.status_code, "http_error")
        message = exc.detail if isinstance(exc.detail, str) else "Request failed."
        return error_response(exc.status_code, code, message, headers=getattr(exc, "headers", None))
