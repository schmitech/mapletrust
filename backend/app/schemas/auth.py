import uuid
from datetime import datetime

from pydantic import BaseModel, Field

from app.schemas.common import StrictInput


class LoginRequest(StrictInput):
    email: str = Field(min_length=3, max_length=254)
    password: str = Field(min_length=1, max_length=128)


class SessionUser(BaseModel):
    id: uuid.UUID
    email: str
    role: str
    display_name: str
    customer_id: uuid.UUID | None = None
    first_name: str | None = None
    last_login_at: datetime | None = None


class SessionInfo(BaseModel):
    user: SessionUser
    expires_at: datetime
    absolute_expires_at: datetime
    idle_timeout_seconds: int


class PasswordChangeRequest(BaseModel):
    current_password: str = Field(min_length=1, max_length=128)
    new_password: str = Field(min_length=1, max_length=128)


class PasswordChangeResponse(BaseModel):
    message: str
    other_sessions_signed_out: int
