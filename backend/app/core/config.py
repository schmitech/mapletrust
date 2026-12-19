"""Application configuration loaded exclusively from environment variables."""

from functools import lru_cache

from pydantic import Field, SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=None, extra="ignore")

    environment: str = "demo"
    app_name: str = "MapleTrust Financial API"
    log_level: str = "INFO"

    database_url: str = Field(
        default="postgresql+psycopg://mapletrust:mapletrust@db:5432/mapletrust"
    )

    # Session management
    session_cookie_name: str = "mt_session"
    csrf_cookie_name: str = "mt_csrf"
    cookie_secure: bool = False  # set true when served over HTTPS
    customer_idle_timeout_minutes: int = 15
    admin_idle_timeout_minutes: int = 10
    session_absolute_timeout_minutes: int = 480
    session_sweep_interval_seconds: int = 30

    # Account lockout
    max_failed_logins: int = 5
    lockout_minutes: int = 15

    # Rate limits (limits library syntax)
    rate_limit_enabled: bool = True
    rate_limit_login: str = "10/minute"
    rate_limit_api: str = "300/minute"
    rate_limit_public_forms: str = "5/minute"

    # CORS: comma-separated list of allowed origins
    cors_allowed_origins: str = "http://localhost:8080"

    # Observability presenter access
    observability_password: SecretStr = SecretStr("")
    observability_session_minutes: int = 240
    observability_buffer_size: int = 2000

    # Seed configuration
    seed_value: int = 20250101
    seed_anchor_date: str | None = None  # YYYY-MM-DD; defaults to today
    demo_customer_password: SecretStr = SecretStr("")
    demo_admin_password: SecretStr = SecretStr("")
    auto_seed: bool = True

    # Scheduled payment processing
    payment_processor_interval_seconds: int = 60

    @property
    def cors_origins(self) -> list[str]:
        return [o.strip() for o in self.cors_allowed_origins.split(",") if o.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
