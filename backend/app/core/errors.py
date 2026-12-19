"""Application error type rendered as a consistent JSON error envelope."""


class AppError(Exception):
    def __init__(
        self,
        status_code: int,
        code: str,
        message: str,
        details: list | dict | None = None,
        headers: dict[str, str] | None = None,
    ):
        super().__init__(message)
        self.status_code = status_code
        self.code = code
        self.message = message
        self.details = details
        self.headers = headers


def not_found(resource: str = "Resource") -> AppError:
    return AppError(404, "not_found", f"{resource} not found.")


def bad_request(message: str, code: str = "invalid_request", details=None) -> AppError:
    return AppError(400, code, message, details)


def conflict(message: str, code: str = "conflict") -> AppError:
    return AppError(409, code, message)


def unprocessable(message: str, code: str = "business_rule_violation") -> AppError:
    return AppError(422, code, message)
